import { expect, test, type Page } from '@playwright/test';

const publicPages = [
  ['/', /Intelligence\s*Without\s*Boundaries/],
  ['/platform', /Understand how your systems behave/],
  ['/applications', /One platform for physical systems/],
  ['/methodology', /From operational signals to qualified findings/],
  ['/pricing', /One intelligence platform. Clear pricing/],
  ['/security', /Operational independence. Evidence you can verify/],
  ['/company', /Intelligence Without Boundaries/],
  ['/contact', /Work with Neraium/],
  ['/privacy', /Privacy/],
] as const;

const navLinks = ['Platform', 'Applications', 'How It Works', 'Pricing', 'Security & Evidence', 'Company'];

for (const [route, heading] of publicPages) {
  test(`${route} renders with accessible landmarks, metadata, and a responsive layout`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    expect((await page.goto(route))?.ok()).toBe(true);
    await expect(page).toHaveTitle(/Neraium/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(heading);
    for (const role of ['banner', 'main', 'contentinfo'] as const) await expect(page.getByRole(role)).toBeVisible();
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://neraium.com' + route);

    for (const image of await page.locator('img').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect(image).toHaveAttribute('alt', /\S/);
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(fits).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('navigation exposes the customer paths and supports keyboard users', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page.locator('.header-action')).toHaveText('Partner Inquiry');
  await expect(page.locator('.header-action')).toHaveAttribute('href', '/contact');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  const mobile = await toggle.isVisible();
  if (mobile) {
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(nav.getByRole('link', { name: 'Platform' })).toBeFocused();
    await expect(page.getByRole('main', { includeHidden: true })).toHaveAttribute('inert', '');
  }
  for (const name of navLinks) await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
  const access = mobile ? nav : page.getByRole('banner');
  await expect(access.getByRole('link', { name: 'Sample Data Demo' })).toHaveAttribute('href', 'https://demo.neraium.com/');
  await expect(access.getByRole('link', { name: 'Customer Sign In' })).toHaveAttribute('href', 'https://app.neraium.com/');
  if (mobile) {
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(nav).toBeHidden();
    await expect(page.getByRole('main')).not.toHaveAttribute('inert', '');
  }
});

test('the system model reveals a different investigation for each relationship', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const model = page.locator('[data-system-map]');
  const canvas = model.locator('canvas');
  await expect(model.getByRole('button', { name: 'Water' })).toHaveAttribute('aria-pressed', 'true');
  const first = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  for (const [label, finding] of [
    ['Power', 'Higher demand at comparable load'], ['Cooling', 'Less cooling at comparable flow'],
    ['Production', 'Cooling behavior shifts with production'],
  ]) {
    const button = model.getByRole('button', { name: label });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(model.locator('[aria-pressed="true"]')).toHaveCount(1);
    await expect(model.locator('figcaption')).toContainText(finding);
  }
  const latest = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  expect(latest).not.toEqual(first);
  expect(await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toEqual(latest);
});

test('Cloudflare preview preserves legacy links, redirects, and security headers', async ({ page, request }) => {
  for (const [source, target] of [
    ['/index.html', '/'], ['/application.html', '/applications'], ['/hospitality', '/applications'],
    ['/water-wastewater', '/applications'], ['/infrastructure', '/applications'], ['/pilot', '/pricing'],
    ['/operator-brief', '/methodology'], ['/evidence', '/security#evidence-status'],
    ['/sample-finding-pack.pdf', '/security#evidence-status'],
  ]) {
    const response = await request.get(source, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toBe(target);
  }
  const response = await page.goto('/missing/nested');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Let’s get you back on track.');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  const headers = (await request.get('/')).headers();
  const policy = headers['content-security-policy'];
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toContain('https://challenges.cloudflare.com');
  const evaluationPolicy = (await request.get('/contact?tier=essential')).headers()['content-security-policy'];
  expect(evaluationPolicy).toBe(policy
    .replace("frame-ancestors 'none';", "frame-ancestors 'none'; frame-src https://challenges.cloudflare.com;")
    .replace("script-src 'self';", "script-src 'self' https://challenges.cloudflare.com;"));
  for (const route of ['/platform', '/pricing', '/privacy', '/missing/nested']) {
    expect((await request.get(route)).headers()['content-security-policy']).toBe(policy);
  }
  expect(headers['strict-transport-security']).toContain('includeSubDomains');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  const release = await (await request.get('/release.json')).json();
  expect(headers['x-neraium-release']).toBe(release.version);
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/styles.css?v=' + release.assetRevision);
  expect((await request.get('/assets/images/neraium-intelligence-social.png')).ok()).toBe(true);
  expect((await request.get('/assets/images/diagram-threshold-vs-relationships.jpg')).status()).toBe(404);
});

async function fillInquiry(page: Page) {
  await page.locator('#name').fill('Alex Morgan');
  await page.locator('#email').fill('alex@example.com');
  await page.locator('#organization').fill('Example Facilities');
  await page.getByLabel('Your role').selectOption('Service firm');
  await page.locator('#facility').fill('Hospitality, central plant');
  await page.locator('#system').fill('Chilled-water loop');
}
async function mockOnlineIntake(page: Page) {
  await page.route('**/api/contact-config', route => route.fulfill({ json: { enabled: true, siteKey: 'test-site-key' } }));
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', route => route.fulfill({ contentType: 'application/javascript', body: 'window.turnstile = { render: (element, options) => { window.testChallenge = options; return 1; }, reset: () => {} };' }));
  await page.goto('/contact');
  await expect(page.locator('#contact-form button[type="submit"]')).toHaveText('Send inquiry');
  await page.waitForFunction(() => Boolean((window as any).testChallenge));
}
test('online intake requires a challenge and reports accepted email delivery only after server acknowledgement', async ({ page }) => {
  let posts = 0;
  await page.route('**/api/contact', route => {
    posts += 1;
    expect(route.request().postDataJSON()).toEqual({
      name: 'Alex Morgan', email: 'alex@example.com', organization: 'Example Facilities',
      role: 'Service firm', facility: 'Hospitality, central plant',
      'review-question': 'Service or system of interest: Chilled-water loop\nAvailable signals: Flow & power\nData source: Historian',
      website: '', token: 'test-token',
    });
    return route.fulfill({ json: { accepted: true } });
  });
  await mockOnlineIntake(page); await fillInquiry(page);
  await page.locator('#signals').fill('Flow & power');
  await page.locator('#source').fill('Historian');
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#form-feedback')).toContainText('complete the security verification');
  expect(posts).toBe(0);
  await page.evaluate(() => (window as any).testChallenge.callback('test-token'));
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#form-feedback')).toContainText('accepted for email delivery');
  expect(posts).toBe(1); await expect(page.locator('#name')).toHaveValue('');
});
test('online intake preserves entered details and never shows success after provider failure', async ({ page }) => {
  let posts = 0;
  await page.route('**/api/contact', route => { posts++; return route.fulfill({ status: 502, json: { error: 'Delivery unavailable' } }); });
  await mockOnlineIntake(page); await fillInquiry(page);
  await page.evaluate(() => (window as any).testChallenge.callback('test-token'));
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#form-feedback')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#form-feedback')).toContainText('could not be confirmed');
  await expect(page.locator('#name')).toHaveValue('Alex Morgan');
  const button = page.locator('#contact-form button[type="submit"]');
  await expect(button).toHaveText('Prepare email draft');
  await button.click();
  await expect(page.locator('#form-feedback')).toHaveAttribute('data-state', 'ready');
  const draft = page.getByRole('link', { name: 'Open email draft' });
  expect(new URL((await draft.getAttribute('href'))!).searchParams.get('body')).toContain('Work email: alex@example.com');
  expect(posts).toBe(1);
});

test('online intake diagnoses malformed response handling without losing inquiry fields', async ({ page }) => {
  const diagnostics: Record<string, unknown>[] = [];
  page.on('console', message => {
    try {
      const entry = JSON.parse(message.text());
      if (entry.event === 'contact_frontend_diagnostic') diagnostics.push(entry);
    } catch { /* Ignore ordinary browser console output. */ }
  });
  await page.route('**/api/contact', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{' }));
  await mockOnlineIntake(page); await fillInquiry(page);
  await page.evaluate(() => (window as any).testChallenge.callback('test-token'));
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#form-feedback')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#form-feedback')).toContainText('delivery response could not be read');
  await expect(page.locator('#name')).toHaveValue('Alex Morgan');
  await expect(page.locator('#contact-form button[type="submit"]')).toHaveText('Prepare email draft');
  expect(diagnostics).toHaveLength(1);
  expect(diagnostics[0]).toMatchObject({ event: 'contact_frontend_diagnostic', stage: 'response_decode', category: 'invalid_json', responseStatus: 200 });
  expect(diagnostics[0].diagnosticId).toMatch(/^[0-9a-f-]{36}$/);
});
for (const [status, json, message] of [
  [200, { accepted: 'true' }, 'could not be confirmed'],
  [429, { error: 'Rate limited' }, 'wait a minute'],
  [503, { error: 'Unavailable' }, 'Online submission is unavailable'],
] as const) {
  test(`online intake preserves details after ${status} without acceptance`, async ({ page }) => {
    await page.route('**/api/contact', route => route.fulfill({ status, json }));
    await mockOnlineIntake(page); await fillInquiry(page);
    await page.evaluate(() => (window as any).testChallenge.callback('test-token'));
    await page.locator('#contact-form button[type="submit"]').click();
    await expect(page.locator('#form-feedback')).toHaveAttribute('data-state', 'error');
    await expect(page.locator('#form-feedback')).toContainText(message);
    await expect(page.locator('#email')).toHaveValue('alex@example.com');
    await expect(page.locator('#contact-form button[type="submit"]')).toBeEnabled();
  });
}
test('online intake retains the privacy link and blocks expired challenges', async ({ page }) => {
  let posts = 0;
  page.on('request', request => { if (request.method() === 'POST') posts++; });
  await mockOnlineIntake(page); await fillInquiry(page);
  await expect(page.locator('#form-transparency a')).toHaveAttribute('href', '/privacy');
  await page.evaluate(() => {
    (window as any).testChallenge.callback('test-token');
    (window as any).testChallenge['expired-callback']();
  });
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#form-feedback')).toContainText('complete the security verification');
  await expect(page.locator('#name')).toHaveValue('Alex Morgan');
  expect(posts).toBe(0);
  const compact = await page.locator('#contact-challenge').evaluate(element => element.clientWidth < 300);
  expect(await page.evaluate(() => (window as any).testChallenge.size)).toBe(compact ? 'compact' : 'flexible');
});
test('failed configuration lookup permits only a user-opened email draft', async ({ page }) => {
  await page.route('**/api/contact-config', route => route.abort());
  let posts = 0;
  page.on('request', request => { if (request.method() === 'POST') posts++; });
  await page.goto('/contact'); await fillInquiry(page);
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#form-feedback')).toContainText('Your details have not been sent');
  await expect(page.locator('#form-feedback')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#name')).toHaveValue('Alex Morgan');
  await expect(page.getByRole('link', { name: 'Open email draft' })).toHaveAttribute('href', /^mailto:craig@neraium.com/);
  expect(posts).toBe(0);
});
for (const status of [200, 502]) {
  test(`online intake exits busy state if challenge reset throws after ${status}`, async ({ page }) => {
    await page.route('**/api/contact', route => route.fulfill({ status, json: status === 200 ? { accepted: true } : { error: 'Unavailable' } }));
    await mockOnlineIntake(page); await fillInquiry(page);
    await page.evaluate(() => {
      (window as any).turnstile.reset = () => { throw Error('Reset failed'); };
      (window as any).testChallenge.callback('test-token');
    });
    await page.locator('#contact-form button[type="submit"]').click();
    await expect(page.locator('#contact-form')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#contact-form button[type="submit"]')).toBeEnabled();
    await expect(page.locator('#form-feedback')).toHaveAttribute('data-state', status === 200 ? 'success' : 'error');
    await expect(page.locator('#name')).toHaveValue(status === 200 ? '' : 'Alex Morgan');
    await expect(page.locator('#form-feedback')).toContainText(status === 200 ? 'accepted for email delivery' : 'Your details are preserved');
  });
}
test('online intake reports a challenge initialization failure without sending', async ({ page }) => {
  await page.route('**/api/contact-config', route => route.fulfill({ json: { enabled: true, siteKey: 'test-site-key' } }));
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', route => route.fulfill({ contentType: 'application/javascript', body: 'window.turnstile = { render: () => { throw Error("Initialization failed"); } };' }));
  let posts = 0;
  page.on('request', request => { if (request.method() === 'POST') posts++; });
  await page.goto('/contact');
  await expect(page.locator('#form-feedback')).toContainText('Security verification could not start');
  await expect(page.locator('#contact-form button[type="submit"]')).toHaveText('Prepare email draft');
  await fillInquiry(page);
  await page.locator('#contact-form button[type="submit"]').click();
  await expect(page.locator('#name')).toHaveValue('Alex Morgan');
  expect(posts).toBe(0);
});
