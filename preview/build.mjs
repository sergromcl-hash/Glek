import { mkdir, readFile, writeFile } from 'node:fs/promises';

const assets = {};
for (const [path, type] of [
  ['/index.html', 'text/html'],
  ['/styles.css', 'text/css'],
  ['/app.js', 'text/javascript'],
  ['/chart.js', 'text/javascript'],
]) {
  assets[path] = { type, body: await readFile(new URL(`./web${path}`, import.meta.url), 'utf8') };
}
const worker = await readFile(new URL('./server.mjs', import.meta.url), 'utf8');
await mkdir(new URL('./dist/server/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/server/index.js', import.meta.url),
  `const files = ${JSON.stringify(assets)};\n${worker}`);
