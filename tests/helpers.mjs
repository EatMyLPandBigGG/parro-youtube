// A static server for this folder plus a browser with the outside network cut off,
// so the browser tests give the same result anywhere.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { execSync } from 'node:child_process';
const ROOT = path.resolve(import.meta.dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.css': 'text/css' };

export async function serve() {
  const server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    try {
      if (!f.startsWith(ROOT)) throw 0;
      const body = await readFile(f);
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { base: `http://localhost:${server.address().port}`, close: () => server.close() };
}
export function playwright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { return require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
}
// config: fields to override in app/config.js
export async function openPage(browser, base, { config, url = '/app/', storage, routes = {}, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'zh-TW', ...opts });
  const errors = [];
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  for (const [u, h] of Object.entries(routes)) await ctx.route(u, h);
  if (config) await ctx.route('**/app/config.js', async r => {
    const src = await readFile(path.join(ROOT, 'app/config.js'), 'utf8');
    r.fulfill({ contentType: 'text/javascript', body: src + `\nObject.assign(globalThis.PARRO_CONFIG, ${JSON.stringify(config)});` });
  });
  if (storage) await ctx.addInitScript(o => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(o)) localStorage.setItem('parro.' + k, JSON.stringify(v)); } }, storage);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + url);
  await page.waitForFunction(() => !document.querySelector('#main')?.textContent.startsWith('載入中'));
  return { ctx, page, errors };
}
