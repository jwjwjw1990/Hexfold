/* Makes webapp/hexfold: the version to put online, without the dev menu.
   Run with:  node webapp/make-webapp.js */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'hexfold');
const FILES = ['css/style.css', 'fonts/chakra-petch-600.woff2', 'fonts/chakra-petch-700.woff2', 'fonts/OFL.txt',
  'src/config.js', 'src/core.js', 'src/world.js', 'src/audio.js', 'src/render.js', 'src/tutorial.js', 'src/intro.js', 'src/eggs.js', 'src/game.js'];
const ICONS = ['icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

fs.rmSync(out, { recursive: true, force: true });
for (const f of FILES) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(out, f)); }
fs.mkdirSync(path.join(out, 'icons'));
for (const f of ICONS) fs.copyFileSync(path.join(__dirname, 'icons', f), path.join(out, 'icons', f));

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const swap = (from, to) => { if (!html.includes(from)) throw new Error('index.html changed, not found: ' + from); html = html.replace(from, to); };
swap('<!-- Temporary dev menu. Remove this line to take it out of the game. -->\n<script src="src/dev.js"></script>\n', '');
swap('<link rel="stylesheet" href="css/style.css">', `<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Hexfold">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="format-detection" content="telephone=no">
<meta property="og:title" content="Hexfold">
<meta property="og:description" content="Fold matching hexagons until the board is clear.">
<link rel="stylesheet" href="css/style.css">`);
swap('</body>', `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});</script>\n</body>`);
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'Hexfold', short_name: 'Hexfold', description: 'Fold matching hexagons until the board is clear.', id: './', start_url: './', scope: './',
  display: 'standalone', background_color: '#2A1020', theme_color: '#2A1020', categories: ['games', 'puzzle'],
  icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
}, null, 2));
const all = ['./', 'manifest.webmanifest', ...FILES.filter((f) => !f.endsWith('.txt')), ...ICONS.map((f) => 'icons/' + f)];
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8').replace(/\[\/\*.*?\*\/\]/, JSON.stringify(all)));
console.log('Made ' + out);
