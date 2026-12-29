# Website polish audit

Findings: strong hero concept, but lead overloaded; evaluation CTA was tertiary despite being main conversion; em dashes violated house rule; mobile CTA/boundary wrapping needed hardening; CSS 69.5KB and assets 7.3MB need ongoing budget; logo SVG 120KB should be optimized; large unused JPG/PNG assets should be pruned from dist; accessibility basics present (skip link, focus-visible, reduced motion, aria labels) but needs live keyboard/contrast/Lighthouse verification.

Changes in this branch: shorter hero lead, evaluation primary CTA, partners secondary, demo text link, em dash removal across HTML, 48px buttons, mobile full-width CTAs, balanced headings.

Deploy verification plan: build dist, download current website Worker module and settings, preserve Zoho/Turnstile bindings and secret bindings, deploy via deploy_website.py only, verify homepage/contact form/Turnstile, headers, mobile 390px, desktop, Lighthouse, rollback to prior deployment if form breaks.
