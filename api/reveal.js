import crypto from 'node:crypto';
import { redis, loadGame, validDev, send, body, wrap, TTL } from './_lib.js';

const MAX_TRIES = 5;
const validPin = p => typeof p === 'string' && /^\d{4}$/.test(p);
const pinHash = (g, idx, pin, key) => crypto.createHash('sha256').update(`${g}:${idx}:${pin}:${key}`).digest('hex');

// Revela o amigo secreto.
// 1ª vez: a pessoa cria um PIN e o nome fica dela.
// Outro navegador/celular: só abre com o PIN. Cada aparelho só abre 1 nome.
export default wrap(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  const { g, i, dev, pin } = body(req);
  const game = await loadGame(g);
  if (!game) return send(res, 404, { error: 'Sorteio não encontrado.' });
  const idx = Number(i);
  if (!Number.isInteger(idx) || idx < 0 || idx >= game.names.length) return send(res, 400, { error: 'Nome inválido.' });
  if (!validDev(dev)) return send(res, 400, { error: 'Não consegui identificar este navegador. Tente de novo.' });

  const C = `c:${g}`, D = `dv:${g}`, P = `p:${g}`, T = `t:${g}`, F = String(idx);
  const name = game.names[idx];
  const ok = async () => {
    for (const k of [C, D, P, T]) await redis('EXPIRE', k, TTL);
    send(res, 200, { me: name, to: game.names[game.to[idx]] });
  };

  // Este aparelho já está ligado a um nome?
  const cur = await redis('HGET', D, dev);
  if (cur !== null) {
    if (Number(cur) !== idx) return send(res, 409, { error: `Este aparelho já abriu o amigo secreto de ${game.names[Number(cur)]}. Cada aparelho só abre um nome.` });
    return ok();
  }

  // Nome ainda livre: precisa criar o PIN
  if (!(await redis('HEXISTS', C, F))) {
    if (!validPin(pin)) return send(res, 400, { needNewPin: true, error: 'Crie um PIN de 4 números.' });
    if (await redis('HSETNX', C, F, dev)) {
      await redis('HSET', P, F, pinHash(g, idx, pin, game.key));
      await redis('HSET', D, dev, F);
      return ok();
    }
  }

  // Nome já aberto antes: só com o PIN
  if (!validPin(pin)) return send(res, 409, { needPin: true, error: `${name} já abriu antes. Se for você, digite seu PIN.` });
  const tries = await redis('HINCRBY', T, F, 1);
  if (tries > MAX_TRIES) return send(res, 423, { locked: true, error: 'PIN errado muitas vezes. Peça para o organizador liberar seu nome.' });
  const saved = await redis('HGET', P, F);
  if (saved !== pinHash(g, idx, pin, game.key)) {
    const left = MAX_TRIES - tries;
    return send(res, 403, left > 0 ? { needPin: true, error: `PIN errado. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}.` }
                                   : { locked: true, error: 'PIN errado muitas vezes. Peça para o organizador liberar seu nome.' });
  }
  await redis('HDEL', T, F);
  if (!(await redis('HSETNX', D, dev, F)) && Number(await redis('HGET', D, dev)) !== idx)
    return send(res, 409, { error: 'Este aparelho já abriu outro nome.' });
  return ok();
});
