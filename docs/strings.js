// All text lives here. To add a language, copy the `en` block (for example to
// `ja` or `zh-Hant`), translate the values, and it is picked up from the browser.
const STRINGS = {
  en: {
    tagline: 'Find three of a kind. Remember everything.',
    tribute: 'An unofficial fan tribute to {game} by Kaya Miyano', credit: 'An unofficial online tribute to {game}, the card game designed by Kaya Miyano and published by Cocktail Games.', creditMore: 'If you enjoy this, buy the original.',
    toLight: 'Switch to light mode', toDark: 'Switch to dark mode',
    debug: 'Debug mode', debugWhat: 'What debug mode does', debugOn: 'Debug', getLog: 'Debug log',
    debugInfo: 'Records what happens in this room, to help track down bugs: joins, disconnections, every card revealed, errors, and each player\u2019s browser and screen size. Players are listed as p1, p2 and so on, never by name. Nothing is sent by itself. As host, open Debug log and save it to the GitHub repository, where anyone can read it.',
    logIntro: 'This lists every card revealed so far, so opening it during a game is a peek. It will be public once saved.',
    logSave: 'Save to GitHub', logDownload: 'Download', logUpload: 'Open GitHub upload', logLong: 'This log is too long to hand over directly. Download it, then drop the file on the GitHub upload page.',
    symLow: 'Lowest card in that hand', symHigh: 'Highest card in that hand',
    yourName: 'Your name', namePlaceholder: 'Name', nameRule: 'Letters and numbers only, up to {n}', changePicture: 'Change picture', removePicture: 'Remove picture',
    createRoom: 'Create a room', roomCode: 'Room code', join: 'Join', joinRoom: 'Join room {code}', or: 'or',
    room: 'Room {code}', copyLink: 'Copy invite link', invite: 'Invite', scan: 'Scan to join room {code}', scanShort: 'Scan to join', qrLabel: 'QR code that opens the invite link for room {code}', copied: 'Link copied', leave: 'Leave', howTo: 'How to play', rulesShort: 'Rules',
    you: 'You', host: 'Host', offline: 'Offline', remove: 'Remove', save: 'Save', cancel: 'Cancel', close: 'Close', profile: 'Your profile',
    needPlayers: 'You need at least 3 players to start.', waitHost: 'Waiting for {name} to start the game.',
    start: 'Start game', openSeat: 'Open seat',
    askLowest: 'Reveal the lowest card of {name}', askHighest: 'Reveal the highest card of {name}',
    middleCard: 'Middle card {i}, face down', yourTurn: 'Your turn', pickAny: 'Pick any highlighted card, or a player\u2019s lowest or highest',
    find: 'Find another {n}', turnOf: '{name} is playing', miss: 'No match', hit: 'Three {n}s!',
    winsAlone: 'wins on its own', linkedTo: 'linked to {a}', cardLabel: '{n}, {links}',
    youWin: 'You win', wins: '{name} wins', withSeven: 'with the three 7s', withPair: 'with linked sets {a} and {b}',
    again: 'Play again', backToRoom: 'Back to room', waitAgain: 'Waiting for the host to deal again.',
    skip: 'Skip {name}', isOffline: '{name} is offline', connecting: 'Connecting to the room…', reconnecting: 'Connection lost. Reconnecting…',
    leaveSure: 'Leave this game?', leaveHost: 'You are hosting, so leaving ends the room for everyone.', leaveGuest: 'You can come back with the same link.', stay: 'Stay',
    err_missing: 'There is no open room with that code. Check it with your host.', err_playing: 'That room is in the middle of a game. Ask the host to return to the room, then join.',
    err_full: 'That room already has 6 players.', err_removed: 'The host removed you from the room.', err_bad: 'Could not join. Reload and try again.',
    err_picture: 'That file could not be read as a picture. Try a JPG or PNG.', err_code: 'Room codes have 5 letters or numbers.',
    rules: [
      ['Goal', 'Collect two linked sets of three, or the three 7s on their own. Numbers are linked when they add up to 7 or differ by 7. Every card lists its links at the bottom.'],
      ['Your turn', 'Reveal cards one at a time. Flip any card in the middle, or reveal the lowest or highest hidden card in anyone\u2019s hand. For your own hand, pick the highlighted card at either end.'],
      ['Match or miss', 'Keep going while the numbers match. Reveal all three to keep the set. On a mismatch, every card goes back where it was. Either way, play passes on.'],
      ['Remember', 'There is no history. What you saw is up to you.'],
    ],
  },
};

const pick = navigator.languages.find(l => STRINGS[l]) ?? navigator.languages.map(l => l.split('-')[0]).find(l => STRINGS[l]) ?? 'en';
document.documentElement.lang = pick;
export const t = (key, vars = {}) => {
  const s = STRINGS[pick][key] ?? STRINGS.en[key] ?? key;
  return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k]) : s;
};
