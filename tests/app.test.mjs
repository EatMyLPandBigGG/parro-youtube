import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serve, playwright, openPage } from './helpers.mjs';
import '../app/license.js';
const L = globalThis.ParroLicense;
let srv, browser, keys;
const open = o => openPage(browser, srv.base, o);
const plans = [{ id: 'year', name: '年票', price: 'NT$1,290', days: 365, note: '', url: 'https://shop.test/year' }, { id: 'q', name: '季票', price: 'NT$690', days: 90, note: '', url: '' }];
before(async () => { srv = await serve(); browser = await playwright().chromium.launch(); keys = await L.newKeyPair(); });
after(async () => { await browser.close(); srv.close(); });
const toast = (page, text) => page.locator('.toast', { hasText: text }).waitFor({ timeout: 5000 });
const me = page => page.click('#tabs [data-v=me]');

test('free plan: the daily practice limit opens the paywall, which gives nothing away before sale', async () => {
  const { page, errors, ctx } = await open();
  await page.click('[data-open=cafe]'); await page.click('[data-m=dict]');
  for (let i = 0; i < 5; i++) { await page.fill('#dIn', 'Hi there! What can I get for you today?'); await page.click('[data-a=check]'); await page.locator('#res .score').waitFor(); }
  await page.click('[data-a=check]');
  const sheet = page.locator('.sheet'); await sheet.waitFor();
  assert.match(await sheet.innerText(), /還沒開賣/);
  assert.equal(await page.locator('[data-a=buy]').count(), 0);
  assert.doesNotMatch(await sheet.innerText(), /AI/, 'AI is not promised without a backend');
  assert.deepEqual(errors, []); await ctx.close();
});
test('trial: unlocks once, ends by itself, and cannot be started again', async () => {
  const { page, ctx } = await open();
  await me(page); await page.click('[data-a=paywall]'); await page.click('[data-a=trial]'); await toast(page, 'Pro 試用開始');
  assert.match(await page.innerText('#main'), /還有 7 天/);
  await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 7); localStorage.setItem('parro.trial', JSON.stringify({ start: ParroLicense.dayKey(d) })); });
  await page.reload(); await me(page);
  assert.match(await page.innerText('#main'), /免費版/);
  await page.click('[data-a=paywall]'); assert.equal(await page.locator('[data-a=trial]').count(), 0);
  await ctx.close();
});
test('on sale: links to the checkout of the chosen plan', async () => {
  const { page, ctx } = await open({ config: { publicKey: keys.publicKey, plans } });
  await me(page); await page.click('[data-a=paywall]');
  assert.equal(await page.getAttribute('[data-a=buy]', 'href'), 'https://shop.test/year');
  await page.click('[data-plan=q]');
  assert.equal(await page.locator('[data-a=buy]').count(), 0); assert.match(await page.innerText('.sheet'), /還沒開賣/);
  await ctx.close();
});
test('activation: by pasted code, by link, and refused when wrong, expired or revoked', async () => {
  const code = await L.sign(keys.privateKey, { plan: 'year', days: 365, name: '小明' });
  const config = { publicKey: keys.publicKey, plans };
  let o = await open({ config });
  await me(o.page); await o.page.click('[data-a=code]'); await o.page.fill('#codeIn', code.slice(0, -4) + 'AAAA'); await o.page.click('[data-a=activate]'); await toast(o.page, '啟用碼不正確');
  await o.page.fill('#codeIn', code); await o.page.click('[data-a=activate]'); await toast(o.page, 'Pro 已開通');
  await o.page.reload(); await me(o.page); assert.match(await o.page.innerText('#main'), /Parro Pro[\s\S]*授權給 小明/); await o.ctx.close();
  o = await open({ config, url: '/app/#pro=' + code }); await toast(o.page, 'Pro 已開通'); assert.equal(new URL(o.page.url()).hash, ''); await o.ctx.close();
  const old = await L.sign(keys.privateKey, { plan: 'm', start: '2025-01-01', days: 30 });
  o = await open({ config, storage: { license: old } }); await me(o.page); assert.match(await o.page.innerText('#main'), /已經到期/); await o.ctx.close();
  const bad = await L.sign(keys.privateKey, { plan: 'year', days: 365, id: 'REFUND1' });
  o = await open({ config, storage: { license: bad }, routes: { '**/app/revoked.json': r => r.fulfill({ json: ['REFUND1'] }) } });
  await me(o.page); await o.page.getByText('這組啟用碼已停用').waitFor(); await o.ctx.close();
});
test('the old demo flag no longer unlocks Pro', async () => {
  const { page, ctx } = await open({ storage: { plus: true } });
  await me(page); assert.match(await page.innerText('#main'), /免費版/); await ctx.close();
});
test('backup: a download restores on another device, and a hostile file is made harmless', async () => {
  const vocab = [{ word: 'latte', lang: 'en', due: '2026-01-01', ivl: 3, ease: 2.5, reps: 2, mean: '拿鐵' }];
  const a = await open({ storage: { vocab, prog: { cafe: [0, 1] } } });
  await me(a.page); const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.click('[data-a=export]')]);
  const file = await dl.path(), text = await readFile(file, 'utf8'); await a.ctx.close();
  const b = await open(); b.page.on('dialog', d => d.accept()); await me(b.page);
  const put = body => b.page.setInputFiles('#impF', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  await put(text); await toast(b.page, '備份已還原');
  assert.equal(await b.page.evaluate(() => JSON.parse(localStorage['parro.vocab'])[0].word), 'latte');
  await put('{"app":"x"}'); await toast(b.page, '不是 Parro 的備份檔');
  const x = '"><img src=x onerror=window.pwned=1>';
  await put(JSON.stringify({ app: 'parro', vocab: [{ word: x, lang: x, due: x, ph: x }], mine: [{ id: x, lang: 'en', type: x, title: x, level: x, scene: [x, x], cover: 'data:image/jpeg;base64,' + x, yt: x, lines: [{ en: x, zh: x, sp: x }] }], favs: [x], prog: { [x]: ['a'] }, streak: { n: x } }));
  await toast(b.page, '備份已還原');
  for (const v of ['home', 'saved', 'vocab', 'me']) await b.page.click(`#tabs [data-v=${v}]`);
  await b.page.click('#tabs [data-v=home]'); await b.page.locator('.item').first().click(); await b.page.waitForTimeout(200);
  assert.equal(await b.page.evaluate(() => window.pwned), undefined); assert.deepEqual(b.errors, []); await b.ctx.close();
});
test('an app left open past midnight gets a fresh daily quota', async () => {
  const { page, ctx } = await open(); await page.clock.install({ time: new Date() });
  await page.reload(); await page.click('[data-open=cafe]'); await page.click('[data-m=dict]');
  for (let i = 0; i < 5; i++) { await page.fill('#dIn', 'x'); await page.click('[data-a=check]'); }
  await page.clock.setFixedTime(new Date(Date.now() + 864e5));
  await page.click('[data-a=check]'); assert.equal(await page.locator('.sheet').count(), 0);
  await ctx.close();
});
test('admin page: makes a key, issues a code, and the app accepts it', async () => {
  const { page, ctx, errors } = await (async () => { const c = await browser.newContext({ viewport: { width: 1000, height: 1200 } }); const e = []; const p = await c.newPage(); p.on('pageerror', x => e.push(x.message)); await p.goto(srv.base + '/admin/'); return { page: p, ctx: c, errors: e }; })();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#gen')]);
  const priv = await readFile(await dl.path());
  const pub = JSON.parse((await page.inputValue('#pub')).replace(/^publicKey: /, '').replace(/,$/, ''));
  assert.equal(pub.d, undefined);
  await page.setInputFiles('#keyFile', { name: 'k.json', mimeType: 'application/json', buffer: priv });
  await page.locator('#issue:enabled').waitFor(); await page.fill('#name', '訂單 42'); await page.click('#issue');
  await page.locator('#out:visible').waitFor(); const msg = await page.inputValue('#msg'); assert.deepEqual(errors, []); await ctx.close();
  const o = await open({ config: { publicKey: pub, plans } }); await me(o.page); await o.page.click('[data-a=code]');
  await o.page.fill('#codeIn', msg); await o.page.click('[data-a=activate]'); await toast(o.page, 'Pro 已開通');
  assert.match(await o.page.innerText('#main'), /授權給 訂單 42/); await o.ctx.close();
});
test('website: plans follow config.js, and legal pages show the seller', async () => {
  const c = await browser.newContext(); const p = await c.newPage(); const e = []; p.on('pageerror', x => e.push(x.message));
  await p.goto(srv.base + '/'); assert.equal(await p.locator('#soon').isVisible(), true); assert.match(await p.innerText('#price'), /1,290/); assert.equal(await p.locator('#aiLi').isVisible(), false);
  for (const f of ['terms', 'privacy', 'refund']) { await p.goto(`${srv.base}/${f}.html`); assert.ok((await p.innerText('main')).length > 200); }
  assert.deepEqual(e, []); await c.close();
});
const word = async (page, w) => { await page.locator(`#lines [data-w="${w}"]`).first().click(); await page.waitForFunction(() => { const m = document.querySelector('.wl .ms'); return m && !m.textContent.includes('查詢中'); }); return page.innerText('.sheet'); };
test('tapping a word shows the offline dictionary, and saves it', async () => {
  const { page, ctx, errors } = await open(); await page.click('[data-open=interview]');
  assert.match(await word(page, 'designed'.slice(0, 6)), /設計/); await page.click('[data-a=closeSheet]');
  assert.match(await word(page, "I've"), /我已經/); await page.click('[data-a=closeSheet]');
  const s = await word(page, 'worked'); assert.match(s, /work 的過去式／過去分詞/); assert.match(s, /工作/);
  await page.click('[data-a=saveWord]'); await toast(page, '已加入詞彙'); await page.click('#tabs [data-v=vocab]'); await page.locator('.card').click(); assert.match(await page.innerText('.card'), /工作/);
  assert.deepEqual(errors, []); await ctx.close();
});
test('import: fragments are joined, Chinese is matched by time, and the lesson can be deleted', async () => {
  const { page, ctx, errors } = await open({ url: '/app/#new' }); page.on('dialog', d => d.accept());
  const fill = async (t, zh) => { await page.fill('#aT', t); await page.fill('#aBody', '0:01\nSo in college,\n0:03\nI was a government major.\n0:06\nIt was fun.\n0:08\nReally.'); await page.fill('#aZh', zh); await page.click('#addBtn'); };
  await fill('一', '一句。\n兩句。'); await toast(page, '句數對不起來');
  await fill('一', '0:01\n大學時\n0:03\n我主修政治。\n0:06\n很好玩。\n0:08\n真的。'); await toast(page, '課程已建立');
  const lines = await page.locator('#lines .ln').allInnerTexts(); assert.equal(lines.length, 3); assert.match(lines[0], /So in college, I was a government major\.[\s\S]*大學時我主修政治。/);
  assert.match(await word(page, 'college'), /大學/); await page.click('[data-a=closeSheet]');
  await page.click('#tabs [data-v=saved]'); await page.click('[data-dm]'); await toast(page, '教材已刪除');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage['parro.mine']).length), 0);
  assert.deepEqual(errors, []); await ctx.close();
});
