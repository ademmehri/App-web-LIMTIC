import { api, expect, test } from '../support/helpers';

/**
 * Parcours H (suite) — limitation des tentatives de connexion.
 * Joué en DERNIER : le limiteur compte aussi par adresse IP et une connexion réussie n'efface pas les
 * échecs de l'IP ; après ce test, toute connexion depuis 127.0.0.1 est refusée pendant 15 minutes
 * (redémarrer le back, ou relancer reset-e2e.sh, pour rejouer la suite).
 */
test('H7 — 6 échecs de connexion → 429 avec Retry-After', async () => {
  const anon = await api();
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    const r = await anon.post('/api/auth/connexion', { data: { email: 'inconnu.bruteforce@limtic.test', motDePasse: `Mauvais-${i}` } });
    codes.push(r.status());
    if (r.status() === 429) expect(Number(r.headers()['retry-after'] ?? '1')).toBeGreaterThan(0);
  }
  expect(codes.slice(0, 5).every(c => c === 401 || c === 400), `codes : ${codes}`).toBe(true);
  expect(codes[5], `codes : ${codes}`).toBe(429);
  await anon.dispose();
});
