import { ACCOUNTS, api, expect, login, test } from '../support/helpers';

/**
 * Parcours H (suite) — limitation des tentatives de connexion (BUG-35) :
 * - 5 échecs pour un couple IP + e-mail → ce couple est bloqué (429, Retry-After) ;
 * - 30 échecs depuis une IP → les nouveaux couples de cette IP sont bloqués ;
 * - un compte déjà connecté depuis l'IP n'est jamais bloqué par les échecs des autres comptes.
 * Joué en DERNIER : après ce test, les comptes jamais connectés depuis 127.0.0.1 sont bloqués 15 minutes
 * (les comptes de test, déjà connectés, ne le sont pas). Redémarrer le back efface les compteurs.
 */
test('H7 — limite par couple IP + e-mail, limite large par IP', async () => {
  const anon = await api();
  const essai = (email: string, mdp: string) => anon.post('/api/auth/connexion', { data: { email, motDePasse: mdp } });

  // Règle 1 : 5 échecs pour le couple → 429 au 6e
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    const r = await essai('inconnu.bruteforce@limtic.test', `Mauvais-${i}`);
    codes.push(r.status());
    if (r.status() === 429) expect(Number(r.headers()['retry-after'] ?? '0')).toBeGreaterThan(0);
  }
  expect(codes.slice(0, 5).every(c => c === 401 || c === 400), `codes : ${codes}`).toBe(true);
  expect(codes[5], `codes : ${codes}`).toBe(429);

  // Un autre compte depuis la même IP se connecte normalement
  await login(ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // Règle 2 : 30 échecs depuis l'IP (comptes différents) → un nouveau couple est bloqué…
  // (d'autres échecs de la suite ont pu compter dans la fenêtre : 401 puis 429 une fois la limite atteinte)
  for (let i = 0; i < 25; i++) expect([401, 429]).toContain((await essai(`spray.${i}@limtic.test`, 'Mauvais')).status());
  expect((await essai('nouveau.compte@limtic.test', 'Mauvais')).status(), 'nouveau couple après 30 échecs de l’IP').toBe(429);
  // … mais un compte déjà connecté depuis cette IP n'est pas bloqué par les échecs des autres.
  const s = await login(ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  expect(s.accessToken).toBeTruthy();
  await anon.dispose();
});
