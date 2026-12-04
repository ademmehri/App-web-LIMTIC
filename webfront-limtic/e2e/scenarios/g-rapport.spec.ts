import { APIRequestContext } from '@playwright/test';
import mammoth from 'mammoth';
import { api, expect, ids, json, loadState, loginAs, settle, test, useSession } from '../support/helpers';

/** Parcours G — Rapport d'activité : campagne, rubriques F1 à F18, contrôles, Word, liens signés, clôture. */
const Y = 2026;
const R = `/api/report/${Y}`;

async function directeur() { return api((await loginAs('directeur')).accessToken); }
async function records(ctx: APIRequestContext, code: string) {
  return json<any[]>(ctx.get(`${R}/sections/${code}/records`));
}
async function lienEtTexte(ctx: APIRequestContext, fichierId: number) {
  const lien = await json<any>(ctx.get(`/api/report/files/${fichierId}/download`));
  const anon = await api();
  const res = await anon.get(lien.url);
  expect(res.status(), 'téléchargement par lien signé, sans session').toBe(200);
  const texte = (await mammoth.extractRawText({ buffer: Buffer.from(await res.body()) })).value;
  return { lien, texte, anon };
}
async function generer(ctx: APIRequestContext, body: object) {
  const { tacheId } = await json<any>(ctx.post(`${R}/generate`, { data: body }), [202]);
  let tache: any;
  await expect.poll(async () => (tache = await json<any>(ctx.get(`/api/report/tasks/${tacheId}`))).etat, { timeout: 60_000 }).toBe('TERMINEE');
  expect(tache.fichiers[0].etat).toBe('PRET');
  return tache;
}

