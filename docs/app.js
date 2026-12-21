import { links, MIN_PLAYERS, MAX_PLAYERS } from './game.js';
import { connect } from './net.js';
import { t } from './strings.js';

const $app = document.getElementById('app');
const store = {
  get(k) { try { return localStorage.getItem('trip-o:' + k) ?? ''; } catch { return ''; } },
  set(k, v) { try { localStorage.setItem('trip-o:' + k, v); } catch {} },
};

// el('button.btn', { onclick }, child, ...) builds DOM. Text is never parsed as HTML.
function el(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}

let toastTimer;
function toast(text) {
  const e = document.getElementById('toast');
  e.textContent = text;
  e.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => e.classList.remove('show'), 2600);
}

// ---- Cards -----------------------------------------------------------------
// Color is information: linked numbers always share a family.
const family = n => (n === 7 ? 'fam-7' : [1, 6, 8].includes(n) ? 'fam-a' : [2, 5, 9, 12].includes(n) ? 'fam-b' : 'fam-c');
const LINK_ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><circle cx="7" cy="10" r="5"/><circle cx="13" cy="10" r="5"/></svg>';

function makeCard(tag = 'div') {
  const face = el('.side.face');
  const c = el(tag + '.card', {}, el('span.inner', {}, el('span.side.back', {}, el('i'), el('i'), el('i')), face));
  c.face = face;
  return c;
}
function showCard(c, n) { // n = 0 turns it face down
  if (c.n === n) return;
  c.n = n;
  clearTimeout(c.wipe);
  c.classList.toggle('up', !!n);
  if (n) {
    c.classList.remove('fam-a', 'fam-b', 'fam-c', 'fam-7');
    c.classList.add(family(n));
    const l = links(n);
    const foot = el('span.links');
    if (n === 7) foot.textContent = t('winsAlone');
    else {
      foot.innerHTML = LINK_ICON;
      foot.append(...l.map(m => el('span', {}, String(m))));
    }
    c.face.replaceChildren(el('b', {}, String(n)), foot);
    c.setAttribute('aria-label', t('cardLabel', { n, links: n === 7 ? t('winsAlone') : t('linkedTo', { a: l.join(', ') }) }));
    if (c.tagName !== 'BUTTON') c.setAttribute('role', 'img');
  } else {
    c.wipe = setTimeout(() => c.face.replaceChildren(), 450); // leave nothing behind to peek at
    c.removeAttribute('aria-label');
    c.removeAttribute('role');
  }
}
const faceUp = n => { const c = makeCard(); showCard(c, n); return c; };

// ---- Profile ---------------------------------------------------------------
const me = { name: store.get('name'), avatar: store.get('avatar') };
const HUES = ['#2f59d9', '#a8390f', '#0d7a58', '#7a3fa8', '#8a5a00', '#a32f68'];

function paintAvatar(node, name, src, seed = 0) {
  const sig = name + '|' + src;
  if (node.sig === sig) return node;
  node.sig = sig;
  node.style.backgroundImage = src ? `url("${src}")` : '';
  node.style.backgroundColor = HUES[seed % HUES.length];
  node.textContent = src ? '' : [...(name || '?')][0].toUpperCase();
  return node;
}

async function shrinkPicture(file) { // center crop to 128 px so it is quick to share
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(img.naturalWidth, img.naturalHeight), size = 128;
    const c = el('canvas', { width: size, height: size }), x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, size, size);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

