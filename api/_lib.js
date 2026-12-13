import crypto from 'node:crypto';

const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const TTL = 60 * 60 * 24 * 90; // 90 dias

// Executa um comando no Upstash Redis via REST (sem dependências)
export async function redis(...cmd) {
  if (!URL || !TOKEN) throw new Error('Banco de dados não configurado no Vercel');
  const res = await fetch(URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await res.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

export const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const randId = n => crypto.randomBytes(n).toString('base64url').replace(/[-_]/g, '').slice(0, n);
export const randInt = n => crypto.randomInt(n);
export const validDev = d => typeof d === 'string' && /^[a-zA-Z0-9-]{16,64}$/.test(d);
export const validId = g => typeof g === 'string' && /^[a-zA-Z0-9]{6,16}$/.test(g);

export async function loadGame(g) {
  if (!validId(g)) return null;
  const raw = await redis('GET', `g:${g}`);
  return raw ? JSON.parse(raw) : null;
}

export function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

export function send(res, code, data) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(code).json(data);
}

export function wrap(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) { console.error(e); send(res, 500, { error: 'Erro no servidor. Tente de novo em instantes.' }); }
  };
}
