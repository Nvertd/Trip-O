// Connection layer. Both backends give the UI the same thing:
//   connect(options) -> { send(message), close() }
// with onMessage(message) and onStatus('open' | 'lost') callbacks.
import { BACKEND, WORKER_URL, PEER_OPTIONS } from './config.js';
import { Room } from './room.js';

const PREFIX = 'trip-o-room-v1-';
const PING_MS = 4000;
const DEAD_MS = 20000;
const RETRY_MS = 2000;
const snapshotKey = code => 'trip-o:host:' + code;

// Browsers slow down timers in background tabs, which would freeze the game
// whenever the host looks at another window. Timers inside a worker keep time.
const jobs = new Map();
let nextJob = 1;
const clock = new Worker(URL.createObjectURL(new Blob([`
  const ids = {};
  onmessage = ({ data: [id, ms, repeat] }) => {
    if (ms == null) { clearTimeout(ids[id]); clearInterval(ids[id]); delete ids[id]; }
    else ids[id] = (repeat ? setInterval : setTimeout)(() => postMessage(id), ms);
  };`], { type: 'text/javascript' })));
clock.onmessage = ({ data: id }) => jobs.get(id)?.();
function timer(fn, ms, repeat) {
  const id = nextJob++;
  const cancel = () => { if (jobs.delete(id)) clock.postMessage([id]); };
  jobs.set(id, repeat ? fn : () => { jobs.delete(id); fn(); });
  clock.postMessage([id, ms, repeat]);
  return cancel;
}
const later = (fn, ms) => timer(fn, ms, false);
const every = (fn, ms) => timer(fn, ms, true);

export const connect = opts => (BACKEND === 'cloudflare' ? viaWorker : opts.create || hostedHere(opts) ? asPeerHost : asPeerGuest)(opts);

function readSnapshot(code) {
  try { return JSON.parse(localStorage.getItem(snapshotKey(code))); } catch { return null; }
}
const hostedHere = ({ code, key }) => readSnapshot(code)?.players?.[0]?.key === key;

// ---- GitHub Pages: this browser is the referee -----------------------------
function asPeerHost({ code, key, profile, create, debug, onMessage, onStatus }) {
  const conns = new Map(); // player key -> connection
  let peer, room, closed = false;

  const room_ = () => {
    const saved = create ? null : readSnapshot(code);
    if (saved) for (const p of saved.players) p.online = false;
    const deliver = (to, msg) => {
      if (to === key) queueMicrotask(() => closed || onMessage(structuredClone(msg)));
      else {
        const c = conns.get(to);
        if (c?.open) c.send(msg);
      }
    };
    const save = data => { try { localStorage.setItem(snapshotKey(code), JSON.stringify(data)); } catch {} };
    const r = new Room({ send: deliver, save, later }, saved);
    r.join(key, { ...profile(), create, debug });
    return r;
  };

  const drop = c => {
    if (c.playerKey && conns.get(c.playerKey) === c) {
      conns.delete(c.playerKey);
      room.offline(c.playerKey);
    }
  };

  const open = () => {
    peer = new window.Peer(PREFIX + code, PEER_OPTIONS);
    peer.on('open', () => {
      room ??= room_();
      onStatus('open');
    });
    peer.on('connection', c => {
      c.seen = Date.now();
      c.on('data', msg => {
        c.seen = Date.now();
        if (msg?.t === 'ping') return c.send({ t: 'pong' });
        if (msg?.t === 'hello') {
          const k = msg.key;
          if (k === key || typeof k !== 'string') return;
          const old = conns.get(k);
          conns.set(k, c);
          c.playerKey = k;
          const err = room.join(k, { ...msg, create: false });
          if (err) { conns.delete(k); c.playerKey = null; c.send({ t: 'error', code: err }); }
          if (old && old !== c) old.close();
        } else if (c.playerKey) room.message(c.playerKey, msg);
      });
      c.on('close', () => drop(c));
      c.on('error', () => drop(c));
    });
    // Existing games keep running if only the matchmaking service drops.
    peer.on('disconnected', () => later(() => !closed && !peer.destroyed && peer.reconnect(), RETRY_MS));
    peer.on('error', e => {
      if (closed) return;
      if (e.type === 'unavailable-id' && create && !room) return onMessage({ t: 'error', code: 'taken' });
      if (!room) { // after a reload the old id can take a moment to free up
        onStatus('lost');
        peer.destroy();
        later(() => closed || open(), RETRY_MS);
      }
    });
  };
  open();

  const stopBeat = every(() => {
    for (const c of conns.values()) if (Date.now() - c.seen > DEAD_MS) { drop(c); c.close(); }
  }, PING_MS);

  return {
    send: msg => room?.message(key, msg),
    close() {
      closed = true;
      stopBeat();
      room?.cancel?.();
      peer.destroy();
      try { localStorage.removeItem(snapshotKey(code)); } catch {}
    },
  };
}

