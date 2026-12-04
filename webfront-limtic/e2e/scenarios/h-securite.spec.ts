import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { api, expect, ids, json, loadState, loginAs, solveAltcha, test } from '../support/helpers';

/** Parcours H — Sécurité (la limitation des connexions est dans z-limite-connexion.spec.ts, joué en dernier). */
const PROTEGES = ['/api/admin/chercheurs', '/api/admin/comptes', '/api/admin/doctorants', '/api/documents', '/api/report/campaigns',
  '/api/forms/F2?annee=2026', '/api/contact/admin/messages', '/api/publications/mes-publications'];
const ADMIN_SEUL = ['/api/admin/audit', '/api/admin/chercheurs', '/api/admin/comptes', '/api/admin/doctorants', '/api/report/campaigns', '/api/contact/admin/messages'];

test.describe('Parcours H — sécurité', () => {
  test('H1 — 401 sans session, jeton altéré refusé', async () => {
    const anon = await api();
    for (const p of PROTEGES) expect([401, 403], `${p} sans session`).toContain((await anon.get(p)).status());
    for (const p of ['/api/admin/chercheurs', '/api/report/campaigns']) expect((await anon.get(p)).status(), p).toBe(401);
    const s = await loginAs('admin');
    const [h, b] = s.accessToken.split('.');
    const faux = await api(`${h}.${b}.signaturefausse`);
    expect((await faux.get('/api/admin/chercheurs')).status(), 'jeton à signature altérée').toBe(401);
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString());
    payload.role = 'ROLE_DIRECTEUR';
    const forge = await api(`${h}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${s.accessToken.split('.')[2]}`);
    expect((await forge.get('/api/admin/chercheurs')).status(), 'jeton modifié').toBe(401);
    for (const c of [anon, faux, forge]) await c.dispose();
  });

  test('H2 — 403 selon le rôle (utilisateur, chercheur)', async () => {
    const user = await api((await loginAs('utilisateur')).accessToken);
    const cher = await api((await loginAs('chercheur1')).accessToken);
    for (const p of ADMIN_SEUL) {
      expect((await user.get(p)).status(), `utilisateur → ${p}`).toBe(403);
      // Les chercheurs (ROLE_MODERATEUR) remplissent le rapport : la liste des campagnes leur est ouverte.
      if (p !== '/api/report/campaigns') expect((await cher.get(p)).status(), `chercheur → ${p}`).toBe(403);
    }
    expect((await user.post('/api/moderateur/news', { data: { title: 'x', content: 'x', type: 'ACTUALITE', published: true } })).status()).toBe(403);
    expect((await cher.patch(`/api/admin/publications/${ids['pubChercheur2']}/statut`, { data: { statut: 'PUBLIEE' } })).status(),
      'un chercheur ne valide pas une publication').toBe(403);
    await user.dispose(); await cher.dispose();
  });

  test('H3 — inscriptionAdmin réservée au directeur ; le rôle ne se choisit pas à l’inscription', async () => {
    const corps = { nom: 'Pirate', prenom: 'Admin', email: `pirate.${loadState().run}@limtic.test`, motDePasse: 'Pirate-E2e-2026!', role: 'ROLE_ADMIN', domaineIds: [1] };
    const anon = await api();
    expect([401, 403]).toContain((await anon.post('/api/auth/inscriptionAdmin', { data: corps })).status());
    const admin = await api((await loginAs('admin')).accessToken);
    expect((await admin.post('/api/auth/inscriptionAdmin', { data: corps })).status(), 'administrateur (non directeur)').toBe(403);
    await admin.dispose();
    // Inscription publique avec un rôle forcé : le compte reste utilisateur
    const domaines = await json<any[]>(anon.get('/api/domaines'));
    // Captcha ALTCHA obligatoire, à usage unique (BUG-14)
    expect((await anon.post('/api/auth/inscription', { data: { ...corps, domaineIds: [domaines[0].id] } })).status(), 'sans captcha').toBe(400);
    expect((await anon.post('/api/auth/inscription', { data: { ...corps, domaineIds: [domaines[0].id], captchaToken: 'dev-token' } })).status(), 'captcha factice').toBe(400);
    const jeton = await solveAltcha();
    const r = await anon.post('/api/auth/inscription', { data: { ...corps, domaineIds: [domaines[0].id], captchaToken: jeton } });
    expect(r.status(), 'inscription avec un vrai captcha').toBe(201);
    const rejoue = await anon.post('/api/auth/inscription', { data: { ...corps, email: `rejeu.${loadState().run}@limtic.test`, domaineIds: [domaines[0].id], captchaToken: jeton } });
    expect(rejoue.status(), 'solution de captcha rejouée').toBe(400);
    if (r.status() < 300) {
      const s = await json<any>(anon.post('/api/auth/connexion', { data: { email: corps.email, motDePasse: corps.motDePasse } }));
      expect(s.role ?? s.compte?.role).toBe('ROLE_UTILISATEUR');
    }
    await anon.dispose();
  });

  test('H4 — aucune empreinte de mot de passe ni CIN en clair dans les réponses', async () => {
    const anon = await api();
    const publics = ['/api/public/stats', '/api/public/chercheurs', '/api/public/doctorants', '/api/public/masteriens', '/api/moderateur/news',
      '/api/moderateur/projects', '/api/moderateur/events', '/api/publications', '/api/domaines'];
    for (const p of publics) {
      const res = await anon.get(p);
      if (res.status() !== 200) continue;
      const t = await res.text();
      expect(t, `${p} : empreinte`).not.toMatch(/\$2[aby]\$\d{2}\$/);
      expect(t, `${p} : champ mot de passe`).not.toMatch(/"(motDePasse|password)"\s*:/i);
      expect(t, `${p} : CIN`).not.toMatch(/0999\d{4}|0990000\d/);
    }
    const admin = await api((await loginAs('admin')).accessToken);
    for (const p of ['/api/admin/comptes', '/api/admin/chercheurs']) {
      const t = await (await admin.get(p)).text();
      expect(t, `${p} : empreinte`).not.toMatch(/\$2[aby]\$\d{2}\$/);
      expect(t, `${p} : CIN en clair`).not.toMatch(/0999\d{4}/);
    }
    // D1 (BUG-08) : doctorants, mastériens, cadres — CIN masqué dans les listes
    for (const p of ['/api/admin/doctorants', '/api/admin/masteriens', '/api/admin/cadres']) {
      const t = await (await admin.get(p)).text();
      expect(t, `${p} : CIN en clair (BUG-08)`).not.toMatch(/"\d{8}"/);
      expect(t, `${p} : champ cin`).not.toMatch(/"cin"\s*:/);
    }
    await admin.dispose(); await anon.dispose();
  });

  test('H5 — CORS limité à l’origine du front', async () => {
    const anon = await api();
    const ok = await anon.fetch('/api/public/stats', { method: 'OPTIONS', headers: { Origin: 'http://localhost:4200', 'Access-Control-Request-Method': 'GET' } });
    expect(ok.headers()['access-control-allow-origin']).toBe('http://localhost:4200');
    const ko = await anon.fetch('/api/public/stats', { method: 'OPTIONS', headers: { Origin: 'https://site-malveillant.example', 'Access-Control-Request-Method': 'GET' } });
    expect(ko.headers()['access-control-allow-origin']).toBeUndefined();
    await anon.dispose();
  });

  test('H8 — mot de passe provisoire : tout accès bloqué jusqu’au changement (API et interface)', async ({ page, issues }) => {
    const run = loadState().run;
    const compte = { nom: 'Provisoire', prenom: 'Compte', email: `provisoire.${run}.${Date.now()}@limtic.test`, motDePasse: 'Provisoire-E2e-2026!', role: 'ROLE_ADMIN', motDePasseProvisoire: true };
    const definitif = 'Definitif-E2e-2026!';
    const admin = await api((await loginAs('admin')).accessToken);
    await json(admin.post('/api/admin/comptes', { data: compte }));
    await admin.dispose();

    // API : la connexion signale le mot de passe provisoire, toute autre requête protégée est refusée
    const anon = await api();
    const s = await json<any>(anon.post('/api/auth/connexion', { data: { email: compte.email, motDePasse: compte.motDePasse } }));
    expect(s.motDePasseProvisoire).toBe(true);
    const bloque = await api(s.accessToken);
    for (const p of ['/api/admin/comptes', '/api/admin/chercheurs', '/api/documents']) {
      const r = await bloque.get(p);
      expect(r.status(), `${p} avant le changement`).toBe(403);
      expect((await r.json()).code).toBe('MOT_DE_PASSE_PROVISOIRE');
    }
    expect((await bloque.get('/api/compte/moi')).status(), 'son propre compte reste lisible').toBe(200);
    const meme = await bloque.put('/api/compte/moi/mot-de-passe', { data: { ancienMotDePasse: compte.motDePasse, nouveauMotDePasse: compte.motDePasse } });
    expect(meme.status(), 'nouveau mot de passe identique au provisoire').toBe(400);
    await bloque.dispose();

    // Interface : la connexion mène à la page de changement, l'administration y renvoie
    await page.goto('/auth');
    await page.locator('#login-email').fill(compte.email);
    await page.locator('#login-password').fill(compte.motDePasse);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/changer-mot-de-passe/);
    await page.goto('/admin/comptes');
    await expect(page).toHaveURL(/\/changer-mot-de-passe/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choisissez votre mot de passe');
    await page.locator('#pwd-ancien').fill(compte.motDePasse);
    await page.locator('#pwd-nouveau').fill(definitif);
    await page.locator('#pwd-confirmation').fill('Autre-E2e-2026!');
    await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
    await expect(page.getByText('Les deux mots de passe ne correspondent pas.')).toBeVisible();
    await page.locator('#pwd-confirmation').fill(definitif);
    await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
    await expect(page).toHaveURL(/\/admin\/comptes/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Après le changement : ancien mot de passe refusé, accès ouvert avec le nouveau
    expect((await anon.post('/api/auth/connexion', { data: { email: compte.email, motDePasse: compte.motDePasse } })).status()).toBe(401);
    const apres = await json<any>(anon.post('/api/auth/connexion', { data: { email: compte.email, motDePasse: definitif } }));
    expect(apres.motDePasseProvisoire).toBe(false);
    const libre = await api(apres.accessToken);
    expect((await libre.get('/api/admin/comptes')).status()).toBe(200);
    await libre.dispose(); await anon.dispose();
    expect(issues.console, 'erreurs console').toEqual([]);
  });

  test('H6 — aucun secret dans le dépôt (git grep)', () => {
    const racine = join(__dirname, '..', '..', '..');
    const suivis = execSync('git ls-files', { cwd: racine, encoding: 'utf8' }).split('\n');
    expect(suivis.filter(f => /(^|\/)\.env(\.|$)/.test(f) && !/\.example$/.test(f)), 'fichier .env suivi').toEqual([]);
    const motif = String.raw`(jwt[._-]?secret|db[._-]?password|cin[._-]?key|secret[._-]?key|api[._-]?key)\s*=\s*[^$\s{][^\s]{5,}`; // affectations (properties, .env, code)
    let sortie = '';
    try {
      sortie = execSync(`git grep -nIiE "${motif}" -- . ":!*.md" ":!**/package-lock.json" ":!webfront-limtic/e2e/**"`, { cwd: racine, encoding: 'utf8' });
    } catch { sortie = ''; } // git grep : code 1 quand rien n'est trouvé
    const lignes = sortie.split('\n').filter(l => l && !/api-key=disabled/.test(l));
    expect(lignes, 'secrets en clair').toEqual([]);
    let e2e = '';
    try { e2e = execSync('git grep -nI "AdminE2e-Test-2026" -- . ":!webfront-limtic/e2e/**" ":!docs/**"', { cwd: racine, encoding: 'utf8' }).trim(); } catch { e2e = ''; }
    expect(e2e, 'mot de passe de test hors du dossier e2e').toBe('');
  });
});
