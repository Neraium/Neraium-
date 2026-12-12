// Assets-only releases for separately approved customer site revisions.
// The legacy pinned publisher and the runtime-deployment gate retain their own policies.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  assertCandidate, assertUnchanged, capture, controls, fingerprint, request, uploadAssets, versionForm,
} from './deploy-static-assets.mjs';
import { reuseBuiltAssets } from './reuse-built-assets.mjs';

const reviewBase = 'c1f824982f918824ee12fae0654a879ac2ec1ee0';
const approvedPrivacySha = '12241732e4da2438b44a95d3a35147a3daaca976f65221bcc2f6d5500bf65b06';
const privacyRecord = '.planning/contact-activation/privacy-approval-20261201.json';
const ownerRecord = '.planning/contact-activation/owner-confirmations.json';
const origin = 'https://neraium.com';
const schema = 'neraium.customer-static-release.v1';
const partnerLedSchema = 'neraium.partner-led-static-release.v1';
const partnerLedBase = '6553a6a0d18d094d42afa5d556c6b24eb65a57ce';
const partnerLedPrivacySha = '495f6b3e739b2f6ecad46889d92f61cf2c4731407f6341fba03de2013980ca7d';
const partnerLedPrivacyRecord = '.planning/contact-activation/privacy-approval-partner-led.json';
const hold = (ok, message) => { if (!ok) throw Error('Customer asset release held: ' + message); };
const sha = value => createHash('sha256').update(value).digest('hex');
const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
const revision = () => git('rev-parse', 'HEAD').toString().trim();
const sourceBytes = (head, path) => git('show', head + ':' + path);
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path, value, exclusive = false) => writeFile(path, JSON.stringify(value, null, 2) + '\n', exclusive ? { flag: 'wx' } : undefined);
const fetchPublic = (path, options = {}) => fetch(new URL(path, origin), {
  cache: 'no-store',
  signal: AbortSignal.timeout(12000),
  ...options,
});
const account = () => readJson('wrangler.jsonc').then(config => 'accounts/' + config.account_id + '/workers');

async function filesUnder(directory) {
  const paths = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) paths.push(...await filesUnder(path));
    else {
      hold(entry.isFile(), 'unexpected built asset type');
      paths.push(path);
    }
  }
  return paths.sort();
}

export function verifyPartnerPrivacy(privacy, approval) {
  hold(approval?.schema === 1 && approval.approved === true && approval.file === 'privacy.html' &&
    approval.bytes === privacy.length && approval.approved_sha256 === partnerLedPrivacySha &&
    sha(privacy) === partnerLedPrivacySha && typeof approval.authorization_text === 'string' &&
    approval.authorization_text.trim().length > 0, 'recorded exact partner-led Privacy approval differs');
}

async function packageAssets(head, releaseSchema) {
  hold(revision() === head && !git('status', '--porcelain', '--untracked-files=no').length, 'reviewed checkout must be clean');
  const partnerLed = releaseSchema === partnerLedSchema;
  const base = partnerLed ? partnerLedBase : reviewBase;
  const protectedPaths = ['worker', 'wrangler.jsonc', '.github', 'scripts/deploy-production.mjs',
    'scripts/check-cloudflare-config.mjs', 'scripts/contact-activation-gates.mjs', 'scripts/contact-maintenance-gates.mjs', '_redirects'];
  protectedPaths.push(...(partnerLed
    ? ['_headers', 'scripts/build-static-site.mjs', 'scripts/deploy-static-assets.mjs', 'scripts/reuse-built-assets.mjs', privacyRecord, ownerRecord]
    : ['privacy.html']));
  if (partnerLed) git('merge-base', '--is-ancestor', partnerLedBase, head);
  hold(!git('diff', '--name-only', base, head, '--', ...protectedPaths).length,
    'candidate differs from reviewed content or protected runtime controls');
  await reuseBuiltAssets();
  const privacy = sourceBytes(head, 'privacy.html');
  if (partnerLed) {
    verifyPartnerPrivacy(privacy, await readJson(partnerLedPrivacyRecord).catch(() => null));
    hold(sourceBytes(head, partnerLedPrivacyRecord).equals(await readFile(partnerLedPrivacyRecord)),
      'partner-led Privacy approval must be committed');
  } else {
    const [approval, owner] = await Promise.all([readJson(privacyRecord), readJson(ownerRecord)]);
    hold(approval.commit === reviewBase && approval.file === 'privacy.html' && approval.bytes === privacy.length &&
      approval.approved_sha256 === approvedPrivacySha && owner.retention?.public_privacy_sha256 === approvedPrivacySha &&
      sha(privacy) === approvedPrivacySha && privacy.equals(sourceBytes(reviewBase, 'privacy.html')),
    'recorded exact Privacy approval differs');
  }
  const files = {};
  const manifest = {};
  const bytes = new Map();
  const rawFiles = await filesUnder('dist');
  for (const path of rawFiles) {
    const name = path.slice('dist/'.length);
    const content = await readFile(path);
    hold(content.length <= 25 * 1024 * 1024, 'invalid asset size');
    if (name !== 'release.json') {
      const actual = name === '_headers'
        ? Buffer.from(content.toString().replace(/^  X-Neraium-Release: .*\n/m, ''))
        : content;
      hold(actual.equals(sourceBytes(head, name)), 'candidate differs from committed asset: ' + name);
    }
    files[name] = { sha256: sha(content), size: content.length };
    bytes.set(name, content);
    if (!['_headers', '_redirects'].includes(name)) {
      manifest['/' + name] = { hash: sha(content.toString('base64') + extname(name).slice(1)).slice(0, 32), size: content.length };
    }
  }
  return { files, manifest, bytes, sha256: fingerprint(files), release: JSON.parse(bytes.get('release.json')) };
}

