import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { expect, expectNoHorizontalOverflow, ids, loadState, loginAs, settle, test, useSession } from '../support/helpers';

/** Parcours I — Responsive et accessibilité (axe-core, WCAG 2.1 A/AA). */
const st = () => loadState();
const PAGES = () => ['/', '/chercheurs', `/chercheurs/testeur-amel-${st().id_chercheur1}`, '/publications', '/projets', '/evenements',
  '/actualites', '/laboratoire', '/contact', '/auth'];

async function axe(page: Page, url: string) {
  await page.goto(url);
  await settle(page);
  // Texte « révélé au défilement » (about-statement) : les mots s'allument quand on les atteint ;
  // on analyse la page parcourue jusqu'en bas, comme un lecteur.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${v.impact} ${v.id} (${v.nodes.length}) : ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
}

test.describe('Parcours I — responsive et accessibilité', () => {
  for (const width of [1440, 1024, 768, 390]) {
    test(`I1 — aucun débordement horizontal à ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const url of PAGES()) {
        await page.goto(url);
        await settle(page);
        await expectNoHorizontalOverflow(page);
      }
    });
  }

  test('I2 — menu mobile (390 px) : ouverture, navigation, fermeture', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await settle(page);
    const burger = page.locator('button.navbar__burger');
    await expect(burger).toBeVisible();
    await expect(burger).toHaveAttribute('aria-expanded', 'false');
    await burger.click();
    await expect(burger).toHaveAttribute('aria-expanded', 'true');
    const menu = page.locator('#mobile-menu');
    await menu.getByRole('link', { name: 'Chercheurs' }).first().click();
    await page.waitForURL(/\/chercheurs/);
    await expect(burger).toHaveAttribute('aria-expanded', 'false');
    await burger.click();
    await page.keyboard.press('Escape');
    await expect(burger).toHaveAttribute('aria-expanded', 'false');
  });

  test('I3 — axe-core : aucune violation grave ou critique (pages publiques)', async ({ page }) => {
    const urls = ['/', `/chercheurs/testeur-amel-${st().id_chercheur1}`, '/publications', `/publications/${ids['pubChercheur1']}`, '/auth', '/contact'];
    const toutes: string[] = [];
    for (const url of urls) toutes.push(...(await axe(page, url)).map(v => `${url} — ${v}`));
    expect(toutes, toutes.join('\n')).toEqual([]);
  });

  test('I4 — axe-core : écrans d’administration', async ({ page }) => {
    await useSession(page, await loginAs('admin'));
    const toutes: string[] = [];
    for (const url of ['/admin', '/admin/chercheurs', '/admin/publications', '/admin/documents']) {
      toutes.push(...(await axe(page, url)).map(v => `${url} — ${v}`));
    }
    expect(toutes, toutes.join('\n')).toEqual([]);
  });
});