function profileFields(draft) {
  const av = el('.avatar');
  const clear = el('button.link.muted', { type: 'button', onclick: () => { draft.avatar = ''; paint(); } }, t('removePicture'));
  const paint = () => { paintAvatar(av, draft.name, draft.avatar); clear.hidden = !draft.avatar; };
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    if (!file.files[0]) return;
    try { draft.avatar = await shrinkPicture(file.files[0]); paint(); draft.changed?.(); } catch { toast(t('err_picture')); }
    file.value = '';
  } });
  const name = el('input.field', { value: draft.name, maxLength: 16, placeholder: t('namePlaceholder'), autocomplete: 'nickname', oninput: () => { draft.name = name.value; paint(); draft.changed?.(); } });
  paint();
  return el('div', {}, el('.me', {},
    el('button.pic', { type: 'button', ariaLabel: t('changePicture'), title: t('changePicture'), onclick: () => file.click() }, av),
    el('label', {}, t('yourName'), name), file), clear);
}
const saveMe = d => { me.name = d.name.trim(); me.avatar = d.avatar; for (const s of ['', mySlot]) { store.set('name' + s, me.name); store.set('avatar' + s, me.avatar); } };
const profile = () => ({ name: me.name, avatar: me.avatar });

function dialog(...kids) {
  const d = el('dialog', { onclose: () => d.remove(), onclick: e => e.target === d && d.close() }, el('div', {}, kids.map(k => typeof k === 'function' ? k(() => d.close()) : k)));
  document.body.append(d);
  d.showModal();
  return d;
}
function editProfile() {
  const draft = { ...me };
  dialog(el('h2', {}, t('profile')), profileFields(draft), close => el('.row', {},
    el('button.btn.primary', { onclick: () => { saveMe(draft); net?.send({ t: 'profile', ...profile() }); close(); } }, t('save')),
    el('button.btn', { onclick: close }, t('cancel'))));
}
// Credit to the original game, with its name linking to the publisher's page.
function credit(key) {
  const [before, after] = t(key, { game: '\u0000' }).split('\u0000');
  return el('p.credit', {}, before, el('a', { href: 'https://www.cocktailgames.com/en/game/trio/', target: '_blank', rel: 'noopener' }, 'Trio'), after, key === 'credit' ? ' ' + t('creditMore') : '');
}
function howTo() {
  dialog(el('h2', {}, t('howTo')), el('dl', {}, t('rules').map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))), credit('credit'),
    close => el('.row', {}, el('button.btn.primary', { onclick: close }, t('close'))));
}

// ---- Identity: survives reloads, but separate tabs are separate players -----
let mySlot = 'x';
async function myKey() {
  const make = slot => {
    let k = store.get('key' + slot);
    if (!k) store.set('key' + slot, k = crypto.randomUUID());
    return k;
  };
  const claim = slot => { mySlot = slot; return make(slot); };
  if (!navigator.locks) return claim(0);
  let hint = '';
  try { hint = sessionStorage.getItem('trip-o:slot'); } catch {}
  for (const slot of [...new Set([hint || 0, 0, 1, 2, 3, 4, 5, 6, 7].map(Number))]) {
    const got = await new Promise(done => {
      navigator.locks.request('trip-o-slot-' + slot, { ifAvailable: true }, lock => {
        done(!!lock);
        if (lock) return new Promise(() => {}); // held until this tab closes
      });
    });
    if (got) { try { sessionStorage.setItem('trip-o:slot', slot); } catch {} return claim(slot); }
  }
  return crypto.randomUUID();
}
const keyReady = myKey();

// ---- Session ---------------------------------------------------------------
let net, state, avatars = {}, code = '', table;
const codeFromLink = () => (location.hash.slice(1).toUpperCase().match(/^[A-Z0-9]{5}$/) ?? [''])[0];
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

