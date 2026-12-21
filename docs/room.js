// The referee: one Room per game code. It runs unchanged in the host's browser
// ('peer') or inside a Durable Object ('cloudflare').
import { newGame, reveal, settle, viewFor, MIN_PLAYERS, MAX_PLAYERS } from './game.js';

export const MISS_MS = 2400; // how long a mismatch stays visible
export const HIT_MS = 1700;

export const NAME_MAX = 12;
// Letters and digits of any language, so 小明 and ゆき work too.
export const cleanName = s =>
  (typeof s === 'string' ? [...s.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]/gu, '')].slice(0, NAME_MAX).join('') : '');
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
    this.debug = data?.debug ?? false;
    this.lines = data?.lines ?? [];
    this.began = data?.began ?? Date.now();
    this.schedule(); // finish a reveal that was interrupted by a restart
  }

  toJSON() {
    const { players, game, nextId, first, debug, lines, began } = this;
    return { players, game, nextId, first, debug, lines, began };
  }

  // Debug mode only. Players appear as p1, p2... and never by name.
  log(text) {
    if (!this.debug) return;
    this.lines.push(`${((Date.now() - this.began) / 1000).toFixed(1)} ${text}`);
    if (this.lines.length > 500) this.lines.shift();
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
      if (msg.create) this.debug = msg.debug === true;
      this.players.push(p);
      this.log(p.id + ' join');
    } else this.log(p.id + ' rejoin');
    p.online = true;
    this.setProfile(p, msg);
    this.push();
    this.sendAvatars();
    return null;
  }

  setProfile(p, msg) {
    p.name = cleanName(msg.name) || 'Player';
    p.avatar = cleanAvatar(msg.avatar);
  }

  offline(key) {
    const p = this.players.find(x => x.key === key);
    if (!p || !p.online) return;
    p.online = false;
    this.log(p.id + ' offline');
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
        this.log(`${p.id} ${msg.t === 'flip' ? 'mid' + (msg.i + 1) : msg.id + '.' + msg.end}=${g.shown.at(-1)}${g.phase === 'turn' ? '' : ' ' + g.phase}`);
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
        this.log(`deal ${here.map(x => x.id).join(' ')} first=${this.first}`);
        break;
      }
      case 'lobby':
        if (!isHost || g?.phase !== 'over') return;
        this.game = null;
        break;
      case 'skip': { // the current player has dropped out
        if (!isHost || g?.phase !== 'turn') return;
        if (this.players.find(x => x.id === g.seats[g.turn].id)?.online) return;
        this.log('skip ' + g.seats[g.turn].id);
        settle(g);
        break;
      }
      case 'kick': {
        const who = this.players.find(x => x.id === msg.id);
        if (!isHost || g || !who || who === p) return;
        this.players = this.players.filter(x => x !== who);
        this.send(who.key, { t: 'error', code: 'removed' });
        this.log('removed ' + who.id);
        break;
      }
      case 'note': // device details and errors reported by a player's browser
        if (typeof msg.text === 'string') this.log(`${p.id} ${msg.text.replace(/\s+/g, ' ').slice(0, 180)}`);
        return;
      case 'log':
        if (isHost && this.debug) this.send(key, { t: 'log', lines: this.lines });
        return;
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
      if (this.game.phase === 'over') this.log(`win ${this.game.winner} ${this.game.winSets.join('+')}`);
      this.push();
    }, phase === 'hit' ? HIT_MS : MISS_MS);
  }

  push() {
    this.save(this.toJSON());
    for (const p of this.players) {
      if (!p.online) continue;
      this.send(p.key, {
        t: 'state', you: p.id, debug: this.debug, host: this.host?.id,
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
