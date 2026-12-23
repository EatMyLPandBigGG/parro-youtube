// Parro access codes: a signed, offline-checkable licence.
//   PARRO1.<base64url payload>.<base64url signature>
// The payload is signed with ECDSA P-256. The app only holds the PUBLIC key, so it can check a
// code without a server, and nobody can make a code without the seller's private key file.
// Used by the app, admin/ (issuing codes), server/ (redeeming shop keys) and the tests.
{
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };

async function newKeyPair() {
  const k = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  const pick = ({ kty, crv, x, y, d }) => (d ? { kty, crv, x, y, d } : { kty, crv, x, y });
  return { publicKey: pick(await crypto.subtle.exportKey('jwk', k.publicKey)), privateKey: pick(await crypto.subtle.exportKey('jwk', k.privateKey)) };
}
const publicOf = ({ kty, crv, x, y }) => ({ kty, crv, x, y });

// what: { plan, start: 'YYYY-MM-DD', days (0 = never expires), name }
async function sign(privateJwk, { plan, start = dayKey(), days, name = '', id }) {
  if (!plan || !DAY.test(start) || !Number.isInteger(days) || days < 0) throw new Error('bad licence fields');
  const key = await crypto.subtle.importKey('jwk', privateJwk, ALG, false, ['sign']);
  const code = id || b64(crypto.getRandomValues(new Uint8Array(6)));
  const body = b64(enc.encode(JSON.stringify({ i: code, p: plan, s: start, e: days ? addDays(start, days) : '', n: String(name).slice(0, 60) })));
  return `PARRO1.${body}.${b64(await crypto.subtle.sign(SIG, key, enc.encode('PARRO1.' + body)))}`;
}

// People paste codes with line breaks, or paste the whole activation link: accept both.
const extract = text => (String(text || '').replace(/\s+/g, '').match(/PARRO1\.[\w-]+\.[\w-]+/) || [''])[0];

// -> { ok: true, id, plan, start, end, name } or { ok: false, why: 'format' | 'nokey' | 'signature' | 'expired' | 'revoked', ... }
async function verify(publicJwk, text, { now = dayKey(), revoked = [] } = {}) {
  const code = extract(text);
  if (!code) return { ok: false, why: 'format' };
  if (!publicJwk) return { ok: false, why: 'nokey' };
  const [, body, sig] = code.split('.');
  let p;
  try {
    const key = await crypto.subtle.importKey('jwk', publicOf(publicJwk), ALG, false, ['verify']);
    if (!await crypto.subtle.verify(SIG, key, unb64(sig), enc.encode('PARRO1.' + body))) return { ok: false, why: 'signature' };
    p = JSON.parse(dec.decode(unb64(body)));
  } catch { return { ok: false, why: 'signature' }; }
  const info = { id: String(p.i), plan: String(p.p), start: String(p.s), end: String(p.e || ''), name: String(p.n || ''), code };
  if (revoked.includes(info.id)) return { ok: false, why: 'revoked', ...info };
  if (info.end && now > info.end) return { ok: false, why: 'expired', ...info };
  return { ok: true, ...info };
}

globalThis.ParroLicense = { newKeyPair, sign, verify, extract, publicOf, dayKey, addDays };
}
