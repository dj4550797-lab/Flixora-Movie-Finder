/**
 * Automated Regression & Security Verification Suite for Flixora Movie ID Finder
 * Run with: node tests/regression.test.js
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const backupHtml = fs.readFileSync(path.join(root, '_backup_original', 'Index.html'), 'utf8');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err.message}`);
    process.exitCode = 1;
  }
}

// 1. Original DOM & Function Preservation Checks
const requiredOriginalIds = [
  'introOverlay', 'swarmCanvas', 'mainHeader', 'mainNav', 'searchInput',
  'searchView', 'errorView', 'heroSection', 'heroBgImg', 'heroTrailerWrap',
  'heroSoundBtn', 'heroBadge', 'heroTitle', 'heroOverview', 'heroButtons',
  'watchMeBtn', 'heroNavPill', 'homeView', 'rowsContainer', 'dedicatedView',
  'watchMeModal', 'detailsModal', 'lightboxModal', 'toast'
];
test('All original critical DOM IDs preserved in Index.html', () => {
  for (const id of requiredOriginalIds) {
    assert(indexHtml.includes(`id="${id}"`), `Missing original id="${id}"`);
  }
});

const requiredOriginalFns = [
  'onYouTubeIframeAPIReady', 'initHome', 'openPage', 'showSlide', 'playHero',
  'loadHeroKey', 'toggleHeroSound', 'openDetails', 'closeModal', 'openWatchMe',
  'closeWatchMe', 'runSearch', 'setupOtt', 'renderOttProviders', 'drawDubs'
];
test('All original critical JS functions preserved in Index.html', () => {
  for (const fn of requiredOriginalFns) {
    assert(indexHtml.includes(fn), `Missing original function ${fn}`);
  }
});

test('Inline <script> in Index.html parses cleanly without syntax errors', () => {
  const match = indexHtml.match(/<script>\s*\/\*\s*={10,}[\s\S]*?<\/script>/);
  assert(match, 'Main inline script block not found');
  const code = match[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  new vm.Script(code);
});

// 2. New Feature DOM & Asset Checks
test('New feature DOM elements, separate admin.html, 18+ age gate, and GLB assets exist', () => {
  for (const id of ['heroAudioLangWrap', 'heroAudioLangBtn', 'heroAudioLangMenu', 'ageGateModal', 'personModal', 'adSlotHomepage', 'adSlotDetails', 'adSlotSearch']) {
    assert(indexHtml.includes(`id="${id}"`), `Missing new id="${id}" in Index.html`);
  }
  assert(fs.existsSync(path.join(root, 'js', 'flixora-person.js')), 'Missing js/flixora-person.js');
  assert(indexHtml.includes('data-page="adult18"'), 'Missing 18+ nav button in Index.html');
  assert(indexHtml.includes('adult18:['), 'Missing DED.adult18 rows in Index.html');
  for (const removedId of ['headerAdminBtn', 'loginModal', 'adminPanelModal', 'restrictedComplianceSection']) {
    assert(!indexHtml.includes(`id="${removedId}"`), `Removed UI id="${removedId}" should not be on Index.html`);
  }
  const adminHtml = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
  for (const id of ['adminLoginView', 'login3dCanvasHost', 'loginFormCard', 'adminDashboardView', 'adminTabNav', 'adminPanelBody']) {
    assert(adminHtml.includes(`id="${id}"`), `Missing id="${id}" in admin.html`);
  }
  assert(fs.existsSync(path.join(root, 'animations', 'mannequin-man.glb')), 'Missing mannequin-man.glb');
  assert(fs.existsSync(path.join(root, 'animations', 'mannequin-woman.glb')), 'Missing mannequin-woman.glb');
  assert(fs.existsSync(path.join(root, 'supabase', 'migrations', '001_flixora_extensions.sql')), 'Missing Supabase migration SQL');
  assert(fs.existsSync(path.join(root, 'supabase', 'functions', 'tmdb-proxy', 'index.ts')), 'Missing TMDB proxy Edge Function');
});

// 3. FlixoraStore Security, Validation & Logic Tests
function loadStoreInSandbox() {
  const storeCode = fs.readFileSync(path.join(root, 'js', 'flixora-store.js'), 'utf8');
  const sandbox = {
    window: {},
    localStorage: {
      _d: {},
      getItem(k) { return this._d[k] ?? null; },
      setItem(k, v) { this._d[k] = String(v); },
      removeItem(k) { delete this._d[k]; }
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(storeCode, sandbox);
  return sandbox.FlixoraStore;
}

test('FlixoraStore: AdSense disabled by default and rejects invalid Publisher ID', () => {
  const store = loadStoreInSandbox();
  assert.strictEqual(store.getAdSenseConfig().enabled, false);
  const bad = store.validateAdSenseConfig({ enabled: true, publisherId: 'fake-pub-123', autoAds: true, placements: {}, adUnitIds: {} });
  assert.strictEqual(bad.valid, false);
  const good = store.validateAdSenseConfig({ enabled: true, publisherId: 'ca-pub-1234567890123456', autoAds: true, placements: {}, adUnitIds: {} });
  assert.strictEqual(good.valid, true);
});

test('FlixoraStore: Restricted 18+ publishing is disabled by default', () => {
  const store = loadStoreInSandbox();
  const rc = store.getRestrictedConfig();
  assert.strictEqual(rc.publishingEnabled, false);
  assert.strictEqual(rc.legalReviewCompleted, false);
  assert.strictEqual(rc.ageVerificationGateReady, false);
});

test('FlixoraStore: XSS escaping & input validators work', () => {
  const store = loadStoreInSandbox();
  assert.strictEqual(store.escHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.strictEqual(store.isValidYtId('dQw4w9WgXcQ'), true);
  assert.strictEqual(store.isValidYtId('<script>'), false);
  assert.strictEqual(store.isValidLangCode('ko'), true);
  assert.strictEqual(store.isValidLangCode('ko-123!'), false);
});

test('FlixoraStore: Upload validator rejects invalid MIME types and oversized files', () => {
  const store = loadStoreInSandbox();
  assert.strictEqual(store.validateUploadFile({ type: 'application/x-msdownload', size: 1024 }).ok, false);
  assert.strictEqual(store.validateUploadFile({ type: 'video/mp4', size: 50 * 1024 * 1024 }).ok, false);
  assert.strictEqual(store.validateUploadFile({ type: 'video/mp4', size: 1024 * 1024 }).ok, true);
});

test('FlixoraStore: No service_role, TMDB key, or Supabase config exposed in Index.html', () => {
  const files = ['index.html', 'supabase-config.js', 'js/flixora-store.js', 'js/flixora-login-3d.js', 'js/flixora-admin.js', 'js/flixora-person.js'];
  for (const f of files) {
    const txt = fs.readFileSync(path.join(root, f), 'utf8');
    assert(!/service_role/i.test(txt), `Forbidden service_role reference found in ${f}`);
  }
  assert(!indexHtml.includes('ef3c9e207a5c0800c9f5d1b9f13da277'), 'TMDB API key must not be hardcoded in Index.html');
  assert(!indexHtml.includes('supabase-config.js'), 'supabase-config.js must not be loaded in user-facing Index.html');
  assert(fs.existsSync(path.join(root, 'server.js')), 'Missing server.js');
});

test('Backup matches original baseline (3123 lines)', () => {
  assert.strictEqual(backupHtml.split('\n').length, 3123);
});

console.log(`\nTotal passed: ${passed}`);
