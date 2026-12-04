import { ACCOUNTS, api, checkAltcha, expect, json, loadState, login, settle, solveAltcha, test } from '../support/helpers';

/** Parcours E — Utilisateur inscrit : recommandations. */
test.describe('Parcours E — utilisateur inscrit', () => {
  const U = ACCOUNTS.utilisateur;

  test('E1 — inscription avec choix des domaines d’intérêt (au moins un obligatoire)', async ({ page, issues }) => {
    // Sans domaine : refusé par le back…
    const anon = await api();
    const sans = await anon.post('/api/auth/inscription', { data: { nom: 'Sans', prenom: 'Domaine', email: `sans.domaine.${loadState().run}@limtic.test`, motDePasse: 'Utilisateur-E2e!', domaineIds: [], captchaToken: await solveAltcha() } });
    expect(sans.status(), 'inscription sans domaine acceptée par le back').toBe(400);
    await anon.dispose();

    await page.goto('/auth');
    await settle(page);
    await page.getByRole('button', { name: /Inscription|Créer un compte/ }).first().click();
    await page.locator('#reg-prenom').fill('Ulysse');
    await page.locator('#reg-nom').fill('Visiteur');
    await page.locator('#reg-email').fill(U.email);
    await page.locator('#reg-password').fill(U.password);
    await page.locator('#reg-confirm').fill(U.password);
    await page.locator('input[formcontrolname=confidentialite]').check();
    await page.getByRole('button', { name: /^Continuer/ }).click();
    // … et par l'interface
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByRole('alert').first(), 'message : au moins un domaine').toContainText(/au moins un/i);
    await page.locator('button.chip').filter({ hasText: loadState().axeNom }).click();
    await page.locator('button.chip').filter({ hasText: 'Intelligence artificielle' }).click();
    // Captcha ALTCHA (BUG-14) : obligatoire, résolu par le widget
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByRole('alert').first()).toContainText(/robot/i);
    await checkAltcha(page);
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await page.waitForURL(u => !u.pathname.startsWith('/auth'), { timeout: 20_000 });
    expect(issues.http).toEqual([]);
  });

  test('E2 — domaines enregistrés et recommandations (Ollama + pgvector)', async ({ page, issues }) => {
    test.setTimeout(240_000);
    const s = await login(U.email, U.password);
    const ctx = await api(s.accessToken);
    const domaines = await json<any[]>(ctx.get('/api/compte/domaines'));
    const noms = domaines.map(d => d.nom ?? d);
    expect(noms).toContain(loadState().axeNom);
    expect(noms).toContain('Intelligence artificielle');
    const reco = await json<any>(ctx.get('/api/ia/recommander'), [200]);
    await ctx.dispose();
    const list = reco.recommandations ?? reco.resultats ?? reco;
    expect(Array.isArray(list) ? list.length : 0, `recommandations API : ${JSON.stringify(reco).slice(0, 300)}`).toBeGreaterThan(0);

    await page.addInitScript(sess => {
      localStorage.setItem('limtic_access_token', sess.accessToken);
      localStorage.setItem('limtic_refresh_token', sess.refreshToken ?? '');
      localStorage.setItem('limtic_user', JSON.stringify(sess));
    }, s);
    await page.goto('/publications');
    await settle(page);
    const panel = page.getByRole('heading', { name: 'Recommandé pour vous' }).first();
    const tab = page.getByRole('tab', { name: /Recommand/ });
    if (await tab.count()) await tab.first().click();
    await expect(panel).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('list', { name: 'Recommandé pour vous' }).getByRole('link').first(), 'au moins une recommandation affichée').toBeVisible({ timeout: 120_000 });
    expect(issues.http).toEqual([]);
  });

  test('E3 — aucun accès à /admin (redirection)', async ({ page }) => {
    const s = await login(U.email, U.password);
    await page.addInitScript(sess => {
      localStorage.setItem('limtic_access_token', sess.accessToken);
      localStorage.setItem('limtic_user', JSON.stringify(sess));
    }, s);
    await page.goto('/admin');
    await settle(page);
    expect(new URL(page.url()).pathname).not.toMatch(/^\/admin/);
    const ctx = await api(s.accessToken);
    expect((await ctx.get('/api/admin/chercheurs')).status()).toBe(403);
    await ctx.dispose();
  });
});
