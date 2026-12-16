import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.PORT ?? 4173);
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/audio.mjs', ['audio.mjs', 'text/javascript; charset=utf-8']],
  ['/game.mjs', ['game.mjs', 'text/javascript; charset=utf-8']],
  ['/model.mjs', ['model.mjs', 'text/javascript; charset=utf-8']],
  ['/lesson-report.mjs', ['lesson-report.mjs', 'text/javascript; charset=utf-8']],
  ['/optimization.mjs', ['optimization.mjs', 'text/javascript; charset=utf-8']],
  ['/data/practice-scenario.json', ['./data/practice-scenario.json', 'application/json; charset=utf-8']],
  ['/title-cover.jpg', ['title-cover.jpg', 'image/jpeg']],
  ['/monsters.png', ['monsters.png', 'image/png']],
  ['/monsters-extra.png', ['monsters-extra.png', 'image/png']],
  ['/monsters-depth.png', ['monsters-depth.png', 'image/png']],
  ['/boss-rift-warden.png', ['boss-rift-warden.png', 'image/png']],
  ['/boss-ash-matriarch.png', ['boss-ash-matriarch.png', 'image/png']],
  ['/boss-pale-archivist.png', ['boss-pale-archivist.png', 'image/png']],
  ['/boss-rift-chimera.png', ['boss-rift-chimera.png', 'image/png']],
  ['/items-relics.png', ['items-relics.png', 'image/png']],
  ['/items-new.png', ['items-new.png', 'image/png']],
  ['/initiative-icon.png', ['initiative-icon.png', 'image/png']],
  ['/stats.png', ['stats.png', 'image/png']],
  ['/statuses.png', ['statuses.png', 'image/png']],
  ['/runes-strike.png', ['runes-strike.png', 'image/png']],
  ['/runes-ward.png', ['runes-ward.png', 'image/png']],
]);

createServer(async (request, response) => {
  const entry = files.get(request.url.split('?')[0]);
  if (!entry || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const [file, type] = entry;
    const contents = await readFile(new URL(file.startsWith('./') ? file : './src/' + file, import.meta.url));
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : contents);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log('Предел глубины — http://localhost:' + port);
});
