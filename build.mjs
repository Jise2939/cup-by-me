import { mkdir, readFile, writeFile } from 'node:fs/promises';

const files = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/cup-model.js': ['cup-model.js', 'text/javascript'],
  '/app.js': ['app.js', 'text/javascript'],
  '/holiday-cup.svg': ['holiday-cup.svg', 'image/svg+xml']
};
const assets = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([route, [file, type]]) => [
  route, { type, body: await readFile(new URL('public/' + file, import.meta.url), 'utf8') }
])));
const api = await readFile(new URL('worker/api.mjs', import.meta.url), 'utf8');
const output = new URL('dist/server/', import.meta.url);
await mkdir(output, { recursive: true });
await mkdir(new URL('dist/.openai/', import.meta.url), { recursive: true });
await writeFile(new URL('dist/.openai/hosting.json', import.meta.url), await readFile(new URL('.openai/hosting.json', import.meta.url)));
await writeFile(new URL('index.js', output), `${api}
const assets = ${JSON.stringify(assets)};
export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/entries') return submitEntry(request, env.DB);
    const asset = assets[path === '/index.html' ? '/' : path];
    if (!Object.hasOwn(assets, path === '/index.html' ? '/' : path)) return new Response('Page not found', { status: 404 });
    return new Response(asset.body, { headers: {
      'Content-Type': asset.type + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    } });
  }
};
`);
