import { join } from 'node:path';
import { api, expect, ids, json, loginAs, OUT, settle, test, useSession } from '../support/helpers';

/**
 * Parcours F — Moteur de recherche documentaire : API de recherche, pages publiques (/documents,
 * /documents/{id}, /thematiques) et administration par l'interface.
 */
const TITRES = {
  fr: 'Segmentation des images médicales par apprentissage profond',
  en: 'Deep learning for medical image segmentation: an uncertainty-aware approach',
  these: 'Thèse de test : optimisation des réseaux de capteurs sans fil',
};

async function anon() { return api(); }

test.describe('Parcours F — documents', () => {
  test('F1 — téléversement des 3 PDF, extraction, statut « À vérifier »', async ({ page, issues }) => {
    test.setTimeout(240_000);
    const admin = await loginAs('admin');
    await useSession(page, admin);
    await page.goto('/admin/documents/televerser');
    await settle(page);
    await page.locator('input[type=file]').setInputFiles(['article-fr.pdf', 'article-en.pdf', 'these.pdf'].map(f => join(OUT, f)));
    await expect(page.getByText('Envoyé : prêt à vérifier')).toHaveCount(3, { timeout: 180_000 });

    const ctx = await api(admin.accessToken);
    const docs = await json<any[]>(ctx.get('/api/documents'));
    await ctx.dispose();
    for (const [k, titre] of Object.entries(TITRES)) {
      const d = docs.filter(x => x.titre === titre && x.statut === 'A_VERIFIER').sort((a, b) => b.id - a.id)[0];
      expect(d, `document « ${titre} » extrait et à vérifier`).toBeTruthy();
      ids[`doc_${k}`] = d.id;
    }
    const fr = docs.find(x => x.id === ids['doc_fr']);
    expect(fr.auteurs).toContain('Amel Testeur');
    expect(fr.annee).toBe(2026);
    expect(fr.langue).toBe('FR');
    expect(docs.find(x => x.id === ids['doc_en']).langue).toBe('EN');
    // Les mots-clés ne doivent pas absorber le texte intégral (fuite en « résumé seul »)
    expect(fr.motsCles).toBe('apprentissage profond, segmentation, imagerie médicale, IRM');
    expect(fr.visibilite, 'privé par défaut').toBe('PRIVE');
    expect(issues.http).toEqual([]);
  });

  test('F2 — écran de vérification : texte extrait par page, publication « Public »', async ({ page, issues }) => {
    const admin = await loginAs('admin');
    await useSession(page, admin);
    await page.goto(`/admin/documents/${ids['doc_fr']}`);
    await settle(page);
    await expect(page.getByRole('heading', { name: TITRES.fr })).toBeVisible();
    await page.getByRole('tab', { name: /Texte/ }).click();
    await expect(page.getByRole('tabpanel')).toContainText('zygomorphique');
    await page.getByRole('button', { name: /^\s*Publier/ }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('radio', { name: /^Public\b(?!, résumé)/ }).check();
    const rights = dlg.getByRole('checkbox', { name: /droit de diffuser/ });
    if (await rights.count()) await rights.check();
    await dlg.getByRole('button', { name: 'Enregistrer et publier' }).click();
    await expect.poll(async () => {
      const ctx = await api(admin.accessToken);
      const d = await json<any>(ctx.get(`/api/documents/${ids['doc_fr']}`));
      await ctx.dispose();
      return `${d.statut}/${d.visibilite}`;
    }, { timeout: 15_000 }).toBe('PUBLIE/PUBLIC');

    // Article anglais : public ; thèse : publiée mais privée (API)
    const ctx = await api(admin.accessToken);
    for (const [k, vis] of [['doc_en', 'PUBLIC'], ['doc_these', 'PRIVE']] as const) {
      expect((await ctx.put(`/api/documents/${ids[k]}/publier`)).status()).toBe(200);
      expect((await ctx.put(`/api/documents/${ids[k]}/visibilite`, { data: { visibilite: vis } })).status()).toBe(200);
    }
    await ctx.dispose();
    expect(issues.http).toEqual([]);
  });

  test('F3 — plein texte : « zygomorphique » trouvé page 5, surligné', async () => {
    const r = await json<any>((await anon()).get('/api/search', { params: { q: 'zygomorphique' } }));
    const hit = r.resultats.find((x: any) => x.documentId === ids['doc_fr']);
    expect(hit, JSON.stringify(r).slice(0, 300)).toBeTruthy();
    expect(hit.numeroPage).toBe(5);
    expect(hit.extrait).toContain('<b>zygomorphique</b>');
  });

  test('F4 — recherche par le sens : question en français, article anglais trouvé', async () => {
    test.setTimeout(120_000);
    const r = await json<any[]>((await anon()).get('/api/search/hybrid', { params: { q: 'estimation de l’incertitude pour détecter les tumeurs sur des IRM', limite: 5 } }));
    expect(r.map(x => x.documentId), JSON.stringify(r)).toContain(ids['doc_en']);
  });

  test('F5 — thèmes, autocomplétion, documents similaires', async () => {
    const c = await anon();
    const themes = await json<any[]>(c.get('/api/themes'));
    expect(themes.find(t => t.theme === 'segmentation')?.effectif).toBeGreaterThanOrEqual(2);
    const ac = await json<any[]>(c.get('/api/search/autocomplete', { params: { q: 'Deep' } }));
    expect(ac.map(x => x.titre)).toContain(TITRES.en);
    const sim = await json<any[]>(c.get(`/api/search/${ids['doc_fr']}/similar`));
    expect(sim.map(x => x.id)).toContain(ids['doc_en']);
  });

  test('F6 — ZÉRO FUITE : « résumé seul » et privé (bloquant)', async ({ page, issues }) => {
    test.setTimeout(120_000);
    const admin = await api((await loginAs('admin')).accessToken);
    expect((await admin.put(`/api/documents/${ids['doc_fr']}/visibilite`, { data: { visibilite: 'PUBLIC_RESUME_SEUL' } })).status()).toBe(200);
    await admin.dispose();

    const c = await anon();
    // Téléchargement refusé (anonyme et utilisateur inscrit)
    for (const k of ['doc_fr', 'doc_these']) expect((await c.get(`/api/documents/${ids[k]}/download`)).status(), `téléchargement ${k}`).toBe(403);
    const user = await api((await loginAs('utilisateur')).accessToken);
    for (const k of ['doc_fr', 'doc_these']) expect((await user.get(`/api/documents/${ids[k]}/download`)).status()).toBe(403);
    for (const p of ['/api/documents', `/api/documents/${ids['doc_fr']}`, `/api/documents/${ids['doc_fr']}/pages`]) {
      expect((await user.get(p)).status(), p).toBe(403);
      expect([401, 403], p).toContain((await c.get(p)).status());
    }
    await user.dispose();
    expect((await c.get(`/api/documents/${ids['doc_en']}/download`)).status(), 'article public téléchargeable').toBe(200);

    // Texte intégral du « résumé seul » : jamais cherché ni montré
    const z = await json<any>(c.get('/api/search', { params: { q: 'zygomorphique' } }));
    expect(z.total, JSON.stringify(z)).toBe(0);
    const seg = await json<any>(c.get('/api/search', { params: { q: 'segmentation' } }));
    const frHit = seg.resultats.find((x: any) => x.documentId === ids['doc_fr']);
    expect(frHit, 'le résumé reste cherchable').toBeTruthy();
    expect(frHit.numeroPage).toBeNull();
    expect(frHit.extrait, 'extrait tiré du résumé, pas des pages').not.toContain('Section');
    const hyb = await json<any[]>(c.get('/api/search/hybrid', { params: { q: 'symétrie zygomorphique des fleurs' } }));
    expect(hyb.map(x => x.documentId)).not.toContain(ids['doc_these']);
    const simEn = await json<any[]>(c.get(`/api/search/${ids['doc_en']}/similar`));
    expect(simEn.map(x => x.id)).not.toContain(ids['doc_fr']);
    expect(simEn.map(x => x.id)).not.toContain(ids['doc_these']);
    expect(await json<any[]>(c.get(`/api/search/${ids['doc_fr']}/similar`))).toEqual([]);

    // Document privé : absent partout
    const cap = await json<any>(c.get('/api/search', { params: { q: 'capteurs' } }));
    expect(cap.resultats.map((x: any) => x.documentId)).not.toContain(ids['doc_these']);
    expect((await json<any[]>(c.get('/api/search/autocomplete', { params: { q: 'Thèse de test' } }))).length).toBe(0);
    expect(JSON.stringify(await json<any[]>(c.get('/api/themes')))).not.toContain('réseaux de capteurs');
    const hybThese = await json<any[]>(c.get('/api/search/hybrid', { params: { q: 'optimisation énergétique des réseaux de capteurs sans fil' } }));
    expect(hybThese.map(x => x.documentId)).not.toContain(ids['doc_these']);

    // Fiche publique : résumé seul sans téléchargement, document privé introuvable
    const fr = await json<any>(c.get(`/api/public/documents/${ids['doc_fr']}`));
    expect(fr.telechargeable).toBe(false);
    expect(JSON.stringify(fr)).not.toContain('zygomorphique');
    expect((await json<any>(c.get(`/api/public/documents/${ids['doc_en']}`))).telechargeable).toBe(true);
    expect((await c.get(`/api/public/documents/${ids['doc_these']}`)).status(), 'document privé').toBe(404);
    await c.dispose();

    // Pages publiques
    await page.goto('/documents?q=zygomorphique');
    await expect(page.getByRole('heading', { name: /Aucun document pour « zygomorphique »/ })).toBeVisible();
    await page.goto('/documents?q=segmentation');
    await expect(page.getByRole('link', { name: TITRES.fr })).toBeVisible();
    await expect(page.getByRole('link', { name: TITRES.en })).toBeVisible();
    await expect(page.locator('.hit__excerpt mark').first()).toBeVisible();
    await page.getByRole('link', { name: TITRES.fr }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITRES.fr);
    await expect(page.getByText('Seul le résumé de ce document est public.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Télécharger le PDF' })).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('zygomorphique');
    await page.goto(`/documents/${ids['doc_en']}`);
    await expect(page.getByRole('link', { name: 'Télécharger le PDF' })).toBeVisible();
    const res = await page.goto(`/documents/${ids['doc_these']}`);
    expect(res?.status(), 'document privé : 404 en SSR').toBe(404);
    await expect(page.getByRole('heading', { name: 'Document introuvable' })).toBeVisible();
    await page.goto('/thematiques');
    await expect(page.getByRole('link', { name: /^segmentation/ })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('réseaux de capteurs');
    expect(issues.console.filter(m => !/404/.test(m)), 'erreurs console').toEqual([]);
  });

  test('F7 — évaluation de la recherche (30 requêtes jugées, nDCG@10, fuite)', async () => {
    const termes = ['segmentation', 'apprentissage profond', 'deep learning', 'IRM', 'MRI', 'imagerie médicale', 'medical imaging',
      'réseaux de neurones', 'convolutional', 'tumeurs', 'tumour', 'incertitude', 'uncertainty', 'segmentation IRM', 'deep segmentation'];
    const requetes = Array.from({ length: 30 }, (_, i) => ({
      requete: termes[i % termes.length] + (i >= termes.length ? ' images' : ''),
      pertinences: { [ids['doc_fr']]: 3, [ids['doc_en']]: 3, [ids['doc_these']]: 0 },
    }));
    const admin = await api((await loginAs('admin')).accessToken);
    const r = await json<any>(admin.post('/api/search/evaluation', { data: { requetes } }));
    await admin.dispose();
    expect(r.nombreRequetes).toBe(30);
    expect(r.fuitePriveDetectee).toBe(false);
    expect(r.ndcgAt10Moyen).toBeGreaterThan(0);
    expect(r.rapportMarkdown).toContain('nDCG');
  });

  test('F8 — gestion : métadonnées corrigées, nouveau traitement, suppression (administration)', async () => {
    test.setTimeout(180_000);
    const admin = await api((await loginAs('admin')).accessToken);
    const id = ids['doc_these'];
    const avant = await json<any>(admin.get(`/api/documents/${id}`));
    const corps = { titre: TITRES.these, auteurs: 'Amel Testeur ; Bilel Essai', annee: 2025, doi: '', langue: 'FR',
      resumeFr: avant.resumeFr ?? 'Résumé fictif.', resumeEn: avant.resumeEn ?? null, motsCles: 'capteurs; énergie; réseaux' };
    expect((await admin.put(`/api/documents/${id}`, { data: { ...corps, annee: 1800 } })).status(), 'année invalide').toBe(400);
    expect((await admin.put(`/api/documents/${id}`, { data: { ...corps, doi: 'pas-un-doi' } })).status(), 'DOI invalide').toBe(400);
    const modifie = await json<any>(admin.put(`/api/documents/${id}`, { data: corps }));
    expect(modifie.auteurs).toBe('Amel Testeur; Bilel Essai');
    expect(modifie.annee).toBe(2025);
    const chercheur = await api((await loginAs('chercheur1')).accessToken);
    expect((await chercheur.delete(`/api/documents/${id}`)).status(), 'suppression réservée à l’administration').toBe(403);
    await chercheur.dispose();

    // Nouveau traitement : le document repasse « à vérifier », métadonnées réextraites
    expect((await admin.post(`/api/documents/${id}/retraiter`)).status()).toBe(202);
    await expect.poll(async () => (await json<any>(admin.get(`/api/documents/${id}`))).statut, { timeout: 120_000 }).toBe('A_VERIFIER');
    const histo = await json<any[]>(admin.get(`/api/documents/${id}/historique`));
    expect(histo.map(h => h.etape)).toEqual(expect.arrayContaining(['METADONNEES_MODIFIEES', 'RETRAITEMENT']));
    const pagee = await json<any>(admin.get('/api/documents', { params: { page: 0, taille: 2 } }));
    expect(pagee.elements.length).toBeLessThanOrEqual(2);
    expect(pagee.total).toBeGreaterThanOrEqual(3);

    // Suppression définitive
    expect((await admin.delete(`/api/documents/${id}`)).status()).toBe(204);
    expect((await admin.get(`/api/documents/${id}`)).status()).toBe(404);
    expect((await admin.get(`/api/documents/${id}/download`)).status()).toBe(404);
    await admin.dispose();
  });
});
