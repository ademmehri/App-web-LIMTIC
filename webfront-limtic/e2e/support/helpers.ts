import { APIRequestContext, Page, expect, request as pwRequest, test as base } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const API = process.env.E2E_API_URL ?? 'http://localhost:8080/api';
export const OUT = join(__dirname, '..', 'fixtures', 'out');
const STATE_FILE = join(__dirname, '..', '.state.json');

/** Comptes de test (fictifs). Le mot de passe admin vient de backendweb-limtic/.env.e2e. */
export const ACCOUNTS = {
  admin: { email: 'admin.e2e@limtic.test', password: process.env.E2E_ADMIN_PASSWORD ?? 'AdminE2e-Test-2026!' },
  // Directeur : compte de la fiche « directeur » des données de démonstration, promu ROLE_DIRECTEUR.
  directeur: { email: 'karim.bensalah@demo.limtic.tn', password: 'Demo12345!' },
  chercheur1: { email: 'amel.testeur@limtic.test', password: 'Chercheur1-E2e!' },
  chercheur2: { email: 'bilel.essai@limtic.test', password: 'Chercheur2-E2e!' },
  utilisateur: { email: 'ulysse.visiteur@limtic.test', password: 'Utilisateur-E2e!' },
} as const;
export type AccountKey = keyof typeof ACCOUNTS;

// ── État partagé entre parcours (identifiants créés) ─────────────────
export type State = Record<string, any>;
export function loadState(): State {
  return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
}
export function saveState(patch: State): State {
  const s = { ...loadState(), ...patch };
  writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  return s;
}

/**
 * Identifiants partagés, persistés dans e2e/.state.json : survivent au redémarrage du worker
 * après un échec, et passent d'un parcours au suivant.
 */
export const ids: Record<string, any> = new Proxy({}, {
  get: (_t, k) => loadState()[`id_${String(k)}`],
  set: (_t, k, v) => { saveState({ [`id_${String(k)}`]: v }); return true; },
});

// ── API ──────────────────────────────────────────────────────────────
export interface Session { accessToken: string; [k: string]: any }
const sessions = new Map<string, Session>();

export async function login(email: string, password: string): Promise<Session> {
  const key = `${email}:${password}`;
  const cached = sessions.get(key);
  if (cached) return cached;
  const ctx = await pwRequest.newContext();
  const res = await ctx.post(`${API}/auth/connexion`, { data: { email, motDePasse: password } });
  const body = await res.json().catch(() => ({}));
  await ctx.dispose();
  if (!res.ok()) throw new Error(`Connexion ${email} : HTTP ${res.status()} ${JSON.stringify(body)}`);
  sessions.set(key, body);
  return body;
}
export const loginAs = (k: AccountKey) => login(ACCOUNTS[k].email, ACCOUNTS[k].password);

/** Contexte d'API authentifié (ou anonyme si token absent). */
export async function api(token?: string): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL: API.replace(/\/api$/, ''),
    extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function json<T = any>(resPromise: Promise<import('@playwright/test').APIResponse>, expected = [200, 201]): Promise<T> {
  const res = await resPromise;
  const text = await res.text();
  expect(expected, `${res.url()} → HTTP ${res.status()} ${text.slice(0, 400)}`).toContain(res.status());
  return text ? JSON.parse(text) : (undefined as T);
}

// ── Navigateur ───────────────────────────────────────────────────────
/** Ouvre une session dans le navigateur (localStorage) sans passer par le formulaire. */
export async function useSession(page: Page, session: Session) {
  await page.addInitScript(s => {
    localStorage.setItem('limtic_access_token', s.accessToken);
    localStorage.setItem('limtic_refresh_token', s.refreshToken ?? '');
    localStorage.setItem('limtic_user', JSON.stringify(s));
  }, session);
}

export interface PageIssues { console: string[]; http: string[] }

/** Test enrichi : collecte les erreurs console et les réponses HTTP ≥ 400 de l'API. */
export const test = base.extend<{ issues: PageIssues }>({
  issues: async ({ page }, use, testInfo) => {
    const issues: PageIssues = { console: [], http: [] };
    page.on('console', m => { if (m.type() === 'error') issues.console.push(`${page.url()} :: ${m.text()}`); });
    page.on('pageerror', e => issues.console.push(`${page.url()} :: pageerror ${e.message}`));
    page.on('response', r => {
      if (r.status() >= 400 && r.url().includes(':8080/')) issues.http.push(`${r.status()} ${r.request().method()} ${r.url()}`);
    });
    await use(issues);
    if (issues.console.length || issues.http.length) {
      await testInfo.attach('issues.json', { body: JSON.stringify(issues, null, 2), contentType: 'application/json' });
    }
  },
});
export { expect };

/** Aucun débordement horizontal de la page. */
export async function expectNoHorizontalOverflow(page: Page) {
  const { sw, cw } = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }));
  expect(sw, `scrollWidth ${sw} > clientWidth ${cw} sur ${page.url()}`).toBeLessThanOrEqual(cw);
}

export async function settle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
}

/**
 * Résout un vrai défi ALTCHA du back (GET /api/captcha/challenge) : recherche du nombre n tel que
 * SHA-256(sel + n) = challenge, puis solution encodée comme le widget (JSON en Base64). Usage unique.
 */
export async function solveAltcha(): Promise<string> {
  const { createHash } = await import('node:crypto');
  const ctx = await api();
  const d = await json<{ algorithm: string; challenge: string; maxnumber: number; salt: string; signature: string }>(ctx.get('/api/captcha/challenge'));
  await ctx.dispose();
  for (let n = 0; n <= d.maxnumber; n++) {
    if (createHash('sha256').update(d.salt + n).digest('hex') === d.challenge) {
      return Buffer.from(JSON.stringify({ algorithm: d.algorithm, challenge: d.challenge, number: n, salt: d.salt, signature: d.signature })).toString('base64');
    }
  }
  throw new Error('défi ALTCHA sans solution');
}

/**
 * Lance le widget ALTCHA et attend la fin de la preuve de travail. La case reste décochée pendant le calcul
 * (le widget la coche une fois vérifié) : un simple clic, pas `check()`.
 */
export async function checkAltcha(page: Page) {
  await page.getByLabel(/Je ne suis pas un robot/).click();
  await expect(page.locator('altcha-widget').getByText('Vérifié')).toBeVisible({ timeout: 30_000 });
}
