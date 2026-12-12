import { expect, test } from '@playwright/test';

test('partner CTA reaches the intake form and prepares an email when online intake is unavailable', async ({ page, request }) => {
  const posts: string[] = [];
  page.on('request', request => { if (request.method() === 'POST') posts.push(request.url()); });
  const availability = await request.get('/api/contact-config');
  expect(await availability.json()).toEqual({ enabled: false });
  expect((await request.post('/api/contact', { data: {} })).status()).toBe(503);

  await page.goto('/');
  await page.locator('.hero').getByRole('link', { name: 'Discuss a Partnership' }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.locator('.header-action')).toHaveAttribute('aria-current', 'page');
  const submit = page.locator('#contact-form button[type="submit"]');
  await expect(submit).toHaveText('Prepare email draft');
  await expect(page.locator('#contact-challenge')).toBeHidden();

  await page.locator('#name').fill('Alex Morgan');
  await page.locator('#email').fill('alex@example.com');
  await page.locator('#organization').fill('Example Facilities');
  await page.getByLabel('Your role').selectOption('Specialized subcontractor');
  await page.locator('#facility').fill('Hospitality, resort');
  await page.locator('#system').fill('Central cooling plant');
  await page.locator('#signals').fill('Flow & pressure');
  await page.locator('#source').fill('Historian');
  await submit.click();

  await expect(page.locator('#form-feedback')).toContainText('Your details have not been sent');
  const draft = page.getByRole('link', { name: 'Open email draft' });
  const url = new URL((await draft.getAttribute('href'))!);
  expect(url.protocol).toBe('mailto:');
  expect(url.pathname).toBe('craig@neraium.com');
  expect(url.searchParams.get('subject')).toBe('Neraium Partner Inquiry');
  const body = url.searchParams.get('body');
  for (const text of ['Name: Alex Morgan', 'Work email: alex@example.com', 'Role: Specialized subcontractor', 'Industry and facility type: Hospitality, resort',
    'Service or system of interest: Central cooling plant', 'Available signals: Flow & pressure', 'Data source: Historian']) {
    expect(body).toContain(text);
  }
  expect(posts).toEqual([]);
  await page.locator('#system').fill('Air supply');
  await expect(draft).toBeHidden();
});

test('a facility operator can discuss a tier without supplying operational data', async ({ page }) => {
  await page.goto('/pricing');
  await page.getByRole('link', { name: 'Discuss Advanced' }).click();
  await expect(page).toHaveURL(/\/contact\?tier=advanced$/);
  await expect(page.getByLabel('Pricing tier of interest')).toHaveValue('Advanced');
  await page.getByLabel('Name', { exact: true }).fill('Alex Morgan');
  await page.getByLabel('Work email').fill('alex@example.com');
  await page.getByLabel('Organization').fill('Example Facilities');
  await page.getByLabel('Your role').selectOption('Facility operator');
  await page.getByLabel('Industry and facility type').fill('Manufacturing, plant');
  await page.getByLabel('Service or system of interest').fill('Compressed air');
  await page.getByRole('button', { name: 'Prepare email draft' }).click();
  const link = new URL((await page.getByRole('link', { name: 'Open email draft' }).getAttribute('href'))!);
  expect(link.searchParams.get('body')).toContain('Pricing tier: Advanced');
  expect(link.searchParams.get('body')).toContain('Role: Facility operator');
  expect(link.searchParams.get('body')).not.toContain('Available signals:');
});

test('the direct email path works without JavaScript', async ({ browser, baseURL }, testInfo) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  try {
    await page.goto('/contact');
    await expect(page.getByRole('link', { name: 'Email Neraium directly.' })).toHaveAttribute('href', /^mailto:craig@neraium.com/);
    await expect(page.getByRole('link', { name: 'Pricing', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send inquiry' })).toBeDisabled();
  } finally {
    await page.close();
  }
});
