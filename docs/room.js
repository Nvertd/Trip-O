// The referee: one Room per game code. It runs unchanged in the host's browser
// ('peer') or inside a Durable Object ('cloudflare').
import { newGame, reveal, settle, viewFor, MIN_PLAYERS, MAX_PLAYERS } from './game.js';

export const MISS_MS = 2400; // how long a mismatch stays visible
export const HIT_MS = 1700;

const cleanName = s => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, 16) : '') || 'Player';
const cleanAvatar = s =>
  typeof s === 'string' && s.length < 40000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';

export class Room {
  // send(key, message) delivers to one player; save(data) persists the room.
  // later(fn, ms) is an optional timer that returns a cancel function.
  constructor({ send, save, later }, data) {
    this.send = send;
    this.save = save;
    this.later = later ?? ((fn, ms) => { const id = setTimeout(fn, ms); return () => clearTimeout(id); });
    this.players = data?.players ?? []; // key is private to its owner; id is public
    this.game = data?.game ?? null;
    this.nextId = data?.nextId ?? 1;
    this.first = data?.first ?? null;
    this.schedule(); // finish a reveal that was interrupted by a restart
  }

  toJSON() {
    const { players, game, nextId, first } = this;
    return { players, game, nextId, first };
  }

  // Returns an error code, or null when the player is in.
  join(key, msg) {
    if (typeof key !== 'string' || key.length < 16 || key.length > 64) return 'bad';
    let p = this.players.find(x => x.key === key);
    if (!p) {
      if (msg.create ? this.players.length : !this.players.length) return msg.create ? 'taken' : 'missing';
      if (this.game) return 'playing';
      if (this.players.length >= MAX_PLAYERS) return 'full';
      p = { key, id: 'p' + this.nextId++ };
      this.players.push(p);
    }
    p.online = true;
    this.setProfile(p, msg);
    this.push();
    this.sendAvatars();
    return null;
  }

  setProfile(p, msg) {
    p.name = cleanName(msg.name);
    p.avatar = cleanAvatar(msg.avatar);
  }

  offline(key) {
    const p = this.players.find(x => x.key === key);
    if (!p || !p.online) return;
    p.online = false;
    this.push();
  }

  get host() {
    return this.players.find(p => p.online);
  }

  message(key, msg) {
    const p = this.players.find(x => x.key === key);
    if (!p || !msg) return;
    const isHost = p === this.host;
    const g = this.game;
    switch (msg.t) {
      case 'flip':
      case 'ask':
        if (!g || !reveal(g, p.id, msg)) return;
        this.schedule();
        break;
      case 'profile':
        this.setProfile(p, msg);
        this.sendAvatars();
        break;
      case 'start': {
        if (!isHost || (g && g.phase !== 'over')) return;
        const here = this.players.filter(x => x.online);
        if (here.length < MIN_PLAYERS) return;
        this.players = here;
        // Random first player, then whoever sits after the last starter.
        const last = here.findIndex(x => x.id === this.first);
        const start = last < 0 ? crypto.getRandomValues(new Uint8Array(1))[0] % here.length : (last + 1) % here.length;
        this.first = here[start].id;
        this.game = newGame(here.map(x => x.id), start);
        break;
      }
      case 'lobby':
        if (!isHost || g?.phase !== 'over') return;
        this.game = null;
        break;
      case 'skip': { // the current player has dropped out
        if (!isHost || g?.phase !== 'turn') return;
        if (this.players.find(x => x.id === g.seats[g.turn].id)?.online) return;
        settle(g);
        break;
      }
      case 'kick': {
        const who = this.players.find(x => x.id === msg.id);
        if (!isHost || g || !who || who === p) return;
        this.players = this.players.filter(x => x !== who);
        this.send(who.key, { t: 'error', code: 'removed' });
        break;
      }
      default:
        return;
    }
    this.push();
  }

  schedule() {
    this.cancel?.();
    const phase = this.game?.phase;
    if (phase !== 'miss' && phase !== 'hit') return;
    this.cancel = this.later(() => {
      settle(this.game);
      this.push();
    }, phase === 'hit' ? HIT_MS : MISS_MS);
  }

  push() {
    this.save(this.toJSON());
    for (const p of this.players) {
      if (!p.online) continue;
      this.send(p.key, {
        t: 'state', you: p.id, host: this.host?.id,
        players: this.players.map(({ id, name, online }) => ({ id, name, online })),
        game: this.game && viewFor(this.game, p.id),
      });
    }
  }

  // Pictures are bulky, so they travel only when someone joins or changes one.
  sendAvatars() {
    const avatars = Object.fromEntries(this.players.map(p => [p.id, p.avatar]));
    for (const p of this.players) if (p.online) this.send(p.key, { t: 'avatars', avatars });
  }
}
