import { join } from 'node:path';
import { ACCOUNTS, OUT, api, expect, ids, json, loadState, loginAs, saveState, settle, test, useSession } from '../support/helpers';

/**
 * Parcours A — Administrateur : remplir le site via l'administration.
 * Interface : connexion, tableau de bord, création d'axe, import CSV, vérification des listes.
 * API (mêmes endpoints que les écrans) : fiches membres, projet, événement, actualité, paramètres.
 */
test.describe('Parcours A — administrateur', () => {
  const RUN: string = loadState().run ?? Date.now().toString().slice(-6);
  const AXE = `Vision et santé numérique ${RUN}`;
  let token: string;

  test.beforeAll(async () => {
    token = (await loginAs('admin')).accessToken;
    saveState({ run: RUN, axeNom: AXE });
  });

  test('A1 — connexion admin et tableau de bord sans erreur', async ({ page, issues }) => {
    await page.goto('/auth');
    await page.locator('#login-email').fill(ACCOUNTS.admin.email);
    await page.locator('#login-password').fill(ACCOUNTS.admin.password);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(/\/admin/, { timeout: 20_000 });
    await settle(page);
    await expect(page.locator('h1')).toHaveText(/Tableau de bord/);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/NaN|undefined|\[object Object\]/);
    // Les compteurs du tableau de bord doivent correspondre aux données réelles (pas de chiffre inventé).
    const ctx = await api(token);
    const chercheurs = await json<any[]>(ctx.get('/api/admin/chercheurs'));
    await ctx.dispose();
    expect(text, 'nombre de chercheurs affiché').toContain(String(chercheurs.length));
    expect(issues.http, 'appels API en erreur').toEqual([]);
    expect(issues.console).toEqual([]);
  });

  test('A2 — créer un axe de recherche (interface)', async ({ page, issues }) => {
    await useSession(page, await loginAs('admin'));
    await page.goto('/admin/axes');
    await settle(page);
    await page.getByRole('button', { name: /Ajouter un axe/ }).first().click();
    await page.locator('#axis-nom').fill(AXE);
    await page.locator('#axis-desc').fill('Axe de test : imagerie médicale, apprentissage profond et santé numérique.');
    await page.getByRole('button', { name: /Créer l’axe/ }).click();
    await expect(page.getByText(AXE).first()).toBeVisible({ timeout: 15_000 });
    const ctx = await api(token);
    const domaines = await json<any[]>(ctx.get('/api/domaines'));
    await ctx.dispose();
    const axe = domaines.find(d => d.nom === AXE);
    expect(axe, 'axe enregistré côté back').toBeTruthy();
    ids['axe'] = axe.id;
    saveState({ axeId: axe.id });
    expect(issues.http).toEqual([]);
  });

  test('A3 — créer deux chercheurs, CIN masqué', async ({ page }) => {
    const ctx = await api(token);
    const etabs = await json<any[]>(ctx.get('/api/admin/etablissements'));
    ids['etab'] = etabs[0].id;
    const base = (i: 1 | 2) => ({
      nom: i === 1 ? 'Testeur' : 'Essai', prenom: i === 1 ? 'Amel' : 'Bilel',
      email: ACCOUNTS[`chercheur${i}`].email, motDePasse: ACCOUNTS[`chercheur${i}`].password,
      telephone: `+216 70 000 00${i}`, institution: 'ISI El Manar', domaineIds: [ids['axe']],
      grade: i === 1 ? 'Maître de conférences' : 'Maître assistant', specialite: 'Imagerie médicale',
      etablissementId: ids['etab'], cin: i === 1 ? '09990000' : '09995678',
      orcid: `0000-0002-0000-000${i}`, googleScholarUrl: `https://scholar.google.com/citations?user=TEST${i}`,
      photoUrl: 'http://localhost:4200/favicon.ico', biographie: 'Chercheur fictif créé par les tests e2e.',
      dateEntree: '2020-09-01',
    });
    for (const i of [1, 2] as const) {
      const c = await json<any>(ctx.post('/api/admin/chercheurs', { data: base(i) }));
      ids[`chercheur${i}`] = c.id;
      expect(JSON.stringify(c), 'CIN en clair dans la réponse').not.toContain(base(i).cin);
    }
    // Correction du CIN : le journal doit afficher l'ancienne et la nouvelle valeur masquées.
    await json(ctx.put(`/api/admin/chercheurs/${ids['chercheur1']}`, { data: { cin: '09991234' } }));
    const detail = await json<any>(ctx.get(`/api/admin/chercheurs/${ids['chercheur1']}`));
    expect(JSON.stringify(detail)).not.toContain('09991234');
    // Le CIN complet ne s'obtient que par l'endpoint dédié, réservé à l'administration.
    const cin = await json<any>(ctx.get(`/api/admin/chercheurs/${ids['chercheur1']}/cin`));
    expect(JSON.stringify(cin)).toContain('09991234');
    const c1 = await loginAs('chercheur1');
    const asChercheur = await api(c1.accessToken);
    expect((await asChercheur.get(`/api/admin/chercheurs/${ids['chercheur1']}/cin`)).status()).toBe(403);
    await asChercheur.dispose();
    await ctx.dispose();
    saveState({ chercheur1Id: ids['chercheur1'], chercheur2Id: ids['chercheur2'], etabId: ids['etab'] });

    await useSession(page, await loginAs('admin'));
    await page.goto('/admin/chercheurs');
    await settle(page);
    await expect(page.getByText('Amel Testeur').first()).toBeVisible();
    await expect(page.getByText('09991234')).toHaveCount(0);
    // Le CIN apparaît masqué (« •••• 1234 ») dans le détail de la modification au journal d'audit.
    await page.goto('/admin/journal');
    await settle(page);
    const row = page.locator('tr').filter({ hasText: 'Amel Testeur' }).filter({ hasText: 'Modification' }).first();
    const seeDiff = row.locator('button.see-diff');
    if (await seeDiff.count()) await seeDiff.click();
    else { await row.locator('button').first().click(); await page.locator('button.see-diff').first().click(); }
    await expect(page.getByText(/•+\s*1234/).first(), 'CIN masqué « •••• 1234 »').toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('09991234')).toHaveCount(0);

    // Photo envoyée par l'administration (BUG-15), après la vérification du journal (dernière modification)
    const ctx2 = await api(token);
    const asChercheur2 = await api((await loginAs('chercheur1')).accessToken);
    const fs = await import('node:fs');
    const png = fs.readFileSync(join(OUT, 'photo.png'));
    const envoi = await json<any>(ctx2.post(`/api/admin/chercheurs/${ids['chercheur1']}/photo`, { multipart: {
      photo: { name: 'portrait.png', mimeType: 'image/png', buffer: png },
    } }));
    expect(envoi.photoUrl).toMatch(/\/api\/fichiers\/[0-9a-f]{32}\.png$/);
    const image = await (await api()).get(envoi.photoUrl);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toContain('image/png');
    expect((await json<any>(ctx2.get(`/api/admin/chercheurs/${ids['chercheur1']}`))).photoUrl).toBe(envoi.photoUrl);
    expect((await ctx2.post(`/api/admin/chercheurs/${ids['chercheur1']}/photo`, { multipart: {
      photo: { name: 'faux.png', mimeType: 'image/png', buffer: Buffer.from('ceci n’est pas une image') },
    } })).status(), 'contenu qui n’est pas une image').toBe(400);
    expect((await asChercheur2.post(`/api/admin/chercheurs/${ids['chercheur2']}/photo`, { multipart: {
      photo: { name: 'portrait.png', mimeType: 'image/png', buffer: png },
    } })).status(), 'réservé à l’administration').toBe(403);
    await asChercheur2.dispose();
    await ctx2.dispose();
  });

  test('A4 — créer un doctorant et un mastérien', async () => {
    const ctx = await api(token);
    const d = await json<any>(ctx.post('/api/admin/doctorants', { data: {
      nom: 'Doctorante', prenom: 'Chiraz', cin: '09990001', etablissementId: ids['etab'],
      sujetThese: 'Optimisation énergétique des réseaux de capteurs', directeurIds: [ids['chercheur1']],
      dateInscription: '2025-10-01', anneePremiereInscription: 2025, axeId: ids['axe'],
    } }));
    const m = await json<any>(ctx.post('/api/admin/masteriens', { data: {
      nom: 'Masterien', prenom: 'Omar', cin: '09990002', etablissementId: ids['etab'],
      sujetMemoire: 'Détection de fraudes par graphes', encadrantIds: [ids['chercheur1']],
      promotion: '2025-2026', anneePremiereInscription: 2025, axeId: ids['axe'],
    } }));
    // D1 (BUG-08) : CIN masqué dans les réponses et les listes ; le CIN en clair passe par l'endpoint dédié, journalisé.
    expect(JSON.stringify(d), 'CIN du doctorant en clair dans la réponse admin').not.toContain('09990001');
    expect(d.cinMasque).toBe('•••• 0001');
    expect(JSON.stringify(m)).not.toContain('09990002');
    for (const t of ['doctorants', 'masteriens']) {
      expect(await (await ctx.get(`/api/admin/${t}`)).text(), `liste ${t}`).not.toMatch(/"\d{8}"/);
    }
    // Modification sans CIN : l'ancien CIN est conservé (pas d'écrasement par la valeur masquée)
    await json(ctx.put(`/api/admin/doctorants/${d.id}`, { data: { nom: 'Doctorante', prenom: 'Chiraz', cin: null } }));
    expect((await json<any>(ctx.get(`/api/admin/doctorants/${d.id}/cin`))).cin).toBe('09990001');
    expect((await json<any>(ctx.get(`/api/admin/masteriens/${m.id}/cin`))).cin).toBe('09990002');
    const journal = await json<any>(ctx.get('/api/admin/audit', { params: { q: 'Chiraz' } }));
    expect(JSON.stringify(journal), 'consultation du CIN journalisée').toContain('Consultation du CIN en clair');
    const cher = await api((await loginAs('chercheur1')).accessToken);
    expect((await cher.get(`/api/admin/doctorants/${d.id}/cin`)).status(), 'chercheur : pas de CIN').toBe(403);
    await cher.dispose();
    ids['doctorant'] = d.id; ids['masterien'] = m.id;
    saveState({ doctorantId: d.id, masterienId: m.id });
    await ctx.dispose();
  });

  test('A5 — créer un cadre équivalent assistant', async () => {
    const ctx = await api(token);
    const c = await json<any>(ctx.post('/api/admin/cadres', { data: {
      nom: 'Cadre', prenom: 'Hela', cin: '09990003', etablissementId: ids['etab'], grade: 'Ingénieur principal', dateEntree: '2022-01-01',
    } }));
    expect(JSON.stringify(c), 'CIN du cadre en clair').not.toContain('09990003');
    expect(await (await ctx.get('/api/admin/cadres')).text()).not.toMatch(/"\d{8}"/);
    expect((await json<any>(ctx.get(`/api/admin/cadres/${c.id}/cin`))).cin).toBe('09990003');
    ids['cadre'] = c.id;
    saveState({ cadreId: c.id });
    await ctx.dispose();
  });

  test('A5b — fiches validées (quatre yeux) : seules les fiches validées sont publiques', async ({ page }) => {
    const admin = await api(token);
    const dir = await api((await loginAs('directeur')).accessToken);
    const anon = await api();
    // Avant validation : la fiche n'est pas publique (404, absente des listes)
    expect((await anon.get(`/api/public/chercheurs/${ids['chercheur1']}`)).status(), 'fiche brouillon publique').toBe(404);
    expect((await json<any[]>(anon.get('/api/public/chercheurs'))).some(c => c.id === ids['chercheur1'])).toBe(false);
    expect((await json<any[]>(anon.get('/api/public/doctorants'))).some(d => d.id === ids['doctorant'])).toBe(false);
    const fiches: [string, number][] = [['chercheurs', ids['chercheur1']], ['chercheurs', ids['chercheur2']],
      ['doctorants', ids['doctorant']], ['masteriens', ids['masterien']], ['cadres', ids['cadre']]];
    for (const [cat, id] of fiches) {
      await json(admin.post(`/api/forms/${cat}/${id}/soumettre`));
      // L'auteur de la saisie ne valide pas lui-même : le directeur valide.
      expect((await admin.post(`/api/forms/${cat}/${id}/valider`)).status(), `${cat} ${id} : validée par son auteur`).toBe(403);
      await json(dir.post(`/api/forms/${cat}/${id}/valider`));
    }
    expect((await anon.get(`/api/public/chercheurs/${ids['chercheur1']}`)).status()).toBe(200);
    expect((await json<any[]>(anon.get('/api/public/doctorants'))).some(d => d.id === ids['doctorant'])).toBe(true);
    for (const c of [admin, dir, anon]) await c.dispose();
    // Page publique d'une fiche validée : plus de 404
    const r = await page.goto(`/chercheurs/testeur-amel-${ids['chercheur1']}`);
    expect(r?.status()).toBe(200);
  });

  test('A6 — import CSV de doctorants (interface) : ligne erronée rejetée', async ({ page, issues }) => {
    await useSession(page, await loginAs('admin'));
    await page.goto('/admin/import');
    await settle(page);
    // Étape 1 : type de données puis fichier.
    await page.locator('label').filter({ hasText: 'Thèses en cours' }).click();
    await page.locator('input[type=file]').first().setInputFiles(join(OUT, 'doctorants.csv'));
    await page.getByRole('button', { name: /Continuer/ }).click();
    // Étape 2 : colonnes (associées automatiquement depuis le modèle).
    await expect(page.getByRole('heading', { name: 'Associer les colonnes' })).toBeVisible();
    await page.getByRole('button', { name: /Vérifier les données/ }).click();
    // Étape 3 : vérification par le serveur.
    await expect(page.getByRole('heading', { name: 'Vérification des données' })).toBeVisible();
    await expect(page.getByText(/Vérifié par le serveur/)).toBeVisible({ timeout: 30_000 });
    const problems = await page.locator('#import-problemes').innerText();
    expect(problems, 'message clair sur le CIN de 7 chiffres').toMatch(/8 chiffres/);
    await page.getByRole('button', { name: /Importer seulement les 2 lignes valides/ }).click();
    // Étape 4 : compte rendu.
    await expect(page.getByRole('heading', { name: 'Import terminé' })).toBeVisible({ timeout: 60_000 });
    const report = await page.locator('main').innerText();
    expect(report).toMatch(/\b2\b[^\n]*(créé|import)/i);
    // Le compte rendu mentionne la ligne écartée à la vérification (CIN de 7 chiffres) et son motif.
    expect(report, 'compte rendu : ligne écartée mentionnée (BUG-09)').toMatch(/\b1\b[^\n]*(rejet|écart|ignor)/i);
    const ctx = await api(token);
    const docs = await json<any[]>(ctx.get('/api/admin/doctorants'));
    await ctx.dispose();
    expect(docs.some(d => d.nom === 'Importe')).toBe(true);
    expect(docs.some(d => d.nom === 'Erronee')).toBe(false);
    expect(issues.console).toEqual([]);
  });

  test('A7 — créer un projet mis en avant (type, financeur, coordinateur, budget, partenaires, équipe)', async () => {
    const ctx = await api(token);
    const corps = {
      title: `Projet e2e IRM ${RUN}`, acronyme: 'IRMSEG', description: 'Projet fictif de segmentation IRM.', startDate: '2026-01-01', endDate: '2028-12-31',
      featured: true, type: 'NATIONAL', funder: 'Ministère fictif de la recherche', programme: 'PRF', referenceConvention: 'PRF-E2E-001',
      budget: 120000, researchAxis: AXE, coordinateurId: ids['chercheur1'],
      partenaires: [{ etablissement: 'Partenaire fictif A', pays: 'Tunisie', role: 'COORDINATEUR' }, { etablissement: 'Partenaire fictif B', pays: 'France' }],
      membres: [{ type: 'CHERCHEUR', refId: ids['chercheur2'], role: 'Responsable du lot 2' }, { type: 'DOCTORANT', refId: ids['doctorant'] }],
    };
    // Contrôles du modèle : partenaire sans établissement, budget négatif, fin avant début
    expect((await ctx.post('/api/moderateur/projects', { data: { ...corps, partenaires: [{ pays: 'Italie' }] } })).status()).toBe(400);
    expect((await ctx.post('/api/moderateur/projects', { data: { ...corps, budget: -1 } })).status()).toBe(400);
    expect((await ctx.post('/api/moderateur/projects', { data: { ...corps, endDate: '2025-01-01' } })).status()).toBe(400);

    const p = await json<any>(ctx.post('/api/moderateur/projects', { data: corps }));
    expect(p.coordinator, 'nom du coordinateur repris de sa fiche').toBe('Amel Testeur');
    expect(p.partenaires.map((x: any) => `${x.etablissement}/${x.pays}/${x.role}`)).toEqual(['Partenaire fictif A/Tunisie/COORDINATEUR', 'Partenaire fictif B/France/PARTENAIRE']);
    expect(p.membres.map((m: any) => `${m.type}:${m.prenom} ${m.nom}`)).toEqual(['CHERCHEUR:Bilel Essai', 'DOCTORANT:Chiraz Doctorante']);
    expect(Number(p.budget)).toBe(120000);
    ids['projet'] = p.id;
    saveState({ projetId: p.id, projetTitre: p.title });
    const featured = await json<any[]>((await api()).get('/api/moderateur/projects/featured'));
    expect(featured.some(x => x.id === p.id), 'projet visible publiquement en avant').toBe(true);

    // Propriété (D2) : un membre de l'équipe modifie le projet mais ne le supprime pas
    const membre = await api((await loginAs('chercheur2')).accessToken);
    await json(membre.put(`/api/moderateur/projects/${p.id}`, { data: { ...corps, description: 'Projet fictif de segmentation IRM (mis à jour par l’équipe).' } }));
    expect((await membre.delete(`/api/moderateur/projects/${p.id}`)).status(), 'suppression réservée au coordinateur').toBe(403);
    await membre.dispose();

    // Validation : modifié par un chercheur, le projet attend l'administration et quitte le site public
    const publics = await json<any[]>((await api()).get('/api/moderateur/projects'));
    expect(publics.some(x => x.id === p.id), 'projet modifié par un chercheur : retiré du site jusqu’à validation').toBe(false);
    const valide = await json<any>(ctx.post(`/api/moderateur/projects/${p.id}/valider`));
    expect(valide.statutValidation).toBe('VALIDE');
    expect(valide.featured, 'mise en avant conservée').toBe(true);
    await ctx.dispose();
  });

  test('A8 — créer un événement avec programme et 2 photos de galerie', async () => {
    const ctx = await api(token);
    const start = new Date(); start.setDate(start.getDate() + 20); start.setHours(9, 0, 0, 0);
    const end = new Date(start); end.setHours(17);
    const iso = (d: Date) => d.toISOString().slice(0, 19);
    const e = await json<any>(ctx.post('/api/moderateur/events', { data: {
      title: `Journée scientifique e2e ${RUN}`, type: 'JOURNEE_SCIENTIFIQUE', startDate: iso(start), endDate: iso(end),
      location: 'ISI, amphi A', description: 'Organisée par le laboratoire LIMTIC.', speakers: 'Amel Testeur, Bilel Essai',
    } }));
    ids['event'] = e.id;
    const fs = await import('node:fs');
    await json(ctx.post(`/api/moderateur/events/${e.id}/program`, { multipart: {
      file: { name: 'programme.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(join(OUT, 'these.pdf')) },
    } }));
    await json(ctx.post('/api/moderateur/gallery/upload', { multipart: {
      fichiers: { name: 'photo.png', mimeType: 'image/png', buffer: fs.readFileSync(join(OUT, 'photo.png')) },
      legendes: 'Ouverture de la journée', evenementId: String(e.id),
    } }));
    await json(ctx.post('/api/moderateur/gallery/upload', { multipart: {
      fichiers: { name: 'photo2.png', mimeType: 'image/png', buffer: fs.readFileSync(join(OUT, 'photo2.png')) },
      legendes: 'Session posters', evenementId: String(e.id),
    } }));
    // Galerie de l'événement (BUG-22) : lecture publique, événement inconnu refusé
    const photos = await json<any[]>((await api()).get('/api/moderateur/gallery', { params: { evenement: e.id } }));
    expect(photos.map(x => x.caption)).toEqual(['Ouverture de la journée', 'Session posters']);
    expect(photos.every(x => x.evenementId === e.id)).toBe(true);
    expect((await ctx.post('/api/moderateur/gallery/upload', { multipart: {
      fichiers: { name: 'photo.png', mimeType: 'image/png', buffer: fs.readFileSync(join(OUT, 'photo.png')) }, evenementId: '999999',
    } })).status(), 'événement inconnu').toBe(400);
    saveState({ eventId: e.id, eventTitre: e.title });
    await ctx.dispose();
  });

  test('A9 — créer une actualité publiée', async () => {
    const ctx = await api(token);
    const n = await json<any>(ctx.post('/api/moderateur/news', { data: {
      title: `Le LIMTIC lance son projet IRM ${RUN}`, type: 'ACTUALITY', published: true,
      content: '<h2>Contexte</h2><p>Le laboratoire lance un projet fictif.</p><h2>Objectifs</h2><p>Segmentation des images médicales.</p><h2>Partenaires</h2><p>Partenaires fictifs.</p>',
    } }));
    ids['news'] = n.id;
    saveState({ newsId: n.id, newsTitre: n.title });
    await ctx.dispose();
  });

  test('A10 — paramètres généraux et présentation du laboratoire', async ({ page }) => {
    const ctx = await api(token);
    const cur = await json<any>(ctx.get('/api/parametres'));
    await json(ctx.put('/api/admin/parametres/identite', { data: { ...cur.identite, presentation: 'Laboratoire de test (e2e).', code: 'LR99ES01' } }));
    await json(ctx.put('/api/admin/parametres/contact', { data: {
      email: 'contact@limtic.test', telephone: '+216 71 000 000', adresse: '2 rue Abou Raihane Bayrouni', codePostal: '2080',
      ville: 'Ariana', pays: 'Tunisie', horaires: 'Lun–ven 8 h 30–16 h', conservationMessagesMois: 12,
      reseaux: { linkedin: 'https://www.linkedin.com/company/limtic-test' }, reseauxMasques: [],
    } }));
    const pres = await json<any>(ctx.get('/api/admin/laboratoire/presentation'));
    pres.introduction = 'Le LIMTIC (données de test) fédère des chercheurs en informatique.';
    pres.sections.mission = { titre: 'Notre mission', texte: 'Produire une recherche de qualité.', points: [], photos: [] };
    await json(ctx.put('/api/admin/laboratoire/presentation', { multipart: {
      donnees: { name: 'donnees.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pres)) },
    } }));
    const after = await json<any>((await api()).get('/api/parametres'));
    expect(after.contact.email).toBe('contact@limtic.test');
    await ctx.dispose();
    await page.goto('/laboratoire');
    await settle(page);
    await expect(page.getByText('Produire une recherche de qualité.').first()).toBeVisible();
  });

  test('A11 — chaque action apparaît dans le journal d’audit', async ({ page }) => {
    const ctx = await api(token);
    const res = await json<any>(ctx.get('/api/admin/audit?taille=200'));
    await ctx.dispose();
    const entries: any[] = res.items;
    const types = new Set(entries.filter(e => e.action !== 'CONNEXION').map(e => `${e.entite}`));
    const expected = ['DOMAINE|AXE', 'CHERCHEUR', 'DOCTORANT', 'MASTERIEN', 'CADRE', 'PROJET|PROJECT', 'EVENEMENT|EVENT', 'ACTUALITE|NEWS', 'PARAMETRES|PARAMETRE'];
    const missing = expected.filter(p => ![...types].some(t => new RegExp(p, 'i').test(t)));
    expect(missing, `types absents du journal (présents : ${[...types].join(', ')})`).toEqual([]);
    await useSession(page, await loginAs('admin'));
    await page.goto('/admin/journal');
    await settle(page);
    await page.getByPlaceholder('Nom, e-mail ou élément').fill('Amel Testeur');
    await expect(page.locator('tr').filter({ hasText: 'Amel Testeur' }).filter({ hasText: 'Création' }).first()).toBeVisible();
  });
});