export function verifyPolicy(liveHeaders, candidateHeaders, { preserveContact = false } = {}) {
  const security = new Set([
    'content-security-policy', 'cross-origin-opener-policy', 'permissions-policy', 'referrer-policy',
    'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'x-permitted-cross-domain-policies',
  ]);
  const parse = raw => raw.trim().split(/\n\s*\n/).map(block => {
    const [route, ...rules] = block.split('\n').map(line => line.trim());
    return { route, rules };
  });
  const isSecurityRule = rule => security.has(rule.replace(/^!\s+/, '').split(':', 1)[0].trim().toLowerCase());
  const before = parse(liveHeaders).map(({ route, rules }) => ({ route, rules: rules.filter(isSecurityRule) })).filter(x => x.rules.length);
  const after = parse(candidateHeaders).map(({ route, rules }) => ({ route, rules: rules.filter(isSecurityRule) })).filter(x => x.rules.length);
  hold(before[0]?.route === '/*', 'live static security baseline has unexpected overrides');
  const current = before[0].rules.find(rule => rule.startsWith('Content-Security-Policy:'));
  hold(current?.includes("frame-ancestors 'none';") && current.includes("script-src 'self';") &&
    !current.includes('frame-src') && !current.includes('https://challenges.cloudflare.com'), 'live Content Security Policy has drifted');
  const scoped = current
    .replace("frame-ancestors 'none';", "frame-ancestors 'none'; frame-src https://challenges.cloudflare.com;")
    .replace("script-src 'self';", "script-src 'self' https://challenges.cloudflare.com;");
  const standardRules = [before[0]];
  const scopedRules = [...standardRules, { route: '/contact', rules: ['! Content-Security-Policy', scoped] }];
  hold(isDeepStrictEqual(before, preserveContact ? scopedRules : standardRules), 'live static security baseline has unexpected overrides');
  hold(isDeepStrictEqual(after, scopedRules),
    'security policy differs outside the approved contact-page exception');
  const policy = line => line.slice('Content-Security-Policy: '.length);
  return { standard: policy(current), contact: policy(scoped) };
}

export function verifyApproval(plan, approval) {
  hold(approval?.schema === 'neraium.exact-asset-approval.v1' && approval.approved === true &&
    approval.commit === plan.head && approval.asset_sha256 === plan.asset_sha256 &&
    approval.plan_sha256 === plan.plan_sha256 && typeof approval.authorization_text === 'string' &&
    approval.authorization_text.includes(plan.asset_sha256), 'exact package authorization missing or mismatched');
}

function publicAsset(name) {
  if (name === 'index.html') return { path: '/', status: 200 };
  if (name === '404.html') return { path: '/release-verification/missing', status: 404 };
  return { path: '/' + name.replace(/\.html$/, ''), status: 200 };
}

