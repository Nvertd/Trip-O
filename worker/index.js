import { DurableObject } from 'cloudflare:workers';
import { Room } from '../docs/room.js';

const IDLE_MS = 24 * 60 * 60 * 1000; // forget abandoned rooms after a day

export default {
  fetch(request, env) {
    const code = new URL(request.url).pathname.match(/^\/room\/([A-Z0-9]{5})$/)?.[1];
    if (!code) return new Response('Not found', { status: 404 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class RoomObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Answer keep-alives without waking a sleeping room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const data = await ctx.storage.get('room');
      if (data) for (const p of data.players) p.online = this.socketsOf(p.key).length > 0;
      this.room = new Room({
        send: (key, msg) => { for (const ws of this.socketsOf(key)) try { ws.send(JSON.stringify(msg)); } catch {} },
        save: d => { ctx.storage.put('room', d); },
      }, data);
    });
  }

  socketsOf(key) {
    return this.ctx.getWebSockets().filter(ws => ws.deserializeAttachment()?.key === key);
  }

  async fetch(request) {
    // A plain request only asks how many players are here.
    if (request.headers.get('Upgrade') !== 'websocket') {
      return Response.json({ here: this.room.players.filter(p => p.online).length }, { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 60000) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const key = ws.deserializeAttachment()?.key;
    if (msg?.t !== 'hello') return key && this.room.message(key, msg);
    if (typeof msg.key !== 'string') return;
    const old = this.socketsOf(msg.key);
    ws.serializeAttachment({ key: msg.key });
    const err = this.room.join(msg.key, msg);
    if (err) {
      ws.serializeAttachment(null);
      ws.send(JSON.stringify({ t: 'error', code: err }));
    }
    for (const o of old) if (o !== ws) { o.serializeAttachment(null); o.close(1000, 'replaced'); }
  }

  webSocketClose(ws) {
    const key = ws.deserializeAttachment()?.key;
    if (!key) return;
    ws.serializeAttachment(null);
    this.room.offline(key);
  }

  webSocketError(ws) { this.webSocketClose(ws); }

  async alarm() {
    if (this.ctx.getWebSockets().length) return this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    await this.ctx.storage.deleteAll();
    this.room.players = [];
    this.room.game = null;
  }
}
