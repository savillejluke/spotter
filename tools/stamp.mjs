import fs from 'fs';
import { VERSION } from '../js/engine.js';
const root = new URL('..', import.meta.url).pathname;
const mods = fs.readdirSync(root + 'js').filter((f) => f.endsWith('.js')).sort();
const map = { imports: {} };
for (const f of mods) map.imports['./js/' + f] = './js/' + f + '?v=' + VERSION;
const tag = '<script type="importmap">' + JSON.stringify(map) + '</script>';
for (const page of ['watch.html', 'index.html']) {
  let s = fs.readFileSync(root + page, 'utf8');
  s = s.replace(/<script type="importmap">.*?<\/script>\n/s, '');
  s = s.replace(/(href="css\/app\.css)(\?v=[^"]*)?"/, '$1?v=' + VERSION + '"');
  s = s.replace(/(src="vendor\/(?:mqtt\.min|qrcode)\.js)(\?v=[^"]*)?"/g, '$1?v=' + VERSION + '"');
  s = s.replace(/<script type="module" src="js\/(\w+)\.js(\?v=[^"]*)?"><\/script>/, tag + '\n<script type="module" src="js/$1.js?v=' + VERSION + '"></script>');
  fs.writeFileSync(root + page, s);
}
console.log('stamped', VERSION, mods.length, 'modules');
