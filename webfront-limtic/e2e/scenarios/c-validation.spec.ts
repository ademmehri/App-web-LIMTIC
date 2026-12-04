import { api, expect, ids, json, loadState, loginAs, settle, test, useSession } from '../support/helpers';

/** Parcours C — Administrateur : validation des contributions. */
test.describe('Parcours C — validation', () => {
  test('C1 — valider une publication, rejeter une autre avec motif obligatoire', async ({ page, issues }) => {
    const admin = await loginAs('admin');
    const ctx = await api(admin.accessToken);
    const ok = await json<any>(ctx.patch(`/api/admin/publications/${ids['pubChercheur1']}/statut`, { data: { statut: 'PUBLIEE' } }));
    expect(ok.statut).toBe('PUBLIEE');
    // Un rejet sans motif doit être refusé
    const sansMotif = await ctx.patch(`/api/admin/publications/${ids['pubChercheur2']}/statut`, { data: { statut: 'REJETEE' } });
    expect(sansMotif.status(), 'rejet sans motif accepté').toBe(400);
    const motifVide = await ctx.patch(`/api/admin/publications/${ids['pubChercheur2']}/statut`, { data: { statut: 'REJETEE', motif: '   ' } });
    expect(motifVide.status(), 'rejet avec motif vide accepté').toBe(400);
    const rej = await json<any>(ctx.patch(`/api/admin/publications/${ids['pubChercheur2']}/statut`, {
      data: { statut: 'REJETEE', motif: 'Hors du périmètre du laboratoire (test e2e).' },
    }));
    expect(rej.statut).toBe('REJETEE');
    await ctx.dispose();

    // La publication validée est publique, la rejetée ne l'est pas
    const pub = await json<any[]>((await api()).get('/api/publications'));
    expect(pub.some(p => p.id === ids['pubChercheur1'])).toBe(true);
    expect(pub.some(p => p.id === ids['pubChercheur2'])).toBe(false);

    // Le chercheur 2 voit le motif du rejet
    const c2 = await api((await loginAs('chercheur2')).accessToken);
    const mine = await json<any[]>(c2.get('/api/publications/mes-publications'));
    await c2.dispose();
    expect(JSON.stringify(mine.find(p => p.id === ids['pubChercheur2'])), 'motif visible par l’auteur').toContain('Hors du périmètre');

    // Écran d'administration : statuts affichés
    await useSession(page, admin);
    await page.goto('/admin/publications');
    await settle(page);
    await expect(page.getByText(`Publication à rejeter ${loadState().run}`).first()).toBeVisible();
    expect(issues.http).toEqual([]);
  });

  test('C2 — rejeter puis valider l’actualité proposée par le chercheur', async ({ page, issues }) => {
    const admin = await loginAs('admin');
    const ctx = await api(admin.accessToken);
    const enAttente = await json<any[]>(ctx.get('/api/moderateur/news', { params: { statut: 'EN_ATTENTE' } }));
    const n = enAttente.find(x => x.id === ids['newsChercheur']);
    expect(n, 'actualité proposée dans la file « en attente »').toBeTruthy();

    // Écran d'administration : pastille « En attente »
    await useSession(page, admin);
    await page.goto('/admin/actualites?statut=EN_ATTENTE');
    await settle(page);
    await expect(page.getByText(n.title).first()).toBeVisible();
    await expect(page.getByText('En attente').first()).toBeVisible();

    // Rejet : motif obligatoire, visible par l'auteur
    expect((await ctx.put(`/api/moderateur/news/${n.id}/rejeter`, { data: { motif: '  ' } })).status()).toBe(400);
    const rej = await json<any>(ctx.put(`/api/moderateur/news/${n.id}/rejeter`, { data: { motif: 'Préciser la date de l’événement (test e2e).' } }));
    expect(rej.statut).toBe('REJETEE');
    const c1 = await api((await loginAs('chercheur1')).accessToken);
    const vue = (await json<any[]>(c1.get('/api/moderateur/news'))).find(x => x.id === n.id);
    expect(vue?.statut).toBe('REJETEE');
    expect(vue?.motifRejet).toContain('Préciser la date');
    // Le chercheur corrige et soumet de nouveau : retour en attente
    const resoumise = await json<any>(c1.put(`/api/moderateur/news/${n.id}`, { data: { title: n.title, content: `${n.content} Le 12 mars.`, type: n.type, published: true } }));
    expect(resoumise.statut).toBe('EN_ATTENTE');
    expect(resoumise.motifRejet ?? null).toBeNull();
    await c1.dispose();

    // Validation : publiée, visible du public
    const ok = await json<any>(ctx.put(`/api/moderateur/news/${n.id}/valider`));
    expect(ok.statut).toBe('PUBLIEE');
    expect(ok.published).toBe(true);
    expect((await json<any[]>((await api()).get('/api/moderateur/news'))).some(x => x.id === n.id)).toBe(true);
    await ctx.dispose();
    expect(issues.http).toEqual([]);
  });
});
