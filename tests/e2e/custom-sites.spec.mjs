import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:4300/api/v1';
const pearl = 'http://pearl-dental.localhost:3300';
const movewell = 'http://movewell.localhost:3300';
const cityCare = 'http://city-care.localhost:3300';

test.use({ actionTimeout: 15_000 });

/** Whether the page has the styles of a design, known by one of its classes. */
const hasStyles = (page, name) =>
  page.evaluate(
    (name) =>
      [...document.styleSheets].some((sheet) =>
        [...sheet.cssRules].some(({ cssText }) => cssText.includes(name)),
      ),
    name,
  );
const hasPearlStyles = (page) => hasStyles(page, '.necklace');
const hasMovewellStyles = (page) => hasStyles(page, '.tape');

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
  expect(await hasMovewellStyles(other)).toBe(false);

  // Visitors of other clinics don't download this design.
  await other.goto(cityCare);
  expect(await hasPearlStyles(other)).toBe(false);
  await expect(other.locator('html')).toHaveAttribute('data-design', 'sunrise');
});

test('MoveWell shows where it hurts, how it starts and what it costs', async ({
  browser,
  page: other,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    expect((await page.goto(movewell)).status()).toBe(200);
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toHaveText("Let's get you moving");
    await expect(page.locator('.hero')).toHaveCSS(
      'background-color',
      'rgb(42, 17, 48)',
    );
    await expect(page.getByText('is not a real clinic')).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute(
      'content',
      /noindex/,
    );

    // One place at a time, each with tape on the photo and its own fee
    const places = page.locator('.section-reasons details');
    const open = page.locator('.section-reasons details[open]');
    await expect(places).toHaveCount(6);
    await expect(page.locator('.section-reasons .tape')).toHaveCount(6);
    await expect(open).toContainText('First Assessment');
    await expect(open).toContainText('₹900');
    await page.getByText('Ankle', { exact: true }).click();
    await expect(open).toHaveCount(1);
    await expect(open).toContainText('Sports Taping');
    await expect(open).toContainText('₹400');
    await expect(open.locator('.tape')).toBeVisible();

    await page.getByRole('link', { name: 'हिंदी' }).click();
    await expect(page).toHaveURL(`${movewell}/hi`);
    await expect(title).toHaveText('चलिए, फिर से चलना शुरू करें');
    await page.goto(`${movewell}/doctors/sana-khan`);
    await expect(title).toHaveText('Sana Khan');
  } finally {
    await context.close();
  }

  // The two custom designs stay apart.
  await other.goto(movewell);
  expect(await hasMovewellStyles(other)).toBe(true);
  expect(await hasPearlStyles(other)).toBe(false);
});

test('a clinic asks for its own website, and publishes it when it is ready', async ({
  page: operator,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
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

    // The clinic sees a demo, and asks for a website of its own.
    await clinic.goto(`/dashboard/${id}/website`);
    const dialog = clinic.getByRole('dialog');
    const openOffer = async () => {
      await clinic
        .getByRole('button', { name: 'Design and languages' })
        .click();
      await dialog.getByRole('button', { name: /^Custom website/ }).click();
    };
    await openOffer();
    await expect(
      dialog.getByRole('link', { name: /^MoveWell Open demo/ }),
    ).toHaveAttribute('href', `${movewell}`);
    await dialog
      .getByRole('button', { name: 'Ask for a custom website' })
      .click();
    const likes = dialog.getByLabel('Websites you like');
    await likes.fill('not a website');
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(dialog.getByText(/^Write each website like/)).toBeVisible();
    await likes.fill('example.com\nhttps://example.org/clinic');
    await dialog.getByLabel('What you have in mind').fill('Navy and coral');
    await expect(dialog.getByLabel('Phone number to call')).not.toBeEmpty();
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(
      dialog.getByText('We have your request and will call you'),
    ).toBeVisible();

    // The operator agrees a price and takes the first half.
    await operator.goto('/admin/dashboard');
    await operator
      .getByRole('navigation', { name: 'Platform navigation' })
      .getByRole('link', { name: /^Website Requests\s*1$/ })
      .click();
    const requests = operator.getByRole('region', {
      name: 'Website requests',
      exact: true,
    });
    await requests.getByRole('button', { name: /^Open the request/ }).click();
    const form = operator.getByRole('dialog');
    await expect(
      form.getByRole('link', { name: 'https://example.com/' }),
    ).toBeVisible();
    await expect(form).toContainText('Navy and coral');
    await form.getByLabel(/^Agreed one-time price/).fill('25000');
    await form.getByLabel('Note').fill('Wants it before the summer');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toHaveCount(0);
    await expect(requests).toContainText('₹25,000');
    await operator.goto(`/admin/organizations/${id}`);
    const paidUntil = await send(
      operator,
      'GET',
      `admin/organizations/${id}/subscription`,
    ).then(({ activeUntil }) => activeUntil);
    await operator
      .getByRole('button', { name: 'Record one-time payment' })
      .click();
    await form.getByLabel('Amount received (₹)').fill('12500');
    await form.getByLabel('What it was for').fill('Website design, first half');
    await form.getByRole('button', { name: 'Record payment' }).click();
    await expect(form).toHaveCount(0);
    const payment = operator.getByRole('row', { name: /₹12,500/ });
    await expect(payment).toContainText('One-time');
    await payment.getByRole('button', { name: /^Void/ }).click();
    await form.getByRole('button', { name: 'Void payment' }).click();
    await expect(payment).toContainText('Voided');
    expect(
      await send(operator, 'GET', `admin/organizations/${id}/subscription`),
    ).toMatchObject({ activeUntil: paidUntil });
    await clinic.reload();
    await openOffer();
    await expect(dialog.getByText('We are making your website')).toBeVisible();
    await expect(dialog.getByText('Agreed price: ₹25,000')).toBeVisible();
    await expect(dialog.getByText('before the summer')).toHaveCount(0);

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
    const ready = clinic.getByText('Your website is ready');
    await expect(ready).toBeVisible();

    // Its own text comes back for a page the clinic changed.
    await clinic.getByRole('button', { name: /^Intro/ }).click();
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
    await expect(ready).toHaveCount(0);
    await visitor.reload();
    await expect(design).toHaveAttribute('data-design', 'pearl-dental');
    await operator.goto('/admin/website-requests');
    await expect(requests).toContainText('No website requests yet');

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
