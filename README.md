# Trip-O

*An unofficial fan tribute to Trio by Kaya Miyano, made by Nvertd with Claude*

An online card game for 3 to 6 friends. Find three of a kind by flipping cards in the
middle or revealing the lowest or highest card in anyone's hand. Win with two linked
sets (numbers that add up to 7 or differ by 7) or with the three 7s.

## Credit to the original

Trip-O is an unofficial online tribute to **[Trio](https://www.cocktailgames.com/en/game/trio/)**,
designed by **Kaya Miyano**, first released as *nana*, and published by **Cocktail Games**.
The way this game plays comes from Trio, and the credit for that design belongs to them.

This project exists so friends can play together online. It is not meant to pass the idea
off as our own or to replace the original. It has its own name, card design, wording and
code, and it uses no artwork from Trio. It is not affiliated with or endorsed by
Kaya Miyano or Cocktail Games. If you enjoy it, please buy the original.

## About this version

With exactly 4 or 6 players, the host can also choose **Co-op**: teams of two that share
their sets and can secretly swap a card with their partner.

The game speaks English, Traditional Chinese and Japanese. It follows the device's
language, and players can switch with the globe button.

In the room and at the table, the **Settings** button holds connection info, leaving, and
the build number with the change log beside it. At the table the host can also end the game
there. It closes by itself after 3.25 seconds.

The host can fill seats with bots at five levels. A bot sees only what a person in its
seat would see. Lower levels forget, mix up cards and misjudge odds, as people do; the
host can also set each trait under **Advanced**. A level is a preset of those traits; see
`PRESETS` in `docs/bot.js`.

There is no build step. The page in `docs/` is served as it is.

## Try it on your computer

    npm run dev                                  # needs Node 22+

Open the address it prints in three tabs. Each tab is a separate player.

## Option A: GitHub Pages (prototype)

The room creator's browser is the referee, and friends connect straight to it.

1. Create a GitHub repository and push this folder to `main`.
2. In the repository: Settings > Pages > Source "Deploy from a branch" > `main`, `/docs` > Save.
3. After a minute, open `https://YOUR-NAME.github.io/REPO/`, create a room and share the link.

Limits: the creator must keep their tab open (reloading is fine) and should host from a
computer, because phones pause background tabs. The creator could peek at hidden cards
with developer tools. Matchmaking uses PeerJS's free public service, and some strict
networks may block the connection.

## Option B: Cloudflare (no player is the host)

A Durable Object is the referee, so nobody can peek and anyone can leave and return.

1. In `docs/config.js`, set `BACKEND = 'cloudflare'`.
2. `npm install`
3. `npx wrangler login` (opens the browser; a free account is enough)
4. `npm run deploy`, then share the `workers.dev` address it prints.

To keep the page on GitHub Pages and use Cloudflare only as the referee, also put the
`workers.dev` address in `WORKER_URL` and push again.

## Debug mode

Turn on **Debug mode** when creating a room to record what happens in it. The host can
then open **Debug log**, in the room, at the table or on the win screen. The log is split
into entries, named by the time they began. A new one begins after a game ends or a player
leaves the room. The host picks one or more and downloads them, or saves them as a file in
`logs/` on the `debug-logs` branch.
GitHub asks the host to confirm the save, so no access key is kept in the page. Logs in a
public repository are public. They list players as p1, p2 and so on, never by name.
The target repository is set in `docs/config.js`.

## Where things are

| File | What it does |
|---|---|
| `docs/game.js` | Rules only |
| `docs/room.js` | The referee: players, turns, timing. Shared by both options |
| `docs/bot.js` | Computer players: memory, choices and the five levels |
| `docs/net.js` | The two connection methods |
| `docs/addressbar.js` | Keeps the address bar shrunk on iPhones, once a swipe has hidden it |
| `docs/debuglog.js` | Debug mode's log entries and the files made from them |
| `docs/tips.js` | Quick explanations on hover, made from each `title` |
| `docs/config.js` | The switch between them |
| `docs/app.js`, `docs/style.css` | Interface |
| `docs/changes.js` | The change log behind the icon beside the build number: add what players would notice, with build `'new'` |
| `docs/names.js` | Word lists for random default names |
| `docs/strings.js` | All text, ready for more languages |
| `worker/index.js` | Cloudflare wrapper around `room.js` |

After changing anything in `docs/`, run `npm run stamp` so browsers load the new files
straight away. The build tag it sets is shown at the bottom of the home screen.

Tests: `npm test`. PeerJS, qrcode-generator (MIT, Kazuhiko Arase) and the Red Hat Display font are bundled in `docs/vendor` with their licenses.