test.describe('Parcours G — rapport d’activité', () => {
  test('G1 — le directeur ouvre la campagne (dates, responsables, Néant F10/F11)', async () => {
    const d = await directeur();
    const c = await json<any>(d.post('/api/report/campaigns', { data: { annee: Y } }), [201]);
    expect(c.statut).toBe('PREPARATION');
    const rubriques = Array.from({ length: 18 }, (_, i) => ({
      code: `F${i + 1}`, responsable: { nom: 'Karim Ben Salah', slug: null }, neant: i + 1 === 10 || i + 1 === 11,
    }));
    await json(d.put(`/api/report/campaigns/${Y}/settings`, { data: {
      ouverture: `${Y}-12-01`, finSaisie: `${Y}-12-20`, finRevue: `${Y}-12-27`, cloturePrevue: `${Y}-12-31`, arreteBudget: `${Y}-10-31`,
      rubriques, relances: { actives: false, joursAvant: [7, 2] },
    } }));
    // D5 (BUG-28) : sans F1, l'ouverture n'est pas prête ; un forçage exige un motif.
    let prep = (await json<any[]>(d.get(`/api/report/campaigns/${Y}/transition-checks`))).find(p => p.from === 'PREPARATION');
    expect(prep.conditions.find((x: any) => x.key === 'f1')?.ok).toBe(false);
    expect((await d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'SAISIE', force: true } })).status(), 'forçage sans motif').toBe(400);
    expect((await d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'SAISIE' } })).status(), 'ouverture non prête').toBe(409);
    // L'administrateur n'écrit rien pendant la préparation ; le directeur soumet et valide F1.
    const f1 = (await records(d, 'F1'))[0];
    const admin = await api((await loginAs('admin')).accessToken);
    expect((await admin.patch(`${R}/records/${f1.id}/status`, { data: { etat: 'SOUMIS' } })).status(), 'admin : F1 en préparation').toBe(409);
    await admin.dispose();
    for (const etat of ['SOUMIS', 'VALIDE']) await json(d.patch(`${R}/records/${f1.id}/status`, { data: { etat } }));
    prep = (await json<any[]>(d.get(`/api/report/campaigns/${Y}/transition-checks`))).find(p => p.from === 'PREPARATION');
    expect(prep.pret, `ouverture possible sans forcer : ${JSON.stringify(prep.conditions)}`).toBe(true);
    await json(d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'SAISIE' } }));
    expect((await json<any>(d.get(`/api/report/campaigns/${Y}`))).statut).toBe('SAISIE');
    const prog = await json<any>(d.get(`${R}/sections`));
    expect(prog.sections.filter((s: any) => s.neant).map((s: any) => s.code)).toEqual(['F10', 'F11']);
    await d.dispose();
  });

  test('G2 — rubriques préremplies depuis le site (F3, F4, F5, F6, F7, F13, F15, F17)', async () => {
    const d = await directeur();
    const st = loadState();
    const attendu: Record<string, string> = {
      F3: 'Amel Testeur', F4: 'Rami Importe', F5: '', F6: 'Omar', F7: `Segmentation IRM par apprentissage profond ${st.run}`,
      F13: '', F15: st.eventTitre, F17: st.projetTitre,
    };
    for (const [code, texte] of Object.entries(attendu)) {
      const rows = await records(d, code);
      expect(rows.length, `${code} prérempli`).toBeGreaterThan(0);
      if (texte) expect(JSON.stringify(rows), `${code} contient « ${texte} »`).toContain(texte);
    }
    const f7 = (await records(d, 'F7'))[0];
    expect.soft(f7.cellules.revue, 'F7 : revue reprise de la publication (BUG-10)').toBeTruthy();
    // CIN des doctorants : masqué dans les lignes du rapport
    expect(JSON.stringify(await records(d, 'F4'))).not.toContain('09900001');
    await d.dispose();
  });

  test('G3 — F2 limité à 500 caractères, F18 budget avec reliquat', async () => {
    const d = await directeur();
    const trop = await d.put('/api/forms/F2', { data: { annee: Y, historique: 'x'.repeat(501), thematiques: 't', bilan: 'b' } });
    expect(trop.status()).toBe(400);
    expect(await trop.text()).toContain('500 caractères');
    const f2 = await json<any>(d.put('/api/forms/F2', { data: {
      annee: Y, historique: 'Créé en 2010, le laboratoire fédère des équipes en informatique.',
      thematiques: 'Vision, intelligence artificielle, optimisation.', bilan: 'Année riche : publications et une thèse soutenue.', soumettre: true,
    } }));
    expect(f2.etat).toBe('SOUMIS');
    const f18 = await json<any>(d.put('/api/forms/F18', { data: { annee: Y, soumettre: true, lignes: [
      { rubrique: 'Équipement', alloue: 10000, engage: 7500.5 }, { rubrique: 'Missions', alloue: 5000, engage: 5000 }] } }));
    expect(Number(f18.totalReliquat)).toBeCloseTo(2499.5);
    expect(Number(f18.lignes[0].reliquat)).toBeCloseTo(2499.5);
    await d.dispose();
  });

  test('G4 — écrans du rapport (administration) sans erreur', async ({ page, issues }) => {
    await useSession(page, await loginAs('directeur'));
    await page.goto('/admin/rapport');
    await settle(page);
    await expect(page.locator('main, [role=main]').first()).toContainText(String(Y));
    // GET /api/report/{y}/events : appelé par le front, absent du back (BUG-G4)
    expect.soft(issues.http, 'aucune erreur HTTP sur /admin/rapport').toEqual([]);
  });

  test('G5 — validation, contrôles, Néant, récapitulatif', async () => {
    test.setTimeout(180_000);
    const d = await directeur();
    const tout = await json<any>(d.get(`${R}/records`, { params: { size: 500 } }));
    for (const r of tout.items.filter((x: any) => x.etat === 'BROUILLON')) await json(d.patch(`${R}/records/${r.id}/status`, { data: { etat: 'SOUMIS' } }));
    const soumis = (await json<any>(d.get(`${R}/records`, { params: { size: 500 } }))).items.filter((x: any) => x.etat === 'SOUMIS').map((x: any) => x.id);
    const lot = await json<any>(d.post(`${R}/records/bulk-status`, { data: { ids: soumis, etat: 'VALIDE' } }));
    expect(lot.erreurs).toEqual([]);

    let ctl = await json<any>(d.post(`${R}/checks/run`));
    const vides = ctl.resultats.filter((r: any) => r.code === 'RUBRIQUE_VIDE' && r.etat !== 'REUSSI').map((r: any) => r.section);
    expect(vides.length, 'rubriques vides signalées').toBeGreaterThan(0);
    for (const code of vides) await json(d.patch(`${R}/sections/${code}`, { data: { neant: true, motif: 'Rien à déclarer cette année' } }));
    // Un contrôle bloquant ne s'ignore pas
    const bloquant = ctl.resultats.find((r: any) => r.niveau === 'BLOQUANT');
    expect((await d.patch(`${R}/checks/${encodeURIComponent(bloquant.id)}/ignore`, { data: { motif: 'Essai d’ignorer un bloquant' } })).status()).toBe(403);

    ctl = await json<any>(d.post(`${R}/checks/run`));
    const restants = ctl.resultats.filter((r: any) => r.niveau === 'BLOQUANT' && r.etat !== 'REUSSI');
    // F7 : revue et indexation introuvables (le modèle de publication ne les a pas) → bloquant permanent (BUG-10)
    expect.soft(restants.map((r: any) => r.id), 'aucun contrôle bloquant après saisie complète').toEqual([]);
    // Bilan sans chiffre : pas d'avertissement inventé par le modèle
    expect(ctl.resultats.find((r: any) => r.code === 'BILAN_CHIFFRES')?.etat ?? 'REUSSI').not.toBe('ECHEC');

    const rec = await json<any>(d.get(`${R}/summary`));
    expect(rec.valeurs.theses).toBeGreaterThanOrEqual(1);
    expect(rec.valeurs.projets).toBeGreaterThanOrEqual(1);
    expect(rec.valeurs.seminaires).toBeGreaterThanOrEqual(1);
    expect(rec.lignes.length).toBeGreaterThan(5);
    await d.dispose();
  });

  test('G6 — aperçu (CIN masqués), génération Word vérifiée, liens signés, version avec CIN', async () => {
    test.setTimeout(180_000);
    const d = await directeur();
    const admin = await api((await loginAs('admin')).accessToken);
    const chercheur = await api((await loginAs('chercheur1')).accessToken);

    const apercu = JSON.stringify(await json<any>(d.get(`${R}/preview`)));
    expect(apercu).not.toContain('09900001');
    expect(apercu).toContain('•••• 0001');
    expect((await admin.get(`${R}/preview`, { params: { cin: true } })).status(), 'CIN en clair : directeur seulement').toBe(403);
    const pdf = await d.get(`${R}/preview.pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('application/pdf');

    const t1 = await generer(d, { formats: ['DOCX'], final: false, withCin: false });
    const f1 = t1.fichiers[0].fichierId;
    const { lien, texte, anon } = await lienEtTexte(d, f1);
    for (const k of ['LIMTIC', 'Ines Zouari', 'Amel Testeur', loadState().eventTitre, loadState().projetTitre, 'Équipement', 'Créé en 2010', 'Néant', '•••• 0001']) {
      expect(texte, `Word : « ${k} »`).toContain(k);
    }
    expect(texte).not.toContain('09900001');
    expect((await anon.get(lien.url.slice(0, -1) + (lien.url.endsWith('A') ? 'B' : 'A'))).status(), 'lien altéré').toBe(403);
    expect((await anon.get(lien.url.replace(/exp=\d+/, 'exp=1'))).status(), 'lien expiré').toBe(403);
    expect((await chercheur.get(`/api/report/files/${f1}/download`)).status(), 'chercheur : pas de lien').toBe(403);

    expect((await admin.post(`${R}/generate`, { data: { formats: ['DOCX'], final: false, withCin: true } })).status(), 'version avec CIN : directeur seulement').toBe(403);
    const t2 = await generer(d, { formats: ['DOCX'], final: false, withCin: true });
    const f2 = t2.fichiers[0].fichierId;
    expect((await admin.get(`/api/report/files/${f2}/download`)).status(), 'admin : version avec CIN').toBe(403);
    expect((await chercheur.get(`/api/report/files/${f2}/download`)).status(), 'chercheur : version avec CIN').toBe(403);
    const avecCin = await lienEtTexte(d, f2);
    expect(avecCin.texte).toContain('09900001');
    const hist = await json<any[]>(d.get(`/api/report/files/${f1}/downloads`));
    expect(hist.length).toBeGreaterThanOrEqual(1);
    for (const c of [d, admin, chercheur, anon, avecCin.anon]) await c.dispose();
  });

  test('G7 — revue puis clôture : campagne verrouillée', async () => {
    const d = await directeur();
    await json(d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'REVUE' } }));
    const essai = await d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'CLOTUREE' } });
    expect.soft(essai.status(), `clôture sans contournement (BUG-10/F7) : ${await essai.text()}`).toBe(200);
    if (essai.status() !== 200) {
      const force = await d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'CLOTUREE', force: true, motif: 'Essai de forçage (e2e)' } });
      expect(force.status(), 'un contrôle bloquant ne se force pas').toBe(409);
      // Contournement documenté : la publication sort du rapport, F7 passe « Néant »
      const admin = await api((await loginAs('admin')).accessToken);
      await json(admin.patch(`/api/admin/publications/${ids['pubChercheur1']}/statut`, { data: { statut: 'REJETEE', motif: 'Retrait temporaire pour clôturer le rapport (e2e)' } }));
      await admin.dispose();
      await json(d.patch(`${R}/sections/F7`, { data: { neant: true, motif: 'Aucune publication indexée exploitable' } }));
      await json(d.post(`${R}/checks/run`));
      await json(d.patch(`/api/report/campaigns/${Y}/status`, { data: { statut: 'CLOTUREE' } }));
    }
    const c = await json<any>(d.get(`/api/report/campaigns/${Y}`));
    expect(c.statut).toBe('CLOTUREE');
    expect(c.verrouillee).toBe(true);
    const modif = await d.put('/api/forms/F2', { data: { annee: Y, historique: 'Modification après clôture', thematiques: 't', bilan: 'b' } });
    expect(modif.status(), 'saisie refusée après clôture').toBe(409);
    await d.dispose();
  });
});