async function readPublicAssets(assets, version) {
  const records = await Promise.all(Object.keys(assets.manifest).map(async name => {
    const { path, status: expectedStatus } = publicAsset(name.slice(1));
    const url = new URL(path, origin);
    if (version && ['/styles.css', '/scripts.js'].includes(name)) url.searchParams.set('v', assets.release.assetRevision);
    const response = await fetchPublic(url);
    const bytes = Buffer.from(await response.arrayBuffer());
    return { name: name.slice(1), path: url.pathname + url.search, expectedStatus, status: response.status, sha256: sha(bytes) };
  }));
  return records.sort((a, b) => a.name.localeCompare(b.name));
}

async function inspectVersionedModules(workerRoot, id, runtimeAssets) {
  const { modules, ...raw } = await request(workerRoot + '/' + id + '?include=modules,sourcemaps');
  const { id: _id, number, startup_time_ms, annotations, source, created_on, author_id, author_email, urls, ...config } = raw;
  hold(Array.isArray(modules) && modules.some(module => module.name === config.main_module), 'versioned Worker modules unavailable');
  const configFiles = { _headers: runtimeAssets.raw_headers, _redirects: runtimeAssets.raw_redirects };
  const hashes = [];
  for (const module of modules) {
    hold(typeof module.content_base64 === 'string' && module.content_base64.length > 0, 'versioned module bytes unavailable');
    const data = Buffer.from(module.content_base64, 'base64');
    if (Object.hasOwn(configFiles, module.name)) {
      hold(typeof configFiles[module.name] === 'string' && data.equals(Buffer.from(configFiles[module.name])),
        'versioned static controls differ from provider routing metadata');
    } else {
      hashes.push({ name: module.name, type: module.content_type, sha256: sha(data) });
    }
  }
  return { config, hashes: hashes.sort((a, b) => a.name.localeCompare(b.name)) };
}

async function verifyCandidate(workerRoot, baseline, previous, candidate, assets, candidateId) {
  const [oldContents, newContents] = await Promise.all([
    inspectVersionedModules(workerRoot, baseline.version_id, previous.resources.script_runtime.assets),
    inspectVersionedModules(workerRoot, candidateId, candidate.resources.script_runtime.assets),
  ]);
  hold(isDeepStrictEqual(oldContents, newContents), 'versioned Worker code or configuration changed');
  // The whole Worker envelope can have a different etag when its asset modules change.
  // All executable module bytes and their configuration were compared above.
  const normalized = structuredClone(candidate);
  normalized.resources.script.etag = previous.resources.script.etag;
  assertCandidate(previous, normalized, assets);
  return { ...newContents, baseline_etag: previous.resources.script.etag, candidate_etag: candidate.resources.script.etag };
}

async function prepare(path, releaseSchema = schema) {
  const head = revision();
  const preserveContact = releaseSchema === partnerLedSchema;
  const assets = await packageAssets(head, releaseSchema);
  const before = await capture();
  hold(before.state.latest_version_id === before.state.version_id, 'another Worker version is awaiting deployment');
  const liveAssets = before.version.resources.script_runtime.assets;
  const policies = verifyPolicy(liveAssets.raw_headers, assets.bytes.get('_headers').toString(), { preserveContact });
  if (preserveContact) {
    const withoutRelease = headers => headers.replace(/^  X-Neraium-Release: .*\n/m, '');
    hold(withoutRelease(liveAssets.raw_headers) === withoutRelease(assets.bytes.get('_headers').toString()) &&
      liveAssets.raw_redirects === assets.bytes.get('_redirects').toString(), 'live header or redirect controls differ');
  }
  const rollbackHome = await fetchPublic('/');
  const rollbackHomeSha = sha(Buffer.from(await rollbackHome.arrayBuffer()));
  hold(rollbackHome.ok && rollbackHome.headers.get('content-security-policy') === policies.standard, 'serving security baseline differs');
  const beforeAssets = await readPublicAssets(assets);
  const contactBaseline = preserveContact ? policies.contact : policies.standard;
  hold((await fetchPublic('/contact')).headers.get('content-security-policy') === contactBaseline, 'serving contact policy differs');
  const accountPath = await account();
  const workerRoot = accountPath + '/workers/website/versions';
  await inspectVersionedModules(workerRoot, before.state.version_id, liveAssets);
  assertUnchanged(before.state, (await capture()).state);
  const plan = {
    schema: releaseSchema, head, prepared_at: new Date().toISOString(), baseline: before.state,
    rollback_version: before.state.version_id, rollback_home_sha256: rollbackHomeSha,
    asset_sha256: assets.sha256, release: assets.release, files: assets.files, public_baseline: beforeAssets, policies,
    asset_controls_before: fingerprint({ headers: liveAssets.raw_headers, redirects: liveAssets.raw_redirects }),
  };
  plan.plan_sha256 = fingerprint(plan);
  await mkdir(dirname(path), { recursive: true });
  await writeJson(path, plan, true);
  console.log(JSON.stringify({ head, asset_sha256: plan.asset_sha256, plan_sha256: plan.plan_sha256, rollback_version: plan.rollback_version, files: Object.keys(plan.files).length }));
}

