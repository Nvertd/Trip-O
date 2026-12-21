// All text lives here. To add a language, copy the `en` block (for example to
// `ja` or `zh-Hant`), translate the values, and it is picked up from the browser.
const STRINGS = {
  en: {
    tagline: 'Find three of a kind. Remember everything.',
    tribute: 'An unofficial fan tribute to {game} by Kaya Miyano,\nmade by {maker} with {claude}', backTo: 'Back to room {code}', credit: 'An unofficial online tribute to {game}, the card game designed by Kaya Miyano and published by Cocktail Games.', creditMore: 'If you enjoy this, buy the original.',
    toLight: 'Switch to light mode', toDark: 'Switch to dark mode',
    debug: 'Debug mode', debugWhat: 'What debug mode does', debugOn: 'Debug', getLog: 'Debug log',
    debugInfo: 'Records moves, connections, errors and each player\u2019s browser, without names. Nothing is sent until the host saves the log to GitHub, where it is public.',
    logIntro: 'This lists every card revealed so far, so opening it during a game is a peek. It will be public once saved.',
    logSave: 'Save to GitHub', logDownload: 'Download', logUpload: 'Open GitHub upload', logLong: 'This log is too long to hand over directly. Download it, then drop the file on the GitHub upload page.',
    mode: 'Game mode', normal: 'Normal', coop: 'Co-op', coopTip: 'Co-op needs 4 or 6 players',
    team: 'Team {a}', joinTeam: 'Join', leaveTeam: 'Leave', teamsSet: 'The host drew these teams at random.', randomTeams: 'Random teams', needTeams: 'Everyone needs a team before you can start.', pickTeam: 'Choose a team, or let the host shuffle.',
    swapWith: 'Swap a card with {name}?', swapHint: 'Pick one to pass in secret. It only happens if you both agree.', keep: 'Keep my cards', give: 'Give your {n} to {name}?', giveHint: 'Pick another card to change your mind.', confirmSwap: 'Confirm',
    waitRejoin: 'Waiting for {names} to rejoin', leftGame: '{names} left the game', leftText: 'The game is paused and continues by itself when they are back. Going back to the room ends this game for everyone.',
    swapResults: 'Swap results', editProfile: 'Edit your profile', removePlayer: 'Remove {name}',
    swapWait: 'Waiting for {names}', swapOthers: 'Other teams are swapping cards',
    teamSwapped: 'Team {a} swapped cards', gotCard: 'Team {a} swapped: you got a {n}', cardCount: '{name}: {n} cards',
    noSwap: 'Team {a} didn\u2019t swap', noSwapKept: 'No swap: {name} kept their cards', teamWins: 'Team {a} wins', noSets: 'No sets', yourTeamWins: 'Your team wins', yourTeam: 'your team',
    symLow: 'Lowest card in that hand', symHigh: 'Highest card in that hand',
    yourName: 'Your name', namePlaceholder: 'Name', nameRule: 'Letters and numbers only, up to {n}', changePicture: 'Change picture', removePicture: 'Remove picture',
    createRoom: 'Create a room', roomCode: 'Room code', join: 'Join', joinRoom: 'Join room {code}', or: 'or',
    room: 'Room {code}', copyLink: 'Copy invite link', scanShort: 'Scan to join', clickCopy: 'Click to copy link', copyCode: 'Copy room code', codeCopied: 'Room code copied', qrLabel: 'QR code that opens the invite link for room {code}', copied: 'Link copied', leave: 'Leave', howTo: 'How to play', rulesShort: 'Rules',
    you: 'You', host: 'Host', offline: 'Offline', remove: 'Remove', save: 'Save', cancel: 'Cancel', close: 'Close', profile: 'Your profile',
    needPlayers: 'You need at least 3 players to start.', waitHost: 'Waiting for {name} to start the game.',
    start: 'Start game', openSeat: 'Open seat',
    askLowest: 'Reveal the lowest card of {name}', askHighest: 'Reveal the highest card of {name}',
    middleCard: 'Middle card {i}, face down', yourTurn: 'Your turn', pickAny: 'Pick any highlighted card',
    find: 'Find another {n}', turnOf: '{name} is playing', miss: 'No match', hit: 'Three {n}s!',
    winsAlone: 'wins on its own', linkedTo: 'linked to {a}', cardLabel: '{n}, {links}',
    youWin: 'You win', wins: '{name} wins', withSeven: 'with the three 7s', withPair: 'with linked sets {a} and {b}',
    again: 'Play again', backToRoom: 'Back to room', waitAgain: 'Waiting for the host to deal again.',
    connecting: 'Connecting to the room…', reconnecting: 'Connection lost. Reconnecting…',
    step1: 'Reach the matchmaking service', step2: 'Get an answer from the host', step3: 'Connect to the host directly', step4: 'Join the room', stepServer: 'Reach the game server',
    attempt: 'Attempt {n}', slow: 'This is taking longer than usual.',
    why0: 'Your browser can\u2019t reach the matchmaking service. Turn off any VPN or ad blocker, or try another network.',
    why1: 'The host isn\u2019t answering. Ask them to keep the game open on screen, or to reload it.',
    why2: 'The host answered, but your two networks block a direct connection. Switch between Wi-Fi and mobile data, or try a hotspot. The host can try this too.',
    why3: 'You reached the host, but the room didn\u2019t reply. You should both reload the page.',
    whyServer: 'Your browser can\u2019t reach the game server. Check your connection, or try another network.',
    details: 'Connection details', copyReport: 'Copy report', sendReport: 'Send to GitHub', sendNote: 'Sending opens GitHub with the report filled in. You need a GitHub account, and the report will be public.', reportCopied: 'Report copied', reportNote: 'No names or network addresses are included.',
    connInfo: 'Connection info', connIntro: 'What this browser saw when players joined. If someone is stuck, copy this and their report.',
    endGame: 'End game', endSure: 'End this game for everyone?', endText: 'Everyone goes back to the room, and this game is lost.', keepPlaying: 'Keep playing',
    notice_ended: '{name} ended the game', notice_back: '{name} brought everyone back to the room',
    leaveSure: 'Leave this game?', leaveHost: 'You are hosting, so leaving ends the room for everyone.', leaveGuest: 'You can come back from the home page.', stay: 'Stay',
    err_missing: 'There is no open room with that code. Check it with your host.', err_playing: 'That room is in the middle of a game. Ask the host to return to the room, then join.',
    err_full: 'That room already has 6 players.', err_removed: 'The host removed you from the room.', err_bad: 'Could not join. Reload and try again.',
    err_picture: 'That file could not be read as a picture. Try a JPG or PNG.', err_code: 'Room codes have 5 letters or numbers.',
    rules: [
      ['Goal', 'Collect two linked sets of three, or the three 7s on their own. Every card lists its links at the bottom.'],
      ['Your turn', 'Reveal two cards, one at a time. Each can be any card in the middle, or the lowest or highest hidden card in anyone\u2019s hand. Everything you can pick is highlighted in yellow.'],
      ['If they match', 'You get a third move. Find the last matching card to keep all three.'],
      ['If they don\u2019t', 'Your turn ends. The border around the revealed cards counts down, then they go back where they were and the next player starts.'],
      ['Co-op', 'For 4 or 6 players, in teams of two. Every card is dealt, so there is no middle. Partners sit across from each other and share their sets. Before the game, and each time another team collects a set, partners can secretly swap one card. No other hints!'],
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
