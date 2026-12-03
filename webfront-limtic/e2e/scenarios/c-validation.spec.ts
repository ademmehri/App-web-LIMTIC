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
    expect.soft(JSON.stringify(mine.find(p => p.id === ids['pubChercheur2'])), 'motif visible par l’auteur').toContain('Hors du périmètre');

    // Écran d'administration : statuts affichés
    await useSession(page, admin);
    await page.goto('/admin/publications');
    await settle(page);
    await expect(page.getByText(`Publication à rejeter ${loadState().run}`).first()).toBeVisible();
    expect(issues.http).toEqual([]);
  });

  test('C2 — valider l’actualité proposée par le chercheur', async () => {
    // Aucun circuit de validation des actualités côté back (NewsDto : published seulement).
    // L'administrateur peut seulement la (dé)publier : on vérifie au moins que c'est possible.
    const admin = await loginAs('admin');
    const ctx = await api(admin.accessToken);
    const list = await json<any[]>(ctx.get('/api/moderateur/news'));
    const n = list.find(x => x.id === ids['newsChercheur']);
    expect(n, 'actualité proposée visible par l’admin').toBeTruthy();
    await json(ctx.put(`/api/moderateur/news/${n.id}`, { data: { title: n.title, content: n.content, type: n.type, published: true } }));
    await ctx.dispose();
  });
});