async function readPlan(path) {
  const { plan_sha256, ...plan } = await readJson(path);
  hold([schema, partnerLedSchema].includes(plan.schema) && plan.head === revision() && fingerprint(plan) === plan_sha256, 'plan differs from the reviewed candidate');
  return { ...plan, plan_sha256 };
}

async function context(path, { checkApproval = true } = {}) {
  const plan = await readPlan(path);
  if (checkApproval) {
    const approval = await readJson(path + '.approval.json').catch(() => null);
    verifyApproval(plan, approval);
  }
  const assets = await packageAssets(plan.head, plan.schema);
  hold(assets.sha256 === plan.asset_sha256 && isDeepStrictEqual(assets.files, plan.files), 'approved package bytes differ');
  const accountPath = await account();
  return {
    plan, assets, receiptPath: path + '.deployment.json',
    workerRoot: accountPath + '/workers/website/versions',
    apiRoot: accountPath + '/scripts/website',
  };
}

async function upload(path) {
  const { plan, assets, receiptPath, apiRoot } = await context(path);
  let before = await capture();
  assertUnchanged(plan.baseline, before.state);
  const liveAssets = before.version.resources.script_runtime.assets;
  hold(plan.asset_controls_before === fingerprint({ headers: liveAssets.raw_headers, redirects: liveAssets.raw_redirects }), 'live asset controls drifted');
  const preserveContact = plan.schema === partnerLedSchema;
  hold(isDeepStrictEqual(plan.policies, verifyPolicy(liveAssets.raw_headers, assets.bytes.get('_headers').toString(), { preserveContact })), 'approved CSP differs');
  const receipt = { head: plan.head, asset_sha256: plan.asset_sha256, plan_sha256: plan.plan_sha256, rollback_version: plan.rollback_version, status: 'upload-starting' };
  await writeJson(receiptPath, receipt, true);
  const jwt = await uploadAssets(assets);
  before = await capture();
  assertUnchanged(plan.baseline, before.state);
  const version = await request(apiRoot + '/versions?bindings_inherit=strict', { method: 'POST', body: versionForm(before, assets, jwt) });
  hold(typeof version.id === 'string' && version.id.length > 0, 'uploaded version identity absent');
  await writeJson(receiptPath, { ...receipt, version_id: version.id, status: 'uploaded-not-deployed' });
}

async function getReceipt(receiptPath, plan) {
  const receipt = await readJson(receiptPath);
  hold(receipt.plan_sha256 === plan.plan_sha256 && receipt.asset_sha256 === plan.asset_sha256 && receipt.head === plan.head &&
    receipt.rollback_version === plan.rollback_version && receipt.version_id, 'receipt does not identify the approved candidate');
  return receipt;
}

const deployVersion = (apiRoot, id) => request(apiRoot + '/deployments', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ strategy: 'percentage', versions: [{ version_id: id, percentage: 100 }] }),
});

async function promote(path) {
  const { plan, assets, receiptPath, workerRoot, apiRoot } = await context(path);
  const receipt = await getReceipt(receiptPath, plan);
  hold(receipt.status === 'uploaded-not-deployed', 'receipt does not identify a pending upload');
  const before = await capture();
  assertUnchanged(plan.baseline, before.state, { latest: receipt.version_id });
  const candidate = await request(apiRoot + '/versions/' + receipt.version_id);
  const attestation = await verifyCandidate(workerRoot, plan.baseline, before.version, candidate, assets, receipt.version_id);
  assertUnchanged(plan.baseline, (await capture()).state, { latest: receipt.version_id });
  await writeJson(receiptPath, { ...receipt, status: 'promotion-starting', attestation });
  const deployment = await deployVersion(apiRoot, receipt.version_id);
  await writeJson(receiptPath, { ...receipt, status: 'deployed-checking', deployment_id: deployment.id, attestation });
}

