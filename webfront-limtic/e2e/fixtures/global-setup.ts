import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { join } from 'node:path';
import { ACCOUNTS, API, api, loginAs } from '../support/helpers';

/**
 * Avant les parcours : génère les fichiers de test, vérifie que le back, le front et Ollama
 * répondent, puis crée le compte directeur (ROLE_DIRECTEUR) s'il n'existe pas.
 */
export default async function globalSetup() {
  execFileSync(process.execPath, [join(__dirname, 'generate.mjs')], { stdio: 'inherit' });

  for (const [name, url] of [['back', `${API}/public/stats`], ['front', 'http://localhost:4200/'], ['ollama', 'http://localhost:11434/api/tags']]) {
    const res = await fetch(url).catch(() => null);
    if (!res || res.status >= 500) throw new Error(`${name} injoignable (${url}) : lancez-le avant les tests.`);
  }

  // Préchauffage du serveur de développement : le premier chargement après une recompilation peut afficher
  // l'incrustation d'erreur de Vite le temps que les modules soient servis ; on la signale et on recharge.
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (let essai = 0; essai < 3; essai++) {
    await page.goto('http://localhost:4200/auth', { waitUntil: 'networkidle' });
    const overlay = await page.locator('vite-error-overlay').count();
    if (!overlay) break;
    const texte = await page.evaluate(() => document.querySelector('vite-error-overlay')?.shadowRoot?.textContent ?? '');
    console.warn(`Incrustation Vite au préchauffage (essai ${essai + 1}) : ${texte.replace(/\s+/g, ' ').slice(0, 400)}`);
  }
  await browser.close();

  const admin = await loginAs('admin');
  const ctx = await api(admin.accessToken);
  // Le rôle directeur ne s'attribue pas à la création : on promeut le compte lié à la fiche du directeur.
  const comptes = await (await ctx.get('/api/admin/comptes')).json();
  const dir = comptes.find((c: any) => c.email === ACCOUNTS.directeur.email);
  if (!dir) throw new Error(`Compte directeur ${ACCOUNTS.directeur.email} absent : chargez les données de démonstration.`);
  if (dir.role !== 'ROLE_DIRECTEUR') {
    const res = await ctx.patch(`/api/admin/comptes/${dir.id}/role`, { data: { role: 'ROLE_DIRECTEUR' } });
    if (!res.ok()) throw new Error(`Promotion du directeur : HTTP ${res.status()} ${await res.text()}`);
  }
  await ctx.dispose();
}
