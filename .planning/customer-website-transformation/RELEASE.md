# Neraium customer website release preparation

Branch `codex/customer-website-transformation` uses the safeguarded website checkout at `a8999050a538e6b7d43408ba73782933782e1fd5`. The serving copy corresponded to the rewrite on divergent `origin/main` at `95f76bc27f92f50674aca9f264954fbf1d044ca1`. That branch lacks the contact Worker and release safeguards present here. Reconcile these lines of development in a reviewed integration before changing the default branch or its release workflow.

The site includes the original interactive system model, nine indexable routes, the custom 404, a consolidated navigation and pricing route, and permanent redirects for retired routes. Public assets are explicitly allowlisted. Old graphics and source records remain in repository history or outside the public output.

The form sends the customer's industry and facility through the existing `facility` field and combines the system, generic signal descriptions, data source, and optional price tier in the existing bounded inquiry message. The backend, Turnstile action, provider, secrets, rate limit, production Worker configuration, and deployment commands are unchanged. The browser only reports acceptance after a positive backend response. Local tests cover acceptance, rejection, expiration, fallback and draft review. Public production GETs verified that the contact configuration is enabled and the demo and app destinations respond. No live message was submitted or authenticated customer session exercised.

The claims review used the guarded website source, the App deployment documentation, and the ARI and EVP qualification records. The site describes scoped evaluation availability, the state of ARI and EVP qualification, and guided installation. Automated risk classification and tier-specific qualification are planned. Customer-controlled encrypted retention is a design objective with options to confirm for each environment. Insurers decide whether to recognize evidence or adjust premiums.

## Candidate and verification

- Release ID `neraium-b080a40691fe8570`.
- Static archive `artifacts/customer-website-transformation/neraium-b080a40691fe8570.tar.gz`, 235,089 bytes, SHA-256 `8eb57d6fda053dbaa41b204fc0116f96e54007f4f5294b927610caee7f3f6cdb`. Regenerate from `npm run build` using sorted tar entries if needed. The archive is workspace-local. It contains only `dist`.
- Static build, byte-for-byte reuse validation, public writing, syntax, 39 static checks, 36 Worker contact tests, Wrangler production dry run, and runtime-dependency audit passed.
- Playwright passed 234 checks across nine viewport sizes from 320px to 1920px. The additional browser review covered nine routes at 390px and 1440px in Chromium, Firefox and WebKit. Axe reported zero violations across 18 route/viewport checks. Lighthouse mobile recorded 100 performance, 100 accessibility, 100 best practices and 100 SEO on the homepage. Screenshots and raw reports are in this workspace directory.
- The complete Node suite passed 110 of 111 tests. The only failure is the existing isolated verifier's exact approved Privacy identity check. `npm run config:check` likewise held on the changed disclosure. Historical approvals and guards remain intact.

## Release prerequisites

1. Review and record approval for the exact revised `privacy.html`, SHA-256 `12241732e4da2438b44a95d3a35147a3daaca976f65221bcc2f6d5500bf65b06`. The update keeps the approved delivery and retention commitments and discloses the revised inquiry fields. The existing approval covers a prior file.
2. Record approval of this exact asset candidate using the established assets-only release process. The historical `deploy-static-assets.mjs` gate is pinned to a prior approved source and build. Any candidate-specific approval update must retain exact live Worker code and binding inheritance and verify routing equivalence, including the new consolidated redirects. A Wrangler dry run establishes package validity only. The local dry-run bundle differs from the live, inspected module and must not replace it through an assets-only release.
3. Re-capture the live settings, routes, current/latest version and Worker module hashes immediately before a future release. Reconcile any drift before uploading. Validate the candidate version, including unchanged Worker modules, nonasset bindings, secrets, runtime configuration and routing, before assigning it traffic. Verify candidate route hashes, redirects and contact configuration after release. A real end-to-end intake check requires an authorized controlled inquiry and mailbox confirmation.

## Rollback target

The [read-only Cloudflare record](production-baseline.json) confirms that deployment `cd929c56-3c0a-4ab9-ab52-1aea5a274a4d` currently serves version `f752ca3d-178a-4a33-9153-e440c97d84f3` at 100%. Cloudflare returned that exact version as both present and latest. The record includes the live Worker module fingerprint, controls fingerprint, and public endpoint checks.

For a future approved assets-only rollout, save the revalidated pre-release version ID and use the guarded rollback procedure from the resulting release receipt. The procedure restores 100% traffic to that version, after checking for intervening deployments or control changes. Confirm the restored deployment ID and version, compare public route responses against the baseline, and confirm contact remains enabled. No rollback was exercised because there was no production deployment. [Cloudflare Workers rollback documentation](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
