// Bouchon local de l'API Cloudflare Turnstile pour les tests e2e : aucun appel externe.
// Le back est lancé avec CAPTCHA_TURNSTILE_VERIFY_URL=http://localhost:8099/siteverify.
// Seul le jeton du captcha de développement du front ('dev-token') est accepté.
import http from 'node:http';

const port = Number(process.env.TURNSTILE_STUB_PORT ?? 8099);
http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => {
    const token = new URLSearchParams(body).get('response');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: token === 'dev-token' }));
  });
}).listen(port, () => console.log(`turnstile-stub :${port}`));
