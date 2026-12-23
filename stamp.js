// Gives every file address a tag made from the files' contents, so browsers fetch
// the new version after each update instead of reusing a saved copy.
// Run with `npm run stamp` after changing anything in docs/.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('./docs/', import.meta.url);
const modules = ['game.js', 'net.js', 'strings.js', 'config.js', 'room.js', 'names.js', 'bot.js', 'changes.js', 'addressbar.js', 'debuglog.js', 'tips.js', 'vendor/qrcode.js'];
const files = ['app.js', 'style.css', 'vendor/peerjs.min.js', ...modules];

export function stamped() {
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
  const tag = hash.digest('hex').slice(0, 7);
  const map = JSON.stringify({ imports: Object.fromEntries(modules.map(f => [`./${f}`, `./${f}?v=${tag}`])) });
  return readFileSync(new URL('index.html', root), 'utf8')
    .replace(/(<meta name="build" content=")[^"]*/, `$1${tag}`)
    .replace(/(<script type="importmap">).*?(<\/script>)/s, `$1${map}$2`)
    .replace(/(href="style\.css|src="app\.js|src="vendor\/peerjs\.min\.js)(\?v=\w+)?"/g, `$1?v=${tag}"`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('index.html', root), stamped());
  console.log('build', stamped().match(/name="build" content="(\w+)/)[1]);
}
