import { redis, loadGame, validDev, send, wrap } from './_lib.js';

// Dados públicos do sorteio: nomes e quem já abriu (sem revelar ninguém)
export default wrap(async (req, res) => {
  const { g, dev } = req.query;
  const game = await loadGame(g);
  if (!game) return send(res, 404, { error: 'Sorteio não encontrado. Confira o link com o organizador.' });
  const opened = (await redis('HKEYS', `c:${g}`)).map(Number);
  let mine = null;
  if (validDev(dev)) { const m = await redis('HGET', `dv:${g}`, dev); if (m !== null) mine = Number(m); }
  send(res, 200, { t: game.t, v: game.v, d: game.d, names: game.names, opened, mine });
});