async function enter(room, create) {
  code = room;
  screen(el('.home', {}, el('div', {}, el('h2', {}, t('connecting')), el('div', {}, el('button.btn', { onclick: () => quit() }, t('cancel'))))));
  const key = await keyReady;
  if (code !== room) return;
  net?.close();
  net = connect({ code, key, create, profile, onMessage, onStatus: s => { if (s === 'lost' && state) toast(t('reconnecting')); } });
}
function onMessage(msg) {
  if (msg.t === 'error') {
    if (msg.code === 'taken') return enter(newCode(), true);
    return quit(t('err_' + msg.code));
  }
  if (msg.t === 'avatars') avatars = msg.avatars;
  if (msg.t === 'state') {
    if (!state) { history.replaceState(null, '', '#' + code); store.set('room' + mySlot, code); }
    state = msg;
  }
  if (state) render();
}
function quit(error) {
  net?.close();
  net = state = table = null;
  avatars = {};
  code = '';
  store.set('room' + mySlot, '');
  history.replaceState(null, '', location.pathname + location.search);
  home(error);
}
function leave() {
  dialog(el('h2', {}, t('leaveSure')), el('p', {}, t(state.host === state.you ? 'leaveHost' : 'leaveGuest')), close => el('.row', {},
    el('button.btn.primary', { onclick: () => { close(); quit(); } }, t('leave')), el('button.btn', { onclick: close }, t('stay'))));
}
async function copyLink() {
  try { await navigator.clipboard.writeText(location.href); toast(t('copied')); } catch { prompt(t('copyLink'), location.href); }
}
const screen = node => { table = null; $app.replaceChildren(node); };

// ---- Home ------------------------------------------------------------------
function home(error) {
  const invited = codeFromLink();
  const err = el('p.error', { role: 'alert', hidden: !error }, error || '');
  const draft = { ...me, changed: () => saveMe(draft) };
  const field = el('input.field', { maxLength: 5, placeholder: t('roomCode'), ariaLabel: t('roomCode'), autocomplete: 'off', spellcheck: false });
  const join = e => {
    e.preventDefault();
    const c = field.value.trim().toUpperCase();
    if (/^[A-Z0-9]{5}$/.test(c)) return enter(c, false);
    err.textContent = t('err_code');
    err.hidden = false;
  };
  screen(el('.home', {}, el('div', {},
    el('.brand', {}, el('.fan', { ariaHidden: 'true' }, [2, 5, 9].map(faceUp)), el('h1', {}, 'Trip-O'), credit('tribute'), el('p', {}, t('tagline'))),
    profileFields(draft), err,
    el('.actions', {},
      invited
        ? el('button.btn.primary', { onclick: () => enter(invited, false) }, t('joinRoom', { code: invited }))
        : [el('button.btn.primary', { onclick: () => enter(newCode(), true) }, t('createRoom')),
           el('form.joinrow', { onsubmit: join }, field, el('button.btn', {}, t('join')))],
      el('button.link', { onclick: howTo }, t('howTo'))))));
}

// ---- Lobby -----------------------------------------------------------------
const nameOf = id => state.players.find(p => p.id === id)?.name ?? '';
const seedOf = id => Number(id.slice(1)) - 1;

function lobby() {
  const host = state.you === state.host, online = state.players.filter(p => p.online).length;
  const rows = state.players.map(p => el('li', {},
    paintAvatar(el('.avatar'), p.name, avatars[p.id], seedOf(p.id)), el('span.who', {}, p.name),
    el('span.muted', {}, !p.online ? t('offline') : p.id === state.host ? t('host') : p.id === state.you ? t('you') : ''),
    p.id === state.you ? el('button.link', { onclick: editProfile }, t('profile')) : host && el('button.link', { onclick: () => net.send({ t: 'kick', id: p.id }) }, t('remove'))));
  while (rows.length < MIN_PLAYERS) rows.push(el('li.empty', {}, el('.avatar'), el('span.who', {}, t('openSeat'))));
  screen(el('.home.lobby', {}, el('div', {},
    el('h1', {}, code),
    el('.row', {}, el('button.btn', { onclick: copyLink }, t('copyLink')), el('button.link', { onclick: howTo }, t('howTo')), el('button.link', { onclick: leave }, t('leave'))),
    el('ul.roster', {}, rows),
    host && el('button.btn.primary', { disabled: online < MIN_PLAYERS, onclick: () => net.send({ t: 'start' }) }, t('start')),
    el('p.muted', {}, online < MIN_PLAYERS ? t('needPlayers') : host ? `${online} / ${MAX_PLAYERS}` : t('waitHost', { name: nameOf(state.host) })))));
}

