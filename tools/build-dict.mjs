// Builds app/dict/<letter>.json from ECDICT (MIT licence, https://github.com/skywind3000/ECDICT).
//   node tools/build-dict.mjs <ecdict.csv> <folder that has node_modules/opencc-js>
// Keeps the common words, converts the Chinese to Taiwan usage, and splits by first letter so the
// app only downloads what a lookup needs. Entry: [ipa, meaning, rank band, "lemma|types"?];
// ">lemma|types" = only an inflected form. Hand corrections live in dict-fixes.json.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
const [csv, modules] = process.argv.slice(2);
const OpenCC = createRequire(path.resolve(modules, 'x.js'))('opencc-js');
const tw = OpenCC.Converter({ from: 'cn', to: 'twp' });
const FIX = JSON.parse(readFileSync(path.join(import.meta.dirname, 'dict-fixes.json'), 'utf8'));
const dedupe = m => m.split('\n').map(l => { const h = (l.match(/^[a-z]+\. /) || [''])[0]; return h + [...new Set(l.slice(h.length).split('、'))].join('、'); }).join('\n');
// opencc cannot tell dry (乾) from do/trunk (幹) in one-word senses: 幹 only stays in these
const GAN = /(才幹|能幹|樹幹|骨幹|枝幹|苦幹|軀幹|主幹|腦幹|爾幹|實幹|手幹|險幹|力幹|可幹|偷幹|合幹|莖幹|(?<=[、 ])幹(?=$|、)|幹[事活部線練勁道掉探傻壞農體某桶圍])/;
const fix = (k, m) => { m = m.split(GAN).map((x, i) => (i % 2 ? x : x.replaceAll('幹', '乾'))).join(''); for (const [a, b] of FIX.terms) m = m.replaceAll(a, b); for (const [a, b] of Object.hasOwn(FIX.senses, k) ? FIX.senses[k] : []) m = m.replaceAll(a, b); return dedupe(m); };
const OUT = path.resolve(import.meta.dirname, '../app/dict');

function* rows(txt) { // CSV with quoted fields
  let row = [], f = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); yield row; row = []; f = ''; }
    else f += c;
  }
}
const ipa = s => s.replace(/ә/g, 'ə').replace(/є/g, 'ɛ').replace(/(?<=\w)\.(?=\w)/g, '').replace(/'/g, 'ˈ').replace(/[.,]/g, 'ˌ').replace(/:/g, 'ː').trim();
const FORM = /^\(?[A-Za-z]+\s*(的|过去式|复数).*(过去|现在|复数|第三人称|比较级|最高级)|(过去式|过去分词|现在分词|的复数)\S*[)）]?$/;
const POS = { a: 'adj', ad: 'adv', vbl: 'v', art: 'art', int: 'interj', num: 'num', pl: 'n' };
function meaning(t) {
  let lines = t.replace(/\\r/g, '').split('\\n').map(x => x.trim()).filter(x => x && !FORM.test(x));
  const plain = lines.filter(x => !/^[\[〔【]/.test(x));
  lines = (plain.length ? plain : lines.filter(x => !x.startsWith('[网络]')).concat(lines.filter(x => x.startsWith('[网络]'))).slice(0, 1).map(x => x.replace(/^\[网络\]\s*/, '')));
  return lines.slice(0, 4).map(x => {
    const m = x.match(/^([a-z]+)\.\s*(.*)$/), pos = m ? (POS[m[1]] || m[1]) + '. ' : '', body = m ? m[2] : x;
    const senses = body.split(/\s*[,，;；]\s*(?![^（(]*[)）])/).map(s => s.trim()).filter(Boolean);
    let out = '', n = 0;
    for (const s of senses) { if (n >= 5 || (n && out.length + s.length > 34)) break; out += (n ? '、' : '') + s; n++; }
    return pos + out;
  }).filter(x => x.replace(/^[a-z]+\. /, '')).join('\n');
}
const band = r => (!r ? 0 : r <= 1000 ? 1 : r <= 3000 ? 2 : r <= 6000 ? 3 : r <= 12000 ? 4 : 5);

const all = new Map(); let head;
for (const r of rows(readFileSync(csv, 'utf8'))) { if (!head) { head = r; continue; } const o = Object.fromEntries(head.map((h, i) => [h, r[i] || ''])); if (/^[A-Za-z][A-Za-z'-]*$/.test(o.word)) { const k = o.word.toLowerCase(); const p = all.get(k); if (!p || (o.word === k && p.word !== k)) all.set(k, o); } }
const EXTRA = ['selfie', 'wifi', 'wi-fi', 'gonna', 'wanna', 'gotta', 'kinda', 'emoji', 'vlog', 'hashtag', 'shadowing', 'smartphone', 'username', 'unfollow', 'livestream', 'app'];
const keep = new Map(), forms = new Map();
for (const [k, o] of all) {
  const f = +o.frq, b = +o.bnc;
  if (!((f && f <= 45000) || (b && b <= 30000) || o.collins || o.oxford || /zk|gk|cet|ky|toefl|ielts|gre/.test(o.tag) || k.includes("'") || EXTRA.includes(k))) continue;
  const typ = ((o.exchange.match(/(?:^|\/)1:([a-z0-9]+)/) || [])[1] || '').replace(/[^pdi3rts]/g, '');
  const lemma = (o.exchange.match(/(?:^|\/)0:([^/]+)/) || [])[1]?.toLowerCase();
  const m = meaning(o.translation), rel = lemma && lemma !== k && all.has(lemma) ? lemma + '|' + typ : '';
  if (!m) { if (rel) forms.set(k, rel); continue; }
  keep.set(k, [ipa(o.phonetic), fix(k, tw(m)), band(f || b), ...(rel ? [rel] : [])]);
}
for (const [k] of [...keep]) for (const m of (all.get(k).exchange || '').split('/')) { // every inflection of a kept word
  const [t, w] = m.split(':'); if ('pdi3rts'.includes(t) && w && /^[A-Za-z'-]+$/.test(w)) { const x = w.toLowerCase(); if (x !== k && !keep.has(x) && !forms.has(x)) forms.set(x, k + '|' + t); } }
for (const [k, v] of Object.entries(FIX.words)) { const o = keep.get(k) || ['', '', 0]; keep.set(k, [v[0] || o[0], v[1], o[2] && k !== 'is' ? o[2] : 1, ...(o[3] ? [o[3]] : [])]); forms.delete(k); }
const shards = {}; let nf = 0;
const shard = k => k[0] + ((k[1] || 'a') < 'i' ? 1 : (k[1] || 'a') < 'p' ? 2 : 3); // the app computes the same name
for (const [k, v] of keep) (shards[shard(k)] ||= {})[k] = v;
for (const [k, l] of forms) if (keep.has(l.split('|')[0])) { (shards[shard(k)] ||= {})[k] = '>' + l; nf++; }
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
let size = 0;
for (const [c, o] of Object.entries(shards)) { const s = JSON.stringify(Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))); size += Buffer.byteLength(s); writeFileSync(path.join(OUT, c + '.json'), s); }
console.log({ words: keep.size, forms: nf, files: Object.keys(shards).length, MB: +(size / 1e6).toFixed(2) });
