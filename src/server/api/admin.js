// Admin API (Cloudflare Worker route, mounted by src/server/router.js). Edits files in your GitHub repo; Cloudflare rebuilds and redeploys the site on each commit.
// Environment variables: ADMIN_PASSWORD, SESSION_SECRET (long random text), GITHUB_TOKEN (contents: read/write), GITHUB_REPO (owner/name), GITHUB_BRANCH (default main)
const enc = new TextEncoder();
const ALLOWED = /^(src\/copy\/(cities|states|blog|pages)\/[a-z0-9-]+\.md|src\/copy\/home\.md|src\/data\/(faq|reviews|services|chatbot)\.js|src\/config\/site\.js|public\/uploads\/[a-z0-9._-]+\.(png|jpe?g|webp|gif))$/;
const DIRS = /^(src\/copy\/(cities|states|blog|pages)|src\/data|src\/config|public\/uploads)$/;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h } });
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sign(secret, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
const same = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const toB64 = (text) => { let s = ''; for (const b of enc.encode(text)) s += String.fromCharCode(b); return btoa(s); };
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

async function authed(request, env) {
  const m = /(?:^|;\s*)ph_admin=(\d+)\.([\w-]+)/.exec(request.headers.get('Cookie') || '');
  if (!m || Date.now() > Number(m[1])) return false;
  return same(m[2], await sign(env.SESSION_SECRET, m[1]));
}
const gh = (env, path, init = {}) =>
  fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}${init.method && init.method !== 'GET' ? '' : `?ref=${env.GITHUB_BRANCH || 'main'}`}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'User-Agent': 'packershub-admin', Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
  });

export async function onRequest({ request, env, params }) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.GITHUB_TOKEN || !env.GITHUB_REPO) return json({ error: 'Admin is not configured. Set the variables and secrets on the Cloudflare Worker.' }, 503);
  const route = [].concat(params.path || []).join('/');
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.headers.get('X-Admin') !== '1') return json({ error: 'Bad request' }, 400);

  if (route === 'login' && request.method === 'POST') {
    const { password = '' } = await request.json().catch(() => ({}));
    const ok = same(await sign(env.SESSION_SECRET, String(password)), await sign(env.SESSION_SECRET, env.ADMIN_PASSWORD));
    if (!ok) { await new Promise((r) => setTimeout(r, 800)); return json({ error: 'Wrong password' }, 401); }
    const exp = String(Date.now() + 8 * 3600 * 1000);
    return json({ ok: true }, 200, { 'Set-Cookie': `ph_admin=${exp}.${await sign(env.SESSION_SECRET, exp)}; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=28800` });
  }
  if (route === 'logout') return json({ ok: true }, 200, { 'Set-Cookie': 'ph_admin=; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=0' });
  if (!(await authed(request, env))) return json({ error: 'Login required' }, 401);
  if (route === 'me') return json({ ok: true });

  if (route === 'list' && request.method === 'GET') {
    const dir = url.searchParams.get('dir') || '';
    if (!DIRS.test(dir)) return json({ error: 'Not allowed' }, 403);
    const r = await gh(env, dir);
    if (!r.ok) return json({ error: `GitHub ${r.status}` }, 502);
    const items = (await r.json()).filter((f) => f.type === 'file' && ALLOWED.test(f.path)).map((f) => ({ name: f.name, path: f.path, sha: f.sha }));
    return json({ items });
  }
  if (route === 'file') {
    const path = request.method === 'GET' ? url.searchParams.get('path') : (await request.clone().json().catch(() => ({}))).path;
    if (!path || path.includes('..') || !ALLOWED.test(path)) return json({ error: 'Not allowed' }, 403);
    if (request.method === 'GET') {
      const r = await gh(env, path);
      if (r.status === 404) return json({ content: '', sha: null });
      if (!r.ok) return json({ error: `GitHub ${r.status}` }, 502);
      const f = await r.json();
      return json({ content: path.startsWith('public/') ? '' : fromB64(f.content), sha: f.sha, download_url: f.download_url });
    }
    const body = await request.json();
    const branch = env.GITHUB_BRANCH || 'main';
    if (request.method === 'PUT') {
      const content = body.binary ? String(body.content).replace(/^data:[^,]+,/, '') : toB64(String(body.content ?? ''));
      if (content.length > 4_000_000) return json({ error: 'File too large (max about 3 MB)' }, 413);
      const r = await gh(env, path, { method: 'PUT', body: JSON.stringify({ message: `Admin: update ${path}`, content, branch, ...(body.sha ? { sha: body.sha } : {}) }) });
      const d = await r.json();
      return r.ok ? json({ ok: true, sha: d.content?.sha }) : json({ error: d.message || `GitHub ${r.status}` }, r.status === 409 || r.status === 422 ? 409 : 502);
    }
    if (request.method === 'DELETE') {
      const r = await gh(env, path, { method: 'DELETE', body: JSON.stringify({ message: `Admin: delete ${path}`, sha: body.sha, branch }) });
      return r.ok ? json({ ok: true }) : json({ error: `GitHub ${r.status}` }, 502);
    }
  }
  return json({ error: 'Not found' }, 404);
}
