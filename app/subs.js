// Subtitles: reading pasted text, joining fragments into sentences, and matching a Chinese track by time.
{
const T = /(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?/;
const sec = m => (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? +('0.' + m[4].padStart(3, '0')) : 0);
// YouTube puts a spoken-style label ("1 minute, 5 seconds", "1 分鐘 5 秒") after some time codes
const LABEL = /^(\d+\s*(小時|分鐘|分|秒鐘|秒|hours?|minutes?|seconds?)[,、，\s]*)+$/i;
const wide = s => /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(s);
const join = (a, b) => (!a ? b : !b ? a : wide(a.slice(-1)) && wide(b[0]) ? a + b : a + ' ' + b);

// .srt / .vtt cues, or a copied YouTube transcript (a time, then its text). -> [{t, e, en}], or [] when there are no times
function parse(txt) {
  const out = [], rows = String(txt).replace(/\r/g, '').split('\n'); let cur = null;
  if (/-->/.test(txt)) {
    for (const r of rows) {
      const a = r.split('-->'), v = r.replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').trim();
      if (a.length === 2 && T.test(a[0]) && T.test(a[1])) { cur = { t: sec(a[0].match(T)), e: sec(a[1].match(T)), en: '' }; out.push(cur); }
      else if (!v) cur = null;
      else if (cur) cur.en = join(cur.en, v);
    }
  } else {
    for (const r of rows) {
      const v = r.trim(), m = v.match(/^((?:\d+:)?\d{1,2}:\d{2})(?:\s+(\S.*))?$/);
      if (m) { cur = { t: sec(m[1].match(T)), en: m[2] || '' }; out.push(cur); }
      else if (cur && v && !LABEL.test(v)) cur.en = join(cur.en, v);
    }
  }
  const ok = out.filter(x => x.en);
  // auto captions overlap: a cue ends when the next one starts
  ok.forEach((x, i) => { const n = ok[i + 1]; if (n && (x.e == null || x.e > n.t) && n.t > x.t) x.e = n.t; });
  return ok;
}

// Join short fragments into whole sentences. Captions without punctuation are left alone.
const END = /[.!?。！？…]["'”’」』)）]*$/;
function merge(cues, lang = 'en') {
  const ends = cues.filter(c => END.test(c.en)).length;
  if (cues.length < 3 || ends < cues.length / 8) return cues;
  const max = lang === 'en' ? 150 : 60, out = []; let cur = null;
  for (const c of cues) {
    const gap = cur && cur.e != null && c.t - cur.e > 2;
    if (cur && !END.test(cur.en) && !gap && cur.en.length + c.en.length < max && (c.e ?? c.t) - cur.t < 14) { cur.en = join(cur.en, c.en); cur.e = c.e; }
    else { cur = { ...c }; out.push(cur); }
  }
  return out;
}

// Give each line the Chinese that is on screen at the same time. -> array of strings, or null when it cannot match
function align(lines, zhText) {
  const zh = parse(zhText);
  if (zh.length && lines.every(l => l.t != null)) {
    const out = lines.map(() => ''); let i = 0;
    for (const z of zh) {
      const mid = z.t + Math.min(((z.e ?? z.t + 1) - z.t) / 2, 1);
      while (i < lines.length - 1 && lines[i + 1].t <= mid) i++;
      out[i] = join(out[i], z.en);
    }
    return out;
  }
  const rows = (zh.length ? zh.map(z => z.en) : String(zhText).split('\n').map(s => s.trim()).filter(Boolean));
  if (rows.length === lines.length) return rows;
  const sents = (rows.join('').match(/[^。！？!?]+[。！？!?」』）]*/g) || []).map(s => s.trim()).filter(Boolean);
  return sents.length === lines.length ? sents : null;
}

function sentences(body, lang) {
  return body.replace(/\s+/g, ' ').match(lang === 'ja' ? /[^。！？!?]+[。！？!?」』）]*\s*/g : /[^.!?]+(?:[.!?]+(?=\d)[^.!?]+)*[.!?"”’)]*\s*/g)?.map(s => s.trim()).filter(Boolean).slice(0, 300) || [body];
}
globalThis.ParroSubs = { parse, merge, align, sentences };
}
