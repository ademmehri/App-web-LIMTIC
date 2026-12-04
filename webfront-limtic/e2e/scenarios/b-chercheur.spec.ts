import { join } from 'node:path';
import { OUT, api, expect, ids, json, loadState, loginAs, settle, test, useSession } from '../support/helpers';

/** Parcours B — Chercheur : sa production et sa page. */
test.describe('Parcours B — chercheur', () => {
  const RUN: string = loadState().run ?? 'x';
  const TITRE = `Segmentation IRM par apprentissage profond ${RUN}`;

  test('B1 — menu limité au périmètre du chercheur', async ({ page, issues }) => {
    await useSession(page, await loginAs('chercheur1'));
    await page.goto('/admin');
    await settle(page);
    const nav = await page.locator('nav, aside').first().innerText();
    expect(nav).toMatch(/Mes publications/);
    for (const interdit of ['Comptes', 'Journal d’audit', 'Paramètres', 'Import de données', 'Messages']) {
      expect(nav, `entrée « ${interdit} » visible pour un chercheur`).not.toContain(interdit);
    }
    for (const url of ['/admin/comptes', '/admin/journal', '/admin/messages']) {
      await page.goto(url);
      await settle(page);
      expect(page.url(), `${url} accessible au chercheur`).not.toContain(url);
    }
    expect(issues.console).toEqual([]);
  });

  test('B2 — soumettre un article de revue avec l’assistant (résumé par Ollama)', async ({ page, issues }) => {
    test.setTimeout(300_000);
    await useSession(page, await loginAs('chercheur1'));
    await page.goto('/admin/publications/nouvelle');
    await settle(page);
    const next = () => page.getByRole('button', { name: /^Suivant/ }).click();

    // 1. Type
    await page.locator('label.kind').filter({ hasText: /Article de revue/ }).click();
    await next();
    // 2. Informations
    await page.locator('#wz-titre').fill(TITRE);
    await page.locator('#wz-annee').fill('2026');
    await page.locator('#wz-journal').fill('Journal of Test Imaging');
    await page.locator('#wz-q').selectOption('Q1');
    await page.locator('#wz-doi').fill(`10.1234/e2e.${RUN}`);
    await next();
    // 3. Auteurs : interne (chercheur 2) + externe, ordre vérifié
    const picker = page.getByRole('combobox', { name: 'Ajouter un auteur du LIMTIC' });
    await picker.fill('Bilel');
    await page.getByRole('option', { name: /Bilel/ }).first().click();
    await page.getByRole('button', { name: /Ajouter un auteur externe/ }).click();
    await page.getByLabel('Prénom').fill('Jean');
    await page.getByLabel('Nom', { exact: true }).fill('Externe');
    await page.getByRole('button', { name: /Ajouter l’auteur/ }).click();
    const authors = page.locator('li.author');
    await expect(authors.last()).toContainText('Jean Externe');
    expect(await authors.count()).toBeGreaterThanOrEqual(2);
    await next();
    // 4. Fichier et résumé : le résumé est généré par Ollama à partir du PDF
    await page.locator('input[type=file]').first().setInputFiles(join(OUT, 'article-fr.pdf'));
    await expect(page.locator('#wz-resume')).not.toHaveValue('', { timeout: 240_000 });
    const resume = await page.locator('#wz-resume').inputValue();
    expect(resume.length, 'résumé généré').toBeGreaterThan(40);
    await next();
    // 5. Axe et visibilité
    await page.locator('label.chip-check').filter({ hasText: loadState().axeNom }).click();
    await next();
    // 6. Vérification puis soumission
    await page.getByRole('button', { name: /Soumettre|Envoyer|Enregistrer la publication/ }).last().click();
    await page.waitForURL(/mes-publications|admin\/publications$/, { timeout: 30_000 });

    const c1 = await loginAs('chercheur1');
    const ctx = await api(c1.accessToken);
    const mine = await json<any[]>(ctx.get('/api/publications/mes-publications'));
    await ctx.dispose();
    const pub = mine.find(p => p.titre === TITRE);
    expect(pub, 'publication enregistrée').toBeTruthy();
    expect(pub.statut).toBe('EN_ATTENTE');
    ids['pubChercheur1'] = pub.id;
    // Champs propres au type (revue, quartile), auteurs ordonnés et axe : conservés par le back (BUG-10)
    expect(pub.type).toBe('REVUE');
    expect(pub.venue, 'revue conservée').toBe('Journal of Test Imaging');
    expect(pub.details.journal).toBe('Journal of Test Imaging');
    expect(pub.classement, 'quartile Q1 conservé').toEqual({ systeme: 'SJR', niveau: 'Q1' });
    const auteurs = pub.details.auteurs.map((a: any) => `${a.prenom} ${a.nom}`);
    expect(auteurs[auteurs.length - 1], 'auteur externe conservé, en dernière position').toBe('Jean Externe');
    expect(pub.details.auteurs.find((a: any) => /Bilel/.test(a.prenom))?.chercheurId, 'auteur interne relié à sa fiche').toBeTruthy();
    expect(pub.axes?.map((a: any) => a.nom), 'axe conservé').toContain(loadState().axeNom);
    expect(issues.http).toEqual([]);
  });

  test('B3 — impossible de modifier la publication d’un autre chercheur (403)', async () => {
    const c2 = await loginAs('chercheur2');
    const ctx = await api(c2.accessToken);
    // Le type et le support sont obligatoires (partie JSON « details », BUG-10)
    const sansType = await ctx.post('/api/publications', { multipart: { titre: `Sans type ${RUN}`, resume: 'x', anneePublication: '2026' } });
    expect(sansType.status(), 'publication sans type refusée').toBe(400);
    const details = (d: object) => ({ name: 'details.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
    const sansRevue = await ctx.post('/api/publications', { multipart: {
      titre: `Sans revue ${RUN}`, resume: 'x', anneePublication: '2026', details: details({ type: 'REVUE' }),
    } });
    expect(sansRevue.status(), 'article sans revue refusé').toBe(400);
    // Le chercheur 2 crée sa propre publication (servira au rejet en C1) ; sans liste d'auteurs, il en est l'auteur
    const own = await json<any>(ctx.post('/api/publications', { multipart: {
      titre: `Publication à rejeter ${RUN}`, resume: 'Résumé de test.', anneePublication: '2026', motsCles: 'test',
      details: details({ type: 'CONFERENCE_NATIONALE', conference: 'Colloque fictif e2e', lieu: 'Tunis' }),
    } }));
    expect(own.details.auteurs).toHaveLength(1);
    ids['pubChercheur2'] = own.id;
    const res = await ctx.put(`/api/publications/${ids['pubChercheur1']}`, { multipart: {
      titre: 'Piratage', resume: 'x', anneePublication: '2026',
    } });
    expect(res.status()).toBe(403);
    const del = await ctx.delete(`/api/publications/${ids['pubChercheur1']}`);
    expect(del.status()).toBe(403);
    await ctx.dispose();
  });

  test('B4 — modifier sa propre fiche (bio, liens)', async ({ page }) => {
    const c1 = await loginAs('chercheur1');
    const ctx = await api(c1.accessToken);
    const fiche = await json<any>(ctx.get('/api/chercheur/ma-fiche'));
    await json(ctx.put('/api/chercheur/ma-fiche', { data: { ...fiche, biographie: `Bio mise à jour ${RUN}`, linkedinUrl: 'https://www.linkedin.com/in/amel-testeur' } }));
    const after = await json<any>(ctx.get('/api/chercheur/ma-fiche'));
    expect(JSON.stringify(after)).toContain(`Bio mise à jour ${RUN}`);
    // Un chercheur ne modifie pas la fiche d'un autre
    expect((await ctx.put(`/api/admin/chercheurs/${ids['chercheur2']}`, { data: { biographie: 'x' } })).status()).toBe(403);
    await ctx.dispose();
    // Écran : « Mon compte »
    await useSession(page, c1);
    await page.goto('/admin/profil');
    await settle(page);
    await expect(page.locator('h1')).toBeVisible();
  });

  test('B5 — proposer une actualité : en attente de validation', async () => {
    const c1 = await loginAs('chercheur1');
    const ctx = await api(c1.accessToken);
    const n = await json<any>(ctx.post('/api/moderateur/news', { data: {
      title: `Proposition d’actualité ${RUN}`, content: 'Proposée par un chercheur.', type: 'ACTUALITY', published: true,
    } }));
    ids['newsChercheur'] = n.id;
    // D2 (BUG-11) : une proposition de chercheur attend la validation de l'administration.
    expect(n.statut).toBe('EN_ATTENTE');
    expect(n.published).toBe(false);
    const miennes = await json<any[]>(ctx.get('/api/moderateur/news'));
    expect(miennes.find(x => x.id === n.id)?.statut, 'le chercheur voit le statut de sa proposition').toBe('EN_ATTENTE');
    await ctx.dispose();
    const publicList = await json<any[]>((await api()).get('/api/moderateur/news'));
    expect(publicList.some(x => x.id === n.id), 'actualité de chercheur publiée sans validation').toBe(false);
    // Un autre chercheur ne voit pas la proposition et ne peut ni la modifier ni la supprimer.
    const c2 = await api((await loginAs('chercheur2')).accessToken);
    expect((await json<any[]>(c2.get('/api/moderateur/news'))).some(x => x.id === n.id)).toBe(false);
    expect((await c2.put(`/api/moderateur/news/${n.id}`, { data: { title: 'x', content: 'x', type: 'ACTUALITY', published: true } })).status()).toBe(403);
    expect((await c2.delete(`/api/moderateur/news/${n.id}`)).status()).toBe(403);
    expect((await c2.put(`/api/moderateur/news/${n.id}/valider`)).status(), 'un chercheur ne valide pas').toBe(403);
    await c2.dispose();
  });
});

