import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:4300/api/v1';
const pearl = 'http://pearl-dental.localhost:3300';
const cityCare = 'http://city-care.localhost:3300';

test.use({ actionTimeout: 15_000 });

/** Whether the page has the styles that belong to the Pearl Dental design. */
const hasPearlStyles = (page) =>
  page.evaluate(() =>
    [...document.styleSheets].some((sheet) =>
      [...sheet.cssRules].some(({ cssText }) => cssText.includes('.necklace')),
    ),
  );

test('a custom site has its own design, also without scripts', async ({
  browser,
  page: other,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    expect((await page.goto(pearl)).status()).toBe(200);
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toHaveText('Dental care in Baner and Wakad');
    // The styles came with the page, not from a script.
    await expect(title).toHaveCSS('font-weight', '800');
    await expect(page.getByText('is not a real clinic')).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute(
      'content',
      /noindex/,
    );

    // Each reason opens the treatment that answers it, one at a time.
    const answer = (text) =>
      page.getByRole('group').getByText(text).filter({ visible: true });
    await expect(answer('₹300')).toBeVisible();
    await page.getByText('Stains or hard deposits').click();
    await expect(answer('₹1,500')).toBeVisible();
    await expect(answer('₹300')).toHaveCount(0);

    await page.getByRole('link', { name: 'मराठी' }).click();
    await expect(page).toHaveURL(`${pearl}/mr`);
    await expect(title).toHaveText('बाणेर आणि वाकडमध्ये दातांची काळजी');
    await page.goto(`${pearl}/doctors/dr-riya-das`);
    await expect(title).toHaveText('Dr. Riya Das');
    // Search engines get no list of the pages of a demo.
    expect((await page.goto(`${pearl}/sitemap.xml`)).status()).toBe(404);
  } finally {
    await context.close();
  }

  // Next.js needs scripts to show a missing page.
  expect((await other.goto(`${pearl}/no-such-page`)).status()).toBe(404);
  await expect(other.getByRole('heading', { level: 1 })).toHaveText(
    'Page not found',
  );
  expect(await hasPearlStyles(other)).toBe(true);

  // Visitors of other clinics don't download this design.
  await other.goto(cityCare);
  expect(await hasPearlStyles(other)).toBe(false);
  await expect(other.locator('html')).toHaveAttribute('data-design', 'sunrise');
});

test('the operator connects a custom design and the clinic publishes it', async ({
  page: operator,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const send = async (page, method, path, data) => {
    const response = await page.request.fetch(`${api}/${path}`, {
      method,
      data,
      headers: { Origin: baseURL },
    });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
    return response.text().then((body) => body && JSON.parse(body));
  };
  const clinicContext = await browser.newContext({ baseURL });
  const visitorContext = await browser.newContext({ reducedMotion: 'reduce' });
  const clinic = await clinicContext.newPage();
  const visitor = await visitorContext.newPage();
  const design = visitor.locator('html');
  try {
    await send(operator, 'POST', 'auth/login', {
      email: env.SEED_ADMIN_EMAIL.trim(),
      password: env.SEED_ADMIN_PASSWORD,
    });
    await send(clinic, 'POST', 'auth/login', {
      email: 'pearl.owner@qms-demo.test',
      password: env.SEED_DEMO_PASSWORD,
    });
    const { items } = await send(
      operator,
      'GET',
      'admin/organizations?search=Pearl+Dental',
    );
    const { id } = items[0];

    // Taking the design away shows the basic one at once.
    await operator.goto(`/admin/organizations/${id}`);
    const choose = async (name) => {
      await operator.getByRole('button', { name: 'Custom design' }).click();
      const dialog = operator.getByRole('dialog');
      await dialog.getByLabel('Custom design').selectOption({ label: name });
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(dialog).toHaveCount(0);
    };
    await choose('None');
    await visitor.goto(pearl);
    await expect(design).toHaveAttribute('data-design', 'sunrise');
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(
      'Dental care in Baner and Wakad',
    );

    // A new design waits for the clinic to look at it and publish.
    const { website } = await send(
      clinic,
      'GET',
      `organizations/${id}/website`,
    );
    await send(clinic, 'POST', `organizations/${id}/website/publish`, {
      updatedAt: website.updatedAt,
      confirmed: true,
    });
    await choose('Pearl Dental');
    await visitor.reload();
    await expect(design).toHaveAttribute('data-design', 'sunrise');

    await clinic.goto(`/dashboard/${id}/website`);
    const preview = clinic.frameLocator(
      'iframe[title="Preview of your draft"]',
    );
    await expect(preview.locator('html')).toHaveAttribute(
      'data-design',
      'pearl-dental',
    );
    const status = clinic.getByRole('region', { name: 'Website status' });
    await expect(status).toContainText('Changes not published');

    // Its own text comes back for a page the clinic changed.
    await clinic.getByRole('button', { name: /^Intro/ }).click();
    const dialog = clinic.getByRole('dialog');
    await dialog.getByLabel('Heading').fill('Our dental clinic');
    await dialog.getByRole('button', { name: 'Save to draft' }).click();
    await expect(dialog).toHaveCount(0);
    const title = preview.getByRole('heading', { level: 1 });
    await expect(title).toHaveText('Our dental clinic');
    await clinic.getByRole('button', { name: 'Design and languages' }).click();
    await expect(
      dialog.getByText('Your own design: Pearl Dental'),
    ).toBeVisible();
    await expect(dialog.getByText('Colours')).toHaveCount(0);
    await dialog.getByLabel(/^Fill the pages/).check();
    await dialog.getByRole('button', { name: 'Save to draft' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(title).toHaveText('Dental care in Baner and Wakad');

    await clinic.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(
      dialog.getByRole('button', { name: 'Publish now' }),
    ).toBeEnabled();
    await dialog.getByRole('button', { name: 'Publish now' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await visitor.reload();
    await expect(design).toHaveAttribute('data-design', 'pearl-dental');

    // A fee changed in the dashboard shows without publishing.
    const { services } = await send(
      visitor,
      'GET',
      'public/sites/pearl-dental.localhost',
    );
    const { items: branches } = await send(
      clinic,
      'GET',
      `organizations/${id}/branches`,
    );
    const checkUp = services.find(({ name }) => name === 'Dental Check-up');
    const setFee = async (feePaise) => {
      for (const branch of branches)
        await send(
          clinic,
          'PUT',
          `organizations/${id}/branches/${branch.id}/services/${checkUp.id}`,
          { status: 'ACTIVE', feePaise },
        );
    };
    await setFee(45_000);
    try {
      await visitor.reload();
      const main = visitor.getByRole('main');
      await expect(main).toContainText('₹450');
      await expect(main).not.toContainText('₹300');
    } finally {
      await setFee(30_000);
    }
  } finally {
    await clinicContext.close();
    await visitorContext.close();
  }
});