function assertServing(plan, receipt, state) {
  hold(state.version_id === receipt.version_id && state.latest_version_id === receipt.version_id &&
    (!receipt.deployment_id || state.deployment_id === receipt.deployment_id) &&
    state.code_sha256 === plan.baseline.code_sha256 && state.settings_sha256 === plan.baseline.settings_sha256 &&
    state.infrastructure_sha256 === plan.baseline.infrastructure_sha256 &&
    isDeepStrictEqual(state.asset_routing, plan.baseline.asset_routing), 'serving version or preserved controls differ');
}

async function verify(path) {
  const { plan, assets, receiptPath, workerRoot, apiRoot } = await context(path);
  const receipt = await getReceipt(receiptPath, plan);
  hold(['deployed-checking', 'verified'].includes(receipt.status), 'deployment receipt is not ready for public verification');
  const live = await capture();
  assertServing(plan, receipt, live.state);
  const previous = await request(apiRoot + '/versions/' + plan.rollback_version);
  hold(fingerprint(controls(previous)) === plan.baseline.controls_sha256, 'rollback controls differ');
  const attestation = await verifyCandidate(workerRoot, plan.baseline, previous, live.version, assets, receipt.version_id);
  hold(isDeepStrictEqual(attestation, receipt.attestation), 'serving version differs from candidate attestation');
  const results = await readPublicAssets(assets, receipt.version_id);
  for (const result of results) {
    // Cloudflare adds a managed prefix to the served robots document.
    const expected = result.name === 'robots.txt'
      ? plan.public_baseline.find(entry => entry.name === result.name).sha256
      : plan.files[result.name].sha256;
    hold(result.status === result.expectedStatus && result.sha256 === expected, 'public asset integrity differs: ' + result.path);
  }
  const paths = ['/', '/contact', '/platform', '/applications', '/methodology', '/pricing', '/security', '/company', '/privacy', '/release-verification/missing'];
  for (const route of paths) {
    const response = await fetchPublic(route);
    const policy = route === '/contact' ? plan.policies.contact : plan.policies.standard;
    hold(response.headers.get('content-security-policy') === policy, 'serving security policy differs on ' + route);
  }
  await writeJson(receiptPath, { ...receipt, status: 'verified', verified_at: new Date().toISOString(), publicAssets: results });
}

async function rollback(path) {
  const { plan, assets, receiptPath, workerRoot, apiRoot } = await context(path, { checkApproval: false });
  const receipt = await getReceipt(receiptPath, plan);
  hold(['promotion-starting', 'deployed-checking', 'verified'].includes(receipt.status), 'receipt cannot identify an active candidate');
  const current = await capture({ requireContact: false });
  assertServing(plan, receipt, current.state);
  const previous = await request(apiRoot + '/versions/' + plan.rollback_version);
  hold(fingerprint(controls(previous)) === plan.baseline.controls_sha256, 'rollback controls differ');
  await verifyCandidate(workerRoot, plan.baseline, previous, current.version, assets, receipt.version_id);
  const deployment = await deployVersion(apiRoot, plan.rollback_version);
  const restored = await capture();
  const home = await fetchPublic('/');
  hold(restored.state.deployment_id === deployment.id && restored.state.version_id === plan.rollback_version &&
    restored.state.code_sha256 === plan.baseline.code_sha256 && restored.state.controls_sha256 === plan.baseline.controls_sha256 &&
    restored.state.settings_sha256 === plan.baseline.settings_sha256 && restored.state.infrastructure_sha256 === plan.baseline.infrastructure_sha256 &&
    home.ok && sha(Buffer.from(await home.arrayBuffer())) === plan.rollback_home_sha256 &&
    home.headers.get('content-security-policy') === plan.policies.standard, 'rollback verification failed');
  await writeJson(receiptPath, { ...receipt, status: 'rolled-back', rollback_deployment_id: deployment.id, rolled_back_at: new Date().toISOString() });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [command, path, ...extra] = process.argv.slice(2);
    const commands = { prepare, 'prepare-partner-led': file => prepare(file, partnerLedSchema), upload, promote, verify, rollback };
    hold(path && !extra.length && Object.hasOwn(commands, command), 'usage: deploy-customer-site.mjs prepare|prepare-partner-led|upload|promote|verify|rollback PLAN');
    await commands[command](path);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
