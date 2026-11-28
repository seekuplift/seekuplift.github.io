// seekuplift-site-edge: Cloudflare Worker for the seekuplift.com zone.
//
// fetch     — the app shares https://seekuplift.com/token/<mint> and /news/<id>. Android App
//             Links open those in the app on a Seeker; everywhere else GitHub Pages has no such
//             route, so this forwards them to the web app, keeping path and query (e.g. ?c=).
// scheduled — every 5 min, probes the web app, the landing page and the agent skill site and
//             reports to the healthchecks.io check `synthetic-web` (PagerDuty on /fail or a
//             missed ping); a /fail body names the failing target.
//
// No secrets live here: HC_PING_URL is a Worker secret (`wrangler secret put HC_PING_URL`).

const APP_ORIGIN = 'https://app.seekuplift.com';
const SHARE_PATH = /^\/(token|news)\//;

export function redirectTarget(requestUrl) {
  const url = new URL(requestUrl);
  if (!SHARE_PATH.test(url.pathname)) return null;
  return `${APP_ORIGIN}${url.pathname}${url.search}`;
}

export default {
  async fetch(request) {
    const target = redirectTarget(request.url);
    // 302 (not 301): browsers cache 301s forever, and seekuplift.com may serve these itself later.
    if (target) return Response.redirect(target, 302);
    return fetch(request); // unreachable via the routes; pass through to Pages
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runProbes(env));
  },
};

const TIMEOUT_MS = 10_000;

async function get(url) {
  return fetch(url, {
    redirect: 'manual',
    cf: { cacheTtl: 0 },
    headers: { 'user-agent': 'seekuplift-site-edge-probe' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function probeApp() {
  const res = await get(`${APP_ORIGIN}/`);
  if (res.status !== 200) throw new Error(`app / -> ${res.status}`);
  const html = await res.text();
  if (!html.includes('id="expo-reset"')) throw new Error('app / missing expo shell');
  // A shell whose entry bundle 404s renders a blank page, so fetch the bundle too.
  const entry = html.match(/src="(\/_expo\/static\/js\/[^"]+\.js)"/);
  if (!entry) throw new Error('app / has no entry bundle');
  const js = await get(`${APP_ORIGIN}${entry[1]}`);
  if (js.status !== 200) throw new Error(`app bundle ${entry[1]} -> ${js.status}`);
  await js.body?.cancel();
}

async function probeLanding() {
  const res = await get('https://seekuplift.com/');
  if (res.status !== 200) throw new Error(`seekuplift.com / -> ${res.status}`);
  const html = await res.text();
  if (!html.includes('<title>Seek Uplift')) throw new Error('seekuplift.com / missing title');
}

// skill.seekuplift.com is a CNAME to app-api, so the load balancer follows the backend's /health,
// not the skill service: a crashed skill service on a healthy backend host would 502 unnoticed.
// skill.json is served by the skill service itself and costs no RPC reads (/api/configs does).
async function probeSkill() {
  const res = await get('https://skill.seekuplift.com/skill.json');
  if (res.status !== 200) throw new Error(`skill.json -> ${res.status}`);
  const body = await res.json().catch(() => null);
  if (body?.name !== 'seekuplift-launchpad') throw new Error('skill.json missing name');
}

// One retry per probe, so a single dropped request does not page.
async function withRetry(probe) {
  try {
    await probe();
  } catch {
    await new Promise((r) => setTimeout(r, 5_000));
    await probe();
  }
}

export async function runProbes(env) {
  const failures = [];
  for (const probe of [probeApp, probeLanding, probeSkill]) {
    try {
      await withRetry(probe);
    } catch (err) {
      failures.push(String(err?.message ?? err));
    }
  }
  if (!env.HC_PING_URL) return failures;
  const ok = failures.length === 0;
  await fetch(ok ? env.HC_PING_URL : `${env.HC_PING_URL}/fail`, {
    method: 'POST',
    body: ok ? 'ok' : failures.join('\n'),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return failures;
}
