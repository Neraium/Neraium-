import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyApproval, verifyPolicy } from '../scripts/deploy-customer-site.mjs';

const standard = "default-src 'self'; frame-ancestors 'none'; script-src 'self'; upgrade-insecure-requests";
const scoped = "default-src 'self'; frame-ancestors 'none'; frame-src https://challenges.cloudflare.com; script-src 'self' https://challenges.cloudflare.com; upgrade-insecure-requests";
const live = `/*
  Content-Security-Policy: ${standard}
  X-Frame-Options: DENY
`;
const candidate = live + `
/contact
  ! Content-Security-Policy
  Content-Security-Policy: ${scoped}
`;

test('customer asset release holds unless the live security policy is preserved outside the exact contact allowance', () => {
  assert.deepEqual(verifyPolicy(live, candidate), { standard, contact: scoped });
  for (const changed of [
    candidate.replace('/contact', '/contact*'),
    candidate.replace(standard, scoped),
    candidate.replace('DENY', 'SAMEORIGIN'),
    candidate.replace("script-src 'self' https://challenges.cloudflare.com", "script-src 'self' https://challenges.cloudflare.com https://example.org"),
    candidate + '\n/privacy\n  x-frame-options: SAMEORIGIN\n',
  ]) {
    assert.throws(() => verifyPolicy(live, changed), /security policy differs/);
  }
});

test('customer asset release requires approval of the exact commit, manifest and plan', () => {
  const plan = { head: 'a'.repeat(40), asset_sha256: 'b'.repeat(64), plan_sha256: 'c'.repeat(64) };
  const approval = {
    schema: 'neraium.exact-asset-approval.v1',
    approved: true,
    commit: plan.head,
    asset_sha256: plan.asset_sha256,
    plan_sha256: plan.plan_sha256,
    authorization_text: 'Approved exact release ' + plan.asset_sha256,
  };
  assert.doesNotThrow(() => verifyApproval(plan, approval));
  for (const key of Object.keys(approval)) {
    assert.throws(() => verifyApproval(plan, { ...approval, [key]: undefined }), /authorization missing or mismatched/);
  }
});

test('partner-led asset release requires the already-serving contact exception and holds on drift', () => {
  const preserve = { preserveContact: true };
  assert.deepEqual(verifyPolicy(candidate, candidate, preserve), { standard, contact: scoped });
  assert.throws(() => verifyPolicy(live, candidate, preserve), /unexpected overrides/);
  assert.throws(() => verifyPolicy(candidate.replace('/contact', '/contact*'), candidate, preserve), /unexpected overrides/);
  assert.throws(() => verifyPolicy(candidate, candidate.replace('DENY', 'SAMEORIGIN'), preserve), /security policy differs/);
});
