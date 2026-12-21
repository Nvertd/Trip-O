// The referee: one Room per game code. It runs unchanged in the host's browser
// ('peer') or inside a Durable Object ('cloudflare').
import { newGame, reveal, settle, viewFor, pickSwap, resume, shuffle, winsNow, MIN_PLAYERS, MAX_PLAYERS } from './game.js';

export const MISS_MS = 2400; // how long a mismatch stays visible
export const HIT_MS = 1700;
export const MESSAGE_MS = 2400; // one swap result on screen
export const BETWEEN_MS = 900; // and the pause before the next
const resultsMs = n => n * MESSAGE_MS + (n - 1) * BETWEEN_MS + 400;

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
    this.owner = data?.owner ?? this.players[0]?.key ?? null; // who created the room
    this.game = data?.game ?? null;
    this.nextId = data?.nextId ?? 1;
    this.first = data?.first ?? null;
    this.coop = data?.coop ?? false;
    this.teams = data?.teams ?? {}; // player id -> team number
    this.locked = data?.locked ?? false; // the host drew the teams at random, so they stay
    this.debug = data?.debug ?? false;
    this.lines = data?.lines ?? [];
    this.began = data?.began ?? Date.now();
    this.schedule(); // finish a reveal that was interrupted by a restart
  }

  toJSON() {
    const { players, owner, game, nextId, first, coop, teams, locked, debug, lines, began } = this;
    return { players, owner, game, nextId, first, coop, teams, locked, debug, lines, began };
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
      if (this.players.length >= MAX_PLAYERS) { // whoever has been away longest makes room
        const away = this.players.filter(x => !x.online).sort((a, b) => (a.leftAt ?? 0) - (b.leftAt ?? 0))[0];
        if (!away) return 'full';
        this.players = this.players.filter(x => x !== away);
        this.log(away.id + ' replaced');
      }
      p = { key, id: 'p' + this.nextId++ };
      if (msg.create) {
        this.debug = msg.debug === true;
        this.owner = key;
      }
      this.players.push(p);
      this.log(p.id + ' join');
    } else this.log(p.id + ' rejoin');
    p.online = true;
    delete p.leftAt;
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
    p.leftAt = Date.now();
    this.log(p.id + ' offline');
    this.push();
  }

  // The owner while they are here. Otherwise whoever has been in the room longest:
  // players are kept in the order they joined.
  get host() {
    return this.players.find(p => p.online && p.key === this.owner) ?? this.players.find(p => p.online);
  }

  // Co-op needs pairs: 2 teams for 4 players, 3 teams for 6, otherwise none.
  get teamCount() {
    const n = this.players.filter(p => p.online).length;
    return n === 4 || n === 6 ? n / 2 : 0;
  }
  members(team) {
    return this.players.filter(p => p.online && this.teams[p.id] === team);
  }
  get teamsReady() {
    return this.teamCount > 0 && Array.from({ length: this.teamCount }, (_, i) => this.members(i).length).every(n => n === 2);
  }

  // Someone who reloads or drops out keeps their team. Places are only cleared
  // when they stop making sense for the players who are here.
  tidyTeams() {
    if (this.game) return;
    for (const id of Object.keys(this.teams)) if (!this.players.some(p => p.id === id)) delete this.teams[id];
    if (!this.teamCount) return;
    const away = this.players.some(p => !p.online && this.teams[p.id] !== undefined);
    const newcomer = this.players.some(p => p.online && this.teams[p.id] === undefined);
    if (this.locked && !this.teamsReady && (newcomer || !away)) this.locked = false; // the group has changed
    if (this.locked) return;
    for (const p of this.players) if (p.online && this.teams[p.id] >= this.teamCount) delete this.teams[p.id];
    for (let i = 0; i < this.teamCount; i++) for (const p of this.members(i).slice(2)) delete this.teams[p.id];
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
        if (winsNow(g)) this.finish(); // a win needs no countdown
        else this.schedule();
        break;
      case 'profile':
        this.setProfile(p, msg);
        this.sendAvatars();
        break;
      case 'start': {
        if (!isHost || (g && g.phase !== 'over')) return;
        const here = this.players.filter(x => x.online);
        if (here.length < MIN_PLAYERS) return;
        const coop = this.coop && this.teamCount > 0;
        if (coop ? !this.teamsReady : g?.coop) { // the group changed since the last co-op game
          if (!g) return;
          this.game = null;
          break;
        }
        this.players = here;
        // Partners sit across from each other: A B A B, or A B C A B C.
        const pairs = coop && Array.from({ length: this.teamCount }, (_, i) => this.members(i));
        const seated = coop ? [...pairs.map(p => p[0]), ...pairs.map(p => p[1])] : here;
        // Random first player, then whoever sits after the last starter.
        const last = seated.findIndex(x => x.id === this.first);
        const start = last < 0 ? crypto.getRandomValues(new Uint8Array(1))[0] % here.length : (last + 1) % here.length;
        this.first = seated[start].id;
        this.game = newGame(seated.map(x => x.id), start, coop ? seated.map(x => this.teams[x.id]) : null);
        this.log(`deal ${coop ? 'co-op ' : ''}${seated.map(x => x.id).join(' ')} first=${this.first}`);
        break;
      }
      case 'mode':
        if (!isHost || g || !this.teamCount) return;
        this.coop = msg.coop === true;
        if (this.locked) { // switching modes lets everyone choose again
          this.locked = false;
          this.teams = {};
        }
        break;
      case 'team':
        if (g || !this.coop || this.locked) return;
        if (msg.team === null) {
          delete this.teams[p.id];
          break;
        }
        if (!Number.isInteger(msg.team) || msg.team < 0 || msg.team >= this.teamCount) return;
        if (this.members(msg.team).filter(x => x !== p).length >= 2) return;
        this.teams[p.id] = msg.team;
        // The new pair is complete, so anyone who left loses their claim to it.
        if (this.members(msg.team).length === 2) for (const x of this.players) if (!x.online && this.teams[x.id] === msg.team) delete this.teams[x.id];
        break;
      case 'shuffle':
        if (!isHost || g || !this.coop || !this.teamCount) return;
        this.teams = {};
        this.locked = true;
        shuffle(this.players.filter(x => x.online)).forEach((x, i) => { this.teams[x.id] = Math.floor(i / 2); });
        break;
      case 'swap':
        if (!g || !pickSwap(g, p.id, msg.i)) return;
        this.schedule();
        this.log(`${p.id} ${msg.i < 0 ? 'keeps cards' : 'offers a card'}`);
        break;
      case 'lobby':
        if (!isHost || !g) return;
        this.log(g.phase === 'over' ? 'back to room' : 'game ended by host');
        this.game = null;
        this.schedule(); // drops any countdown still running
        for (const x of this.players) if (x !== p && x.online) this.send(x.key, { t: 'notice', code: g.phase === 'over' ? 'back' : 'ended', name: p.name });
        break;
      case 'skip': { // someone the game is waiting for has dropped out
        if (!isHost) return;
        if (g?.phase === 'swap') {
          const gone = Object.keys(g.swap).filter(id => g.swap[id] === 'wait' && !this.players.find(x => x.id === id)?.online);
          if (!gone.length) return;
          for (const id of gone) pickSwap(g, id, -1, 'away');
          this.schedule();
          break;
        }
        if (g?.phase !== 'turn') return;
        if (this.players.find(x => x.id === g.seats[g.turn].id)?.online) return;
        this.log('skip ' + g.seats[g.turn].id);
        settle(g);
        break;
      }
      case 'kick': {
        const who = this.players.find(x => x.id === msg.id);
        if (!isHost || g || !who || who === p) return;
        this.players = this.players.filter(x => x !== who);
        if (who.key === this.owner) this.owner = p.key; // removed for good, so the room changes hands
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

  finish() {
    settle(this.game);
    if (this.game.phase === 'over') this.log(`win ${this.game.winner} ${this.game.winSets.join('+')}`);
  }

  schedule() {
    this.cancel?.();
    const phase = this.game?.phase;
    if (phase === 'results') {
      this.cancel = this.later(() => {
        resume(this.game);
        this.push();
      }, resultsMs(this.game.results.length));
      return;
    }
    if (phase !== 'miss' && phase !== 'hit') return;
    this.cancel = this.later(() => {
      this.finish();
      this.push();
    }, phase === 'hit' ? HIT_MS : MISS_MS);
  }

  push() {
    this.tidyTeams();
    this.save(this.toJSON());
    for (const p of this.players) {
      if (!p.online) continue;
      this.send(p.key, {
        t: 'state', you: p.id, debug: this.debug, coop: this.coop, teams: this.teams, locked: this.locked, host: this.host?.id,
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