function asPeerGuest({ code, key, profile, onMessage, onStatus }) {
  let peer, conn, seen, closed = false, retry, joined = false;

  const again = () => {
    if (closed) return;
    onStatus('lost');
    peer?.destroy();
    retry?.();
    retry = later(open, RETRY_MS);
  };
  const open = () => {
    if (closed) return;
    seen = Date.now();
    const mine = peer = new window.Peer(PEER_OPTIONS);
    const guard = fn => arg => { if (mine === peer) fn(arg); };
    peer.on('open', guard(() => {
      conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', guard(() => conn.send({ t: 'hello', key, ...profile() })));
      conn.on('data', guard(msg => {
        seen = Date.now();
        if (msg.t === 'pong') return;
        if (msg.t === 'state') { joined = true; onStatus('open'); }
        onMessage(msg);
      }));
      conn.on('close', guard(again));
    }));
    peer.on('error', guard(e => {
      if (e.type === 'peer-unavailable' && !joined) return onMessage({ t: 'error', code: 'missing' });
      if (e.type !== 'disconnected' && !conn?.open) again();
    }));
  };
  open();

  const stopBeat = every(() => {
    if (conn?.open) conn.send({ t: 'ping' });
    if (Date.now() - seen > DEAD_MS) again();
  }, PING_MS);

  return {
    send: msg => conn?.open && conn.send(msg),
    close() {
      closed = true;
      stopBeat();
      retry?.();
      peer?.destroy();
    },
  };
}

// ---- Cloudflare: the Durable Object is the referee -------------------------
function viaWorker({ code, key, profile, create, debug, onMessage, onStatus }) {
  const url = new URL('/room/' + code, WORKER_URL || location.href);
  url.protocol = url.protocol.replace('http', 'ws');
  let ws, seen, closed = false, retry;

  const again = () => {
    if (closed) return;
    onStatus('lost');
    retry?.();
    retry = later(open, RETRY_MS);
  };
  const open = () => {
    if (closed) return;
    seen = Date.now();
    const mine = ws = new WebSocket(url);
    ws.onopen = () => mine.send(JSON.stringify({ t: 'hello', key, create, debug, ...profile() }));
    ws.onmessage = e => {
      if (mine !== ws) return;
      seen = Date.now();
      if (e.data === 'pong') return;
      const msg = JSON.parse(e.data);
      if (msg.t === 'state') { create = false; onStatus('open'); }
      onMessage(msg);
    };
    ws.onclose = () => mine === ws && again();
  };
  open();

  const stopBeat = every(() => {
    if (ws.readyState === 1) ws.send('ping');
    if (Date.now() - seen > DEAD_MS) { const old = ws; again(); ws = { close() {} }; old.close(); }
  }, PING_MS);

  return {
    send: msg => ws.readyState === 1 && ws.send(JSON.stringify(msg)),
    close() { closed = true; stopBeat(); retry?.(); ws.close(); },
  };
}