// ---- Table: built once per deal, then updated in place so cards can animate -
function buildTable(g) {
  const mineAt = g.seats.findIndex(s => s.id === state.you), n = g.seats.length;
  const T = { sig: g.seats.map(s => s.id).join(), seats: new Map(), cards: [] };
  const total = g.middle.length;

  T.middle = el('.middle');
  T.middle.style.setProperty('--cols', total === 8 ? 4 : 3);
  T.cards = g.middle.map((_, i) => {
    const c = makeCard('button');
    c.type = 'button';
    c.onclick = () => T.middle.classList.contains('live') && net.send({ t: 'flip', i });
    return c;
  });
  T.middle.append(...T.cards);
  T.root = el('.table.n' + n, {}, el('.break'), T.middle);

  g.seats.forEach((s, i) => {
    const mine = s.id === state.you, k = (i - mineAt + n) % n;
    const S = { mine, cards: [], avatar: el('.avatar'), name: el('.name'), sets: el('.sets'), hand: el('.hand') };
    const ask = end => el('button.ask', { onclick: () => net.send({ t: 'ask', id: s.id, end }) }, t(end === 'low' ? 'lowest' : 'highest'));
    S.low = ask('low');
    S.high = ask('high');
    const id = el(mine ? 'button.id' : '.id', mine ? { onclick: editProfile, title: t('profile') } : {}, S.avatar, S.name, mine ? null : S.sets);
    const phone = matchMedia('(max-width: 860px)').matches;
    const plate = el('.plate', {}, S.low, id, S.high, mine && !phone ? S.sets : null);
    if (mine) {
      T.status = el('.status', { role: 'status' });
      S.root = el('.mine', {}, T.status, plate, phone ? S.sets : null, S.hand);
      T.mine = S.root;
    } else {
      S.root = el('.seat', {}, plate, S.hand);
      // Clockwise around the middle, starting from you at the bottom.
      const a = Math.PI / 2 + k * 2 * Math.PI / n;
      S.root.style.setProperty('--x', `calc(50% + ${Math.cos(a).toFixed(4)} * (50% - 150px))`);
      S.root.style.setProperty('--y', `calc(50% + ${Math.sin(a).toFixed(4)} * (50% - 78px))`);
      S.root.style.order = k;
      T.root.append(S.root);
    }
    T.seats.set(s.id, S);
  });

  T.view = el('.game', {},
    el('header.top', {}, el('strong', {}, t('room', { code })), el('button.link', { onclick: copyLink }, t('invite')),
      el('button.link', { onclick: howTo }, t('howTo')), el('button.link', { onclick: leave }, t('leave'))),
    T.root, T.mine);
  screen(T.view);
  return T;
}

function updateHand(S, s) {
  // Collected cards always leave from the ends that were showing.
  if (s.count < S.cards.length && S.cards.length - s.count === S.lo + S.hi) {
    const out = [...S.cards.splice(0, S.lo), ...S.cards.splice(S.cards.length - S.hi, S.hi)];
    out.forEach(c => { c.classList.add('leave'); setTimeout(() => c.remove(), 350); });
  } else if (s.count !== S.cards.length) {
    S.cards = Array.from({ length: s.count }, () => makeCard());
    S.hand.replaceChildren(...S.cards);
  }
  S.lo = s.low.length;
  S.hi = s.high.length;
  S.hand.style.setProperty('--count', Math.max(2, s.count));
  S.cards.forEach((c, i) => {
    const fromEnd = i - (s.count - S.hi), out = i < S.lo || fromEnd >= 0;
    showCard(c, s.hand ? s.hand[i] : i < S.lo ? s.low[i] : fromEnd >= 0 ? s.high[fromEnd] : 0);
    c.classList.toggle('out', out);
  });
}

