import { redis, norm, randId, randInt, send, body, wrap, TTL } from './_lib.js';

// Cria o sorteio. O resultado fica só no servidor: nem o organizador vê.
export default wrap(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  const b = body(req);
  const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const names = (Array.isArray(b.names) ? b.names : []).map(n => clip(n, 30)).filter(Boolean);
  if (names.length < 3) return send(res, 400, { error: 'Precisa de pelo menos 3 pessoas.' });
  if (names.length > 100) return send(res, 400, { error: 'Máximo de 100 pessoas.' });
  if (new Set(names.map(norm)).size !== names.length) return send(res, 400, { error: 'Tem nome repetido na lista.' });

  // Embaralha e forma um ciclo: ninguém tira a si mesmo
  const n = names.length, order = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = randInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const to = []; order.forEach((g, k) => { to[g] = order[(k + 1) % n]; });

  const id = randId(10), key = randId(24);
  const game = { t: clip(b.t, 40), v: clip(b.v, 20), d: clip(b.d, 20), names, to, key, created: Date.now() };
  await redis('SET', `g:${id}`, JSON.stringify(game), 'EX', TTL);
  send(res, 200, { id, key });
});
