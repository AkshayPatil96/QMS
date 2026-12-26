import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:4300/api/v1';
const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const dot = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test.use({
  // One wrong step would otherwise wait for the whole test to time out.
  actionTimeout: 15_000,
  // Clinics' own domains lead to this computer.
  launchOptions: { args: ['--host-resolver-rules=MAP *.test 127.0.0.1'] },
});

test('a clinic builds, publishes and restores its website', async ({
  page: operator,
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const key = randomBytes(4).toString('hex');
  const password = randomBytes(24).toString('base64url');
  const send = async (page, method, path, data) => {
    const response = await page.request.fetch(`${api}/${path}`, {
      method,
      data,
      headers: { Origin: baseURL },
    });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
    return response.text().then((body) => body && JSON.parse(body));
  };
  const signIn = (page, email, secret) =>
    send(page, 'POST', 'auth/login', { email, password: secret });

  await signIn(operator, env.SEED_ADMIN_EMAIL.trim(), env.SEED_ADMIN_PASSWORD);
  const { organization, branch, owner, ownerSetup } = await send(
    operator,
    'POST',
    'admin/organizations',
    {
      name: `Site Clinic ${key}`,
      slug: `site-${key}`,
      businessCategory: 'HEALTHCARE',
      email: `site-${key}@qms-demo.test`,
      phone: '5550100100',
      owner: {
        email: `site-owner-${key}@qms-demo.test`,
        firstName: 'Mina',
        lastName: 'Reed',
      },
      branch: {
        name: 'Main Branch',
        slug: 'main',
        addressLine1: '100 Example Lane',
        city: 'Sample City',
        state: 'Maharashtra',
        postalCode: '400001',
      },
      subscription: { features: [{ feature: 'TOKENS', pricePaise: 0 }] },
    },
  );
  const subscription = `admin/organizations/${organization.id}/subscription`;

  // The operator sells the full website.
  await operator.goto(`/admin/organizations/${organization.id}`);
  await operator.getByRole('button', { name: 'Edit plan' }).click();
  const planForm = operator.getByRole('dialog');
  await planForm.getByRole('checkbox', { name: 'Website' }).check();
  await expect(
    planForm.getByText('1 other feature: the website is charged.'),
  ).toBeVisible();
  await planForm.getByRole('radio', { name: 'Full website' }).check();
  await planForm.getByRole('button', { name: /^Save/ }).click();
  await expect(operator.getByText('Website (full website)')).toBeVisible();

  const context = await browser.newContext({ baseURL });
  const visitor = await browser.newPage();
  try {
    const page = await context.newPage();
    await send(page, 'POST', 'auth/owner-setup', {
      code: ownerSetup.code,
      password,
    });
    await signIn(page, owner.email, password);
    const tenant = `organizations/${organization.id}`;
    for (const [name, feePaise] of [
      ['Check-up', 40000],
      ['Physiotherapy session', null],
    ]) {
      const { id } = await send(page, 'POST', `${tenant}/services`, {
        name,
        defaultDurationMinutes: 15,
      });
      await send(
        page,
        'PUT',
        `${tenant}/branches/${branch.id}/services/${id}`,
        {
          status: 'ACTIVE',
          feePaise,
        },
      );
    }
    await page.goto(`/dashboard/${organization.id}`);
    await page
      .getByRole('navigation', { name: 'Organization navigation' })
      .getByRole('link', { name: 'Website' })
      .click();

    // The first visit: every design already shows the clinic.
    const sample = page.frameLocator('iframe[title="Arch design"]');
    await expect(
      sample.getByRole('heading', { level: 1, name: organization.name }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Use Arch' }).click();

    const status = page.getByRole('region', { name: 'Website status' });
    const dialog = page.getByRole('dialog');
    const preview = page.frameLocator('iframe[title="Preview of your draft"]');
    const saveDraft = async () => {
      await dialog.getByRole('button', { name: 'Save to draft' }).click();
      await expect(dialog).toHaveCount(0);
    };
    await expect(status).toContainText('Offline');
    await expect(preview.locator('html')).toHaveAttribute(
      'data-design',
      'arch',
    );

    // Another design keeps the text and has its own colours to choose.
    await page.getByRole('button', { name: 'Design and languages' }).click();
    await dialog.getByRole('checkbox', { name: 'मराठी' }).check();
    const green = dialog.getByRole('radio', { name: 'Green' });
    await expect(green).toBeChecked();
    await dialog.getByRole('radio', { name: /^Sunrise/ }).check();
    await expect(green).toHaveCount(0);
    await dialog.getByRole('radio', { name: 'Plum' }).check();
    await saveDraft();
    await expect(preview.locator('html')).toHaveAttribute(
      'data-design',
      'sunrise',
    );
    await expect(preview.locator('html')).toHaveAttribute('style', /#74437e/);
    await expect(
      preview.getByRole('heading', { level: 1, name: organization.name }),
    ).toBeVisible();

    // Text in two languages and a photo.
    await page.getByRole('button', { name: /^Intro/ }).click();
    await dialog.getByLabel('Text').fill('The best clinic in Sample City');
    await dialog.getByRole('button', { name: 'मराठी' }).click();
    await expect(
      dialog.getByText('English: The best clinic in Sample City'),
    ).toBeVisible();
    await dialog.getByLabel('Text in Marathi').fill('सर्वांसाठी क्लिनिक');
    const file = dialog.getByLabel('Add a photo');
    await expect(file).toBeDisabled();
    await dialog.getByLabel(/^No patient can be recognised/).check();
    await file.setInputFiles({
      name: 'room.png',
      mimeType: 'image/png',
      buffer: dot,
    });
    await dialog
      .getByLabel('Description of the photo in Marathi')
      .fill('प्रतीक्षा कक्ष');
    await saveDraft();
    await expect(
      preview.getByText('The best clinic in Sample City'),
    ).toBeVisible();
    await page
      .getByRole('group', { name: 'Language of the preview' })
      .getByRole('button', { name: 'मराठी' })
      .click();
    await expect(preview.getByText('सर्वांसाठी क्लिनिक')).toBeVisible();
    await expect(
      preview.getByRole('img', { name: 'प्रतीक्षा कक्ष' }),
    ).toBeVisible();

    // Forms open in the language of the preview.
    await page
      .getByRole('group', { name: 'Language of the preview' })
      .getByRole('button', { name: 'English' })
      .click();

    // A problem shows the fee of its service.
    await page.getByRole('button', { name: 'Add section' }).click();
    await dialog.getByRole('button', { name: /^What brings you in/ }).click();
    await dialog.getByLabel('Problem 1', { exact: true }).fill('Fever');
    await dialog
      .getByLabel('Service for problem 1')
      .selectOption({ label: 'Check-up, ₹400' });
    await saveDraft();
    const reason = preview.getByRole('listitem').filter({ hasText: 'Fever' });
    await expect(reason).toContainText('Check-up ₹400');

    // A page of the clinic's own, with a ready photo.
    await page.getByRole('button', { name: 'Add page' }).click();
    await dialog.getByLabel('Title').fill('Insurance');
    await dialog.getByRole('button', { name: 'Add page' }).click();
    await expect(
      page.getByText('This page has nothing to show yet'),
    ).toBeVisible();
    await page.getByRole('button', { name: /^Text/ }).click();
    await dialog.getByLabel('Text', { exact: true }).fill('Ask us first.');
    await dialog.getByText('Choose a ready photo').click();
    await dialog
      .getByRole('button', { name: 'Stethoscope on a paper form' })
      .click();
    await saveDraft();
    await expect(preview.getByText('Ask us first.')).toBeVisible();

    // Nobody sees any of it yet.
    const site = `http://site-${key}.localhost:3300`;
    expect((await visitor.goto(site)).status()).toBe(404);

    // The check finds the word and leads to it.
    const publish = page.getByRole('button', { name: 'Publish', exact: true });
    await publish.click();
    const finding = dialog.getByRole('listitem').filter({ hasText: 'best' });
    await expect(finding).toContainText('Home, Intro');
    await finding.getByRole('button', { name: /^Open/ }).click();
    await expect(dialog.getByRole('heading', { name: 'Intro' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await publish.click();
    await expect(dialog.getByText('Not medical advice')).toBeVisible();
    await dialog.getByLabel(/want to publish anyway/).check();
    await dialog.getByLabel(/^I have read both pages/).check();
    await dialog.getByRole('button', { name: 'Publish now' }).click();
    await expect(dialog.getByText('Version 1 is published')).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(status).toContainText('Live');
    await expect(publish).toBeDisabled();

    expect((await visitor.goto(site)).status()).toBe(200);
    const main = visitor.getByRole('main');
    await expect(main).toContainText('The best clinic in Sample City');
    await visitor.goto(`${site}/mr`);
    await expect(main).toContainText('सर्वांसाठी क्लिनिक');
    await visitor.goto(`${site}/insurance`);
    await expect(main).toContainText('Ask us first.');
    const photo = main.getByRole('img', { name: 'Stethoscope on a paper' });
    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((image) => image.naturalWidth))
      .toBeGreaterThan(0);

    // Nothing is wider than the smallest phone.
    await visitor.setViewportSize({ width: 320, height: 640 });
    for (const path of ['', '/mr', '/services']) {
      await visitor.goto(site + path);
      expect(
        await visitor.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        path,
      ).toBe(0);
    }
    await expect(main).toContainText('Ask at reception');
    await visitor.setViewportSize({ width: 1280, height: 720 });

    // Changes stay in the draft until the next publish.
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByRole('button', { name: /^Intro/ }).click();
    await dialog.getByRole('button', { name: 'English' }).click();
    await dialog.getByLabel('Text').fill('A clinic in Sample City');
    await saveDraft();
    await expect(status).toContainText('Changes not published');
    await visitor.goto(site);
    await expect(main).toContainText('The best clinic');
    await publish.click();
    await expect(dialog.getByText('Not medical advice')).toHaveCount(0);
    const sure = dialog.getByLabel(/want to publish anyway/);
    await expect(
      sure.or(dialog.getByText('The check found nothing')),
    ).toBeVisible();
    if (await sure.count()) await sure.check();
    await dialog.getByRole('button', { name: 'Publish now' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await visitor.reload();
    await expect(main).toContainText('A clinic in Sample City');

    // The first version comes back as a draft.
    await page.getByRole('button', { name: 'History' }).click();
    await dialog.getByRole('button', { name: /version 1$/ }).click();
    await dialog.getByRole('button', { name: 'Load into draft' }).click();
    await expect(status).toContainText('Changes not published');
    await expect(preview.getByText('The best clinic')).toBeVisible();
    await visitor.reload();
    await expect(main).toContainText('A clinic in Sample City');

    // The operator moves the site to another address.
    await operator.reload();
    await operator.getByRole('button', { name: 'Change address' }).click();
    await operator.getByLabel('Address', { exact: true }).fill(`moved-${key}`);
    await operator
      .getByRole('dialog')
      .getByRole('button', { name: 'Change address' })
      .click();
    await expect(
      operator.getByRole('link', { name: `moved-${key}.localhost` }),
    ).toBeVisible();
    expect((await visitor.goto(site)).status()).toBe(404);
    const moved = `http://moved-${key}.localhost:3300`;
    expect((await visitor.goto(moved)).status()).toBe(200);

    // The operator connects the clinic's own domain; the owner adds its records.
    const domain = `clinic-${key}.test`;
    await operator.getByRole('button', { name: 'Connect domain' }).click();
    const connect = operator.getByRole('dialog');
    await connect.getByLabel('Domain', { exact: true }).fill('clinic');
    await connect.getByRole('button', { name: 'Connect domain' }).click();
    await expect(connect.getByText(/such as citycare\.in/)).toBeVisible();
    await connect
      .getByLabel('Domain', { exact: true })
      .fill(`https://www.${domain}/`);
    await connect.getByRole('button', { name: 'Connect domain' }).click();
    await expect(connect).toHaveCount(0);
    await expect(operator.getByText('Waiting for DNS')).toBeVisible();

    await page.reload();
    await expect(status).toContainText(`moved-${key}.localhost`);
    await status.getByRole('button', { name: 'Address' }).click();
    const records = dialog.getByRole('listitem');
    await expect(records).toHaveCount(2);
    await expect(records.nth(0)).toContainText('192.0.2.1');
    await expect(records.nth(1)).toContainText('cname.example.test');
    await dialog.getByRole('button', { name: 'Check now' }).click();
    await expect(dialog.getByText('Connected', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Correct')).toHaveCount(2);
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    await expect(status.getByRole('link', { name: domain })).toBeVisible();

    const own = `http://${domain}:3300`;
    for (const [from, to] of [
      [`${moved}/mr/insurance`, `${own}/mr/insurance`],
      [`http://www.${domain}:3300/`, `${own}/`],
    ]) {
      const response = await visitor.goto(from);
      expect(response.status()).toBe(200);
      expect(visitor.url()).toBe(to);
      expect(
        (await response.request().redirectedFrom().response()).status(),
      ).toBe(308);
    }
    await expect(main).toContainText('A clinic in Sample City');
    await expect(visitor.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${own}/`,
    );
    expect((await visitor.goto(`${own}/dashboard`)).status()).toBe(404);

    await operator.reload();
    await operator.getByRole('button', { name: 'Remove domain' }).click();
    await operator
      .getByRole('dialog')
      .getByRole('button', { name: 'Remove domain' })
      .click();
    await expect(
      operator.getByRole('button', { name: 'Connect domain' }),
    ).toBeVisible();
    expect((await visitor.goto(own)).status()).toBe(404);
    expect((await visitor.goto(moved)).status()).toBe(200);
    expect(visitor.url()).toBe(`${moved}/`);

    // Paused: the draft can be changed, but not published.
    const { features, updatedAt } = await send(operator, 'GET', subscription);
    await send(operator, 'PUT', subscription, {
      features: features.map(({ feature, websiteTier }) => ({
        feature,
        ...(websiteTier && { websiteTier }),
        pricePaise: 0,
      })),
      activeUntil: day(-30),
      updatedAt,
    });
    await page.reload();
    await expect(status).toContainText('Paused');
    await expect(publish).toBeDisabled();

    await status.getByRole('button', { name: 'Take offline' }).click();
    await dialog.getByRole('button', { name: 'Take offline' }).click();
    await expect(status).toContainText('Offline');
    expect((await visitor.goto(moved)).status()).toBe(404);
  } finally {
    await context.close();
    await visitor.close();
  }
});
