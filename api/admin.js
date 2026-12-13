import { redis, loadGame, safeEq, send, body, wrap } from './_lib.js';

// Painel do organizador: ver quem já abriu e liberar um nome (apaga o PIN e os aparelhos ligados a ele).
// O organizador nunca vê quem tirou quem.
export default wrap(async (req, res) => {
  const p = req.method === 'POST' ? body(req) : req.query;
  const game = await loadGame(p.g);
  if (!game || !safeEq(p.k || '', game.key)) return send(res, 403, { error: 'Link de organizador inválido.' });
  const C = `c:${p.g}`, D = `dv:${p.g}`, P = `p:${p.g}`, T = `t:${p.g}`;
  if (req.method === 'POST') {
    const F = String(Number(p.i));
    await redis('HDEL', C, F); await redis('HDEL', P, F); await redis('HDEL', T, F);
    const all = (await redis('HGETALL', D)) || [];
    for (let j = 0; j < all.length; j += 2) if (all[j + 1] === F) await redis('HDEL', D, all[j]);
  }
  const opened = (await redis('HKEYS', C)).map(Number);
  const tries = (await redis('HGETALL', T)) || [];
  const locked = [];
  for (let j = 0; j < tries.length; j += 2) if (Number(tries[j + 1]) >= 5) locked.push(Number(tries[j]));
  send(res, 200, { t: game.t, v: game.v, d: game.d, names: game.names, opened, locked });
});
