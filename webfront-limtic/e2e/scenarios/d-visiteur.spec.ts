import { readFileSync } from 'node:fs';
import { Page } from '@playwright/test';
import { api, checkAltcha, expect, expectNoHorizontalOverflow, ids, json, loadState, loginAs, settle, test } from '../support/helpers';

/** Parcours D — Visiteur : le site public. */
const st = () => loadState();
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Erreurs console attendues : document 404 volontaire. */
const realErrors = (list: string[]) => list.filter(e => !/status of 404/.test(e));

async function open(page: Page, url: string) {
  const res = await page.goto(url);
  await settle(page);
  return res;
}

test.describe('Parcours D — visiteur', () => {
  test('D1 — accueil : premier écran, compteurs réels, sections, carrousel sans débordement', async ({ page, issues }) => {
    for (const width of [1366, 1920]) {
      await page.setViewportSize({ width, height: width === 1366 ? 768 : 1080 });
      await open(page, '/');
      await expectNoHorizontalOverflow(page);
      // Premier écran : navbar, hero et bandeau partenaires visibles sans défilement
      const vh = page.viewportSize()!.height;
      await expect(page.locator('header').first()).toBeInViewport();
      await expect(page.locator('h1').first()).toBeInViewport();
      const partners = page.getByText(/collaborent avec le LIMTIC/i).first();
      const box = await partners.boundingBox();
      expect.soft(box && box.y < vh, `bandeau partenaires dans le premier écran (${width}px, y=${box?.y})`).toBeTruthy();
    }
    const stats = await json<any>((await api()).get('/api/public/stats'));
    const text = await page.locator('main').innerText();
    for (const [k, v] of Object.entries(stats).filter(([, v]) => typeof v === 'number' && (v as number) > 0)) {
      expect.soft(text, `compteur « ${k} » = ${v} affiché`).toContain(String(v));
    }
    for (const h of ['Nos axes de recherche', 'Les dernières nouvelles du laboratoire', 'Derniers événements', 'projets de recherche']) {
      await expect(page.getByRole('heading', { name: new RegExp(h, 'i') }).first()).toBeVisible();
    }
    await expect(page.getByText(st().projetTitre).first()).toBeAttached();
    await expect(page.getByText(st().newsTitre).first()).toBeAttached();
    expect(issues.http).toEqual([]);
    expect(realErrors(issues.console)).toEqual([]);
  });

  test('D2 — chercheurs : liste, filtres, page Scholar, encadrements', async ({ page, issues }) => {
    await open(page, '/chercheurs');
    await expect(page.getByRole('heading', { name: /Amel Testeur/ })).toBeVisible();
    // Filtre par axe
    await page.getByRole('button', { name: new RegExp(st().axeNom) }).first().click();
    await settle(page);
    const names = await page.locator('main h2, main h3').allInnerTexts();
    expect(names.join(' ')).toContain('Amel Testeur');
    expect(names.join(' ')).not.toContain('Leila Trabelsi');
    // Page du chercheur
    await open(page, `/chercheurs/testeur-amel-${st().id_chercheur1}`);
    await expect(page.locator('h1')).toContainText('Amel Testeur');
    const body = await page.locator('main').innerText();
    expect(body, 'publication validée sur la page du chercheur').toContain(`Segmentation IRM par apprentissage profond ${st().run}`);
    expect(body, 'badge Q1 (BUG-10)').toMatch(/\bQ1\b/);
    const enc = page.getByRole('tab', { name: /Encadrement/ });
    if (await enc.count()) await enc.first().click();
    await expect(page.getByText(/Chiraz Doctorante|Doctorante Chiraz/).first(), 'doctorant encadré').toBeVisible();
    expect(issues.http).toEqual([]);
    expect(realErrors(issues.console)).toEqual([]);
  });

  test('D3 — directeur, doctorants et mastériens, page d’un axe', async ({ page, issues }) => {
    await open(page, '/laboratoire/directeur');
    await expect(page.locator('h1')).toContainText('Karim Ben Salah');
    await open(page, '/laboratoire/doctorants');
    await expect(page.getByText(/Doctorante|Chiraz/).first()).toBeVisible();
    await open(page, `/laboratoire/doctorants/doctorante-chiraz-${st().id_doctorant}`);
    await expect(page.locator('h1')).toContainText(/Chiraz/);
    await expect(page.getByText('Optimisation énergétique des réseaux de capteurs').first()).toBeVisible();
    await open(page, `/laboratoire/masteriens/masterien-omar-${st().id_masterien}`);
    await expect(page.locator('h1')).toContainText(/Omar/);
    await open(page, `/axes/${slug(st().axeNom)}-${st().id_axe}`);
    await expect(page.locator('h1')).toContainText(st().axeNom);
    await expect(page.getByText(/Amel Testeur/).first(), 'membre de l’axe').toBeVisible();
    expect(await page.locator('main').innerText(), 'publications de l’axe (BUG-10)').toContain('Segmentation IRM');
    expect(issues.http).toEqual([]);
    expect(realErrors(issues.console)).toEqual([]);
  });

  test('D4 — publications : recherche, filtres, export BibTeX et CSV, Citer', async ({ page, issues }) => {
    await open(page, '/publications');
    await page.getByPlaceholder('Titre, auteur, mot-clé ou question…').fill('Segmentation');
    await page.getByPlaceholder('Titre, auteur, mot-clé ou question…').press('Enter');
    await page.keyboard.press('Escape'); // ferme les suggestions, qui recouvrent la barre d'outils des résultats
    await settle(page);
    await expect(page.getByText(`Segmentation IRM par apprentissage profond ${st().run}`).first()).toBeVisible();
    // Export BibTeX puis CSV
    for (const [fmt, check] of [['BibTeX', (t: string) => /@\w+\{[^,]+,/.test(t) && /title\s*=/.test(t)], ['CSV', (t: string) => t.split(/\r?\n/).length >= 2 && /titre|title/i.test(t)]] as const) {
      await page.getByRole('button', { name: /Exporter/ }).first().click();
      const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: new RegExp(fmt) }).click()]);
      const content = readFileSync(await dl.path(), 'utf8');
      expect(check(content), `fichier ${fmt} valide :\n${content.slice(0, 300)}`).toBe(true);
    }
    // Citer
    await page.getByRole('button', { name: /Citer/ }).first().click();
    await expect(page.locator('#cite-text')).not.toHaveValue('');
    expect(issues.http).toEqual([]);
    expect(realErrors(issues.console)).toEqual([]);
  });

  test('D5 — projets, événements (calendrier, détail, programme, galerie), actualités (sommaire)', async ({ page, issues }) => {
    await open(page, '/projets');
    await page.getByText(st().projetTitre).first().click();
    await settle(page);
    await expect(page.locator('h1')).toContainText(st().projetTitre);
    // Modèle complet du projet (BUG-21) : coordinateur, financeur, programme, budget, partenaires, équipe
    const projet = await page.locator('main').innerText();
    for (const t of ['Amel Testeur', 'Ministère fictif de la recherche', 'PRF', 'TND', 'Partenaire fictif A', 'Partenaire fictif B']) {
      expect(projet, `page du projet : ${t}`).toContain(t);
    }
    await page.getByRole('tab', { name: /Équipe/ }).click();
    await expect(page.locator('main')).toContainText('Bilel Essai');
    await expect(page.locator('main')).toContainText('Chiraz Doctorante');

    await open(page, '/evenements');
    await expect(page.getByRole('grid').or(page.locator('[class*=calendar]')).first(), 'calendrier').toBeVisible();
    await open(page, `/evenements/${slug(st().eventTitre)}-${st().eventId}`);
    await expect(page.locator('h1')).toContainText(st().eventTitre);
    await expect(page.getByText(/Amel Testeur/).first(), 'intervenants').toBeVisible();
    await expect(page.getByRole('link', { name: /programme/i }).first(), 'programme PDF').toBeVisible();
    // Galerie de l'événement (BUG-22) : les deux photos envoyées en A8
    await expect(page.getByRole('list', { name: 'Toutes les photos' }).locator('img'), 'photos de galerie sur la page de l’événement').toHaveCount(2);

    await open(page, '/actualites');
    await page.getByText(st().newsTitre).first().click();
    await settle(page);
    await expect(page.locator('h1')).toContainText(st().newsTitre);
    await expect(page.getByRole('navigation', { name: /sommaire/i }).or(page.getByText(/Sommaire/)).first(), 'sommaire').toBeVisible();
    expect(issues.http).toEqual([]);
    expect(realErrors(issues.console)).toEqual([]);
  });

  test('D6 — contact : envoi avec captcha, arrivée dans /admin/messages', async ({ page, issues }) => {
    const sujet = `Message e2e ${st().run}`;
    await open(page, '/contact');
    await page.locator('#cf-nom').fill('Visiteur Test');
    await page.locator('#cf-email').fill('visiteur@limtic.test');
    await page.locator('#cf-objet').selectOption({ index: 1 });
    await page.locator('#cf-msg').fill(`${sujet} : demande d’information sur les stages de recherche au laboratoire.`);
    await page.waitForTimeout(3500); // délai minimal de saisie (anti-robot)
    await checkAltcha(page); // vrai défi ALTCHA émis par le back
    await page.getByLabel(/J’accepte que mes données/).check();
    await page.getByRole('button', { name: /Envoyer/ }).click();
    await expect(page.getByRole('heading', { name: 'Message envoyé' })).toBeVisible({ timeout: 15_000 });
    const admin = await api((await loginAs('admin')).accessToken);
    const msgs = await json<any[]>(admin.get('/api/contact/admin/messages'));
    await admin.dispose();
    expect(JSON.stringify(msgs)).toContain(sujet);
    expect(issues.http).toEqual([]);
  });

  test('D7 — laboratoire, pages légales, crédits, 404 HTTP en SSR', async ({ page, issues, request }) => {
    for (const url of ['/laboratoire', '/mentions-legales', '/confidentialite', '/credits']) {
      const res = await open(page, url);
      expect(res?.status(), url).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
    }
    for (const url of ['/page-inexistante-e2e', '/chercheurs/slug-inconnu-99999', '/actualites/inconnue-99999', '/evenements/inconnu-99999', '/projets/inconnu-99999']) {
      const res = await request.get(url, { maxRedirects: 0 });
      expect.soft(res.status(), `code HTTP SSR de ${url}`).toBe(404);
    }
    expect(issues.http).toEqual([]);
  });

  test('D8 — chatbot : réponse en streaming (Ollama)', async ({ page }) => {
    test.setTimeout(180_000);
    await open(page, '/');
    await page.getByRole('button', { name: /Ouvrir LimticAI/ }).click();
    const streamed = page.waitForResponse(r => r.url().includes('/api/chat/stream') && r.status() === 200, { timeout: 120_000 });
    await page.locator('#chat-input').fill('Quels sont les axes de recherche du laboratoire LIMTIC ?');
    await page.getByRole('button', { name: 'Envoyer' }).click();
    const res = await streamed;
    expect(res.headers()['content-type']).toContain('text/event-stream');
    const bot = page.locator('.chat-msg:not(.chat-msg--user)').last();
    await expect(bot).not.toBeEmpty({ timeout: 120_000 });
    await expect.poll(async () => (await bot.innerText()).length, { timeout: 120_000 }).toBeGreaterThan(30);
  });

  test('D9 — aucune erreur console sur les pages publiques visitées', async ({ page, issues }) => {
    const pages = ['/', '/chercheurs', `/chercheurs/testeur-amel-${st().id_chercheur1}`, '/publications', `/publications/${ids['pubChercheur1']}`,
      '/projets', '/evenements', '/actualites', '/axes', '/laboratoire', '/laboratoire/directeur', '/laboratoire/doctorants', '/contact',
      '/mentions-legales', '/confidentialite', '/credits'];
    for (const p of pages) await open(page, p);
    expect(realErrors(issues.console)).toEqual([]);
    expect(issues.http).toEqual([]);
  });
});