function drawTable() {
  const g = state.game, sig = g.seats.map(s => s.id).join();
  const redeal = table && g.phase !== 'over' && table.over;
  if (!table || table.sig !== sig || redeal) table = buildTable(g);
  const T = table, myTurn = g.phase === 'turn' && g.turn === state.you;

  T.middle.classList.toggle('live', myTurn);
  T.cards.forEach((c, i) => {
    const n = g.middle[i];
    c.classList.toggle('gone', n === null);
    if (n !== null) showCard(c, n);
    c.disabled = !myTurn || n !== 0;
    if (n === 0) c.setAttribute('aria-label', t('middleCard', { i: i + 1 }));
  });
  for (const s of g.seats) {
    const S = T.seats.get(s.id), p = state.players.find(x => x.id === s.id);
    paintAvatar(S.avatar, p.name, avatars[s.id], seedOf(s.id));
    S.name.textContent = p.name;
    S.root.classList.toggle('turn', g.phase !== 'over' && g.turn === s.id);
    S.root.classList.toggle('away', !p.online);
    const can = myTurn && s.low.length + s.high.length < s.count;
    for (const [b, key] of [[S.low, 'askLowest'], [S.high, 'askHighest']]) {
      b.classList.toggle('show', can);
      b.disabled = !can;
      b.setAttribute('aria-label', t(key, { name: S.mine ? t('you') : p.name }));
    }
    if (S.sets.childElementCount !== s.sets.length) S.sets.replaceChildren(...s.sets.map(n => el('span.' + family(n), {}, String(n))));
    updateHand(S, s);
  }

  const name = nameOf(g.turn), n = g.shown[0], away = !state.players.find(p => p.id === g.turn)?.online;
  T.status.replaceChildren(...(
    g.phase === 'over' ? [] : g.phase === 'miss' ? [t('miss')] : g.phase === 'hit' ? [t('hit', { n })]
    : myTurn ? [n ? t('find', { n }) : t('yourTurn'), el('small', {}, t('pickAny'))]
    : away ? [t('isOffline', { name }), state.you === state.host ? el('button.btn', { onclick: () => net.send({ t: 'skip' }) }, t('skip', { name })) : '']
    : [t('turnOf', { name })]));

  T.over = g.phase === 'over';
  T.result?.remove();
  if (T.over) {
    const w = g.winSets, enough = state.players.filter(p => p.online).length >= MIN_PLAYERS;
    T.result = el('.result', { role: 'dialog' },
      el('.won', {}, w.map(faceUp)),
      el('div', {}, el('h2', {}, g.winner === state.you ? t('youWin') : t('wins', { name: nameOf(g.winner) })),
        el('p.muted', {}, w[0] === 7 ? t('withSeven') : t('withPair', { a: w[0], b: w[1] }))),
      state.you === state.host
        ? el('.row', {}, el('button.btn.primary', { disabled: !enough, onclick: () => net.send({ t: 'start' }) }, t('again')), el('button.btn', { onclick: () => net.send({ t: 'lobby' }) }, t('backToRoom')))
        : el('p.muted', {}, t('waitAgain')));
    T.root.append(T.result);
  }
}

function render() {
  if (state.game?.seats.some(s => s.id === state.you)) drawTable();
  else lobby();
}

// Reloading mid-game drops you straight back into your seat.
keyReady.then(() => {
  if (store.get('name' + mySlot)) Object.assign(me, { name: store.get('name' + mySlot), avatar: store.get('avatar' + mySlot) });
  const link = codeFromLink();
  if (link && store.get('room' + mySlot) === link) enter(link, false);
  else home();
});
addEventListener('hashchange', () => { const c = codeFromLink(); if (c && c !== code) { net?.close(); net = state = null; home(); } });
