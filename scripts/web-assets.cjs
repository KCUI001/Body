const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

// Keep the original assets for static hosts that do not negotiate compression.
function prepareWeb(root) {
  const files = fs.readdirSync(root, { recursive: true }).map((s) => s.replaceAll('\\', '/'));
  const font = files.find((file) => /\/Manrope_800ExtraBold\.[a-f0-9]{32}\.ttf$/.test(file));
  if (font) {
    // Match Expo's URL exactly, including the query, to avoid a second request.
    const href = '/' + font + '?platform=web&amp;hash=' + font.split('.').at(-2);
    const index = path.join(root, 'index.html');
    const html = fs.readFileSync(index, 'utf8');
    const preload = '<link rel="preload" as="font" type="font/ttf" crossorigin href="' + href + '">';
    if (!html.includes(preload)) fs.writeFileSync(index, html.replace('<head>', '<head>\n    ' + preload));
  }
  for (const file of files) {
    if (!file.startsWith('_expo/static/js/web/') || !file.endsWith('.js')) continue;
    const js = path.join(root, file);
    fs.writeFileSync(js + '.gz', gzipSync(fs.readFileSync(js), { level: 9 }));
  }
}

if (require.main === module) prepareWeb(path.resolve(__dirname, '../web-build'));
module.exports = { prepareWeb };
