import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { join } from 'node:path';
import { ACCOUNTS, API, api, loginAs } from '../support/helpers';

/** Mot de passe initial (provisoire) du premier administrateur : E2E_ADMIN_INITIAL_PASSWORD ou ADMIN_PASSWORD de .env.e2e. */
function adminInitialPassword(): string | null {
  if (process.env.E2E_ADMIN_INITIAL_PASSWORD) return process.env.E2E_ADMIN_INITIAL_PASSWORD;
  const env = join(__dirname, '../../../backendweb-limtic/.env.e2e');
  if (!existsSync(env)) return null;
  const line = readFileSync(env, 'utf8').split(/\r?\n/).find(l => l.startsWith('ADMIN_PASSWORD='));
  return line ? line.slice('ADMIN_PASSWORD='.length).trim() : null;
}

async function connexion(email: string, motDePasse: string) {
  const res = await fetch(`${API}/auth/connexion`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, motDePasse }),
  });
  return { status: res.status, body: res.ok ? await res.json() : null };
}

/**
 * Étape 0 (BUG-13) : le premier administrateur a un mot de passe provisoire ; tant qu'il ne l'a pas changé,
 * sa session ne donne accès à rien d'autre (403 MOT_DE_PASSE_PROVISOIRE). Changement vers le mot de passe des tests.
 */
async function changementForceAdmin() {
  if ((await connexion(ACCOUNTS.admin.email, ACCOUNTS.admin.password)).status === 200) return;
  const initial = adminInitialPassword();
  if (!initial) throw new Error('Mot de passe initial de l’administrateur introuvable (ADMIN_PASSWORD de .env.e2e).');
  const first = await connexion(ACCOUNTS.admin.email, initial);
  if (first.status !== 200) throw new Error(`Connexion initiale de l’administrateur : HTTP ${first.status}`);
  if (first.body.motDePasseProvisoire !== true) throw new Error('Le premier administrateur devrait avoir un mot de passe provisoire.');
  const headers = { Authorization: `Bearer ${first.body.accessToken}`, 'Content-Type': 'application/json' };
  const bloque = await fetch(`${API}/admin/comptes`, { headers });
  const code = bloque.status === 403 ? (await bloque.json()).code : null;
  if (code !== 'MOT_DE_PASSE_PROVISOIRE') throw new Error(`Mot de passe provisoire : accès non bloqué (HTTP ${bloque.status}).`);
  const change = await fetch(`${API}/compte/moi/mot-de-passe`, {
    method: 'PUT', headers, body: JSON.stringify({ ancienMotDePasse: initial, nouveauMotDePasse: ACCOUNTS.admin.password }),
  });
  if (!change.ok) throw new Error(`Changement du mot de passe provisoire : HTTP ${change.status} ${await change.text()}`);
}

/**
 * Avant les parcours : génère les fichiers de test, vérifie que le back, le front et Ollama
 * répondent, change le mot de passe provisoire du premier administrateur (étape 0), puis crée le
 * compte directeur (ROLE_DIRECTEUR) s'il n'existe pas.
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

  await changementForceAdmin();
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
