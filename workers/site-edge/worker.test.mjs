// Run: node --test workers/site-edge/worker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { redirectTarget } from './worker.js';

const APP = 'https://app.seekuplift.com';
const t = (path) => redirectTarget(`https://seekuplift.com${path}`);

test('share paths forward with path and query', () => {
  assert.equal(t('/token/ABC?c=1'), `${APP}/token/ABC?c=1`);
  assert.equal(t('/r/alice'), `${APP}/r/alice`);
  assert.equal(t('/news/7'), `${APP}/news/7`);
});

test('/launch forwards exact, with or without slash and query', () => {
  assert.equal(t('/launch'), `${APP}/launch`);
  assert.equal(t('/launch/'), `${APP}/launch/`);
  assert.equal(t('/launch?quote=So11111111111111111111111111111111111111112'), `${APP}/launch?quote=So11111111111111111111111111111111111111112`);
  assert.equal(t('/launch/?quote=x'), `${APP}/launch/?quote=x`);
});

test('/launch keeps both quote and r', () => {
  const q = '?quote=Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh&r=stonklana';
  assert.equal(t(`/launch${q}`), `${APP}/launch${q}`);
  assert.equal(t('/launch?r=stonklana'), `${APP}/launch?r=stonklana`);
  assert.equal(t('/token/ABC?r=stonklana'), `${APP}/token/ABC?r=stonklana`);
});

test('unrelated paths are not forwarded', () => {
  for (const p of ['/launcher', '/launch/extra', '/launchpad', '/', '/tokens/x', '/service-notice.json']) {
    assert.equal(t(p), null, p);
  }
});

test('the /launch route is a wildcard, so links with a query reach the worker', () => {
  const config = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"pattern": "seekuplift\.com\/launch\*"/);
});
