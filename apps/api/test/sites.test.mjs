import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isSiteAddress,
  siteAddressOf,
  siteContentSchema,
} from '@qms/validation';
import { starterSite } from '@qms/validation/site-template';
import {
  doctorSlugs,
  sitePhotoIds,
  visibleSite,
} from '../dist/modules/websites/site-content.js';
import { PublicSitesController } from '../dist/modules/websites/public-sites.controller.js';

const photoId = '7b1c1c86-53b8-4a7e-9d0c-0f6a3c1d2e4f';
const site = (change = () => {}) => {
  const content = starterSite({
    design: 'letterhead',
    languages: ['en', 'mr'],
    name: { en: 'Test Clinic', mr: 'चाचणी क्लिनिक' },
    city: { en: 'Pune' },
    establishmentType: 'DENTAL_CLINIC',
  });
  change(
    content,
    Object.fromEntries(content.pages.map((page) => [page.id, page])),
  );
  return content;
};
const problems = (content) =>
  siteContentSchema
    .safeParse(content)
    .error?.issues.map(({ message }) => message) ?? [];

test('free addresses are short, plain and not one of ours', () => {
  for (const address of ['city-care', 'abc', 'a1b', 'a'.repeat(63)])
    assert.ok(isSiteAddress(address), address);
  for (const address of [
    'ab',
    'a'.repeat(64),
    'City',
    '-care',
    'care-',
    'a.b',
    'xn--abc',
    'www',
    'api',
    'mail',
  ])
    assert.ok(!isSiteAddress(address), address);
  assert.equal(
    siteAddressOf('city-care.example.in', 'example.in'),
    'city-care',
  );
  for (const host of [
    'example.in',
    'www.example.in',
    'a.city-care.example.in',
    'city-careexample.in',
    'city-care.example.in.evil.test',
  ])
    assert.equal(siteAddressOf(host, 'example.in'), null, host);
  assert.equal(siteAddressOf('city-care.example.in', undefined), null);
});

test('the starter site is valid and uses only what is known', () => {
  const content = siteContentSchema.parse(site());
  assert.deepEqual(
    content.pages.filter(({ hidden }) => hidden).map(({ id }) => id),
    ['gallery', 'faq'],
  );
  assert.deepEqual(content.pages[0].sections[0].heading, {
    en: 'Test Clinic',
    mr: 'चाचणी क्लिनिक',
    hi: 'Test Clinic',
  });
  assert.equal(content.pages[0].sections[0].text.en, 'Dental clinic in Pune');
});

// Published versions are kept for good, so this document must always be readable.
test('reads a saved example of every section', () => {
  const heading = { en: 'Heading', mr: 'शीर्षक' };
  const photo = { id: photoId, description: { en: 'Waiting room' } };
  const sections = [
    { type: 'intro', heading, photo, buttons: ['queue', 'call'] },
    { type: 'text', heading, text: { en: 'Text' }, photo: null },
    { type: 'list', heading, items: [{ en: 'Point' }] },
    { type: 'doctors' },
    { type: 'services', heading },
    { type: 'timings' },
    { type: 'contact', hidden: true },
    { type: 'photos', heading, photos: [photo] },
    { type: 'questions', items: [{ question: heading, answer: heading }] },
  ].map((section, index) => ({ id: `s${index}`, ...section }));
  const saved = site((_, { home }) => Object.assign(home, { sections }));
  const read = siteContentSchema.parse(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(read.pages[0])), saved.pages[0]);
  assert.deepEqual(sitePhotoIds(read), [photoId]);
});

test('refuses content a site cannot show', () => {
  const text = (value) =>
    site((_, { about }) => {
      about.sections[0].text = value;
    });
  assert.deepEqual(problems(text({ en: 'x'.repeat(5000) })), []);
  assert.deepEqual(problems(text({ en: ' ' })), []);
  for (const [name, content] of Object.entries({
    'long text': text({ en: 'x'.repeat(5001) }),
    'unknown language': text({ fr: 'Bonjour' }),
    'unknown field': site((_, { home }) => {
      home.sections[0].html = '<script>';
    }),
    'unknown section': site((_, { home }) => {
      home.sections[0].type = 'reviews';
    }),
    'page without a title': site((_, { about }) => {
      about.title = { mr: 'फक्त मराठी' };
    }),
    'no Privacy page': site((content) => content.pages.pop()),
    'hidden Terms': site((_, { terms }) => {
      terms.hidden = true;
    }),
    'fixed page moved': site((_, { doctors }) => {
      doctors.slug = 'team';
    }),
    'added page named as a language': site((content) =>
      content.pages.push({
        id: 'x',
        slug: 'mr',
        title: { en: 'X' },
        sections: [],
      }),
    ),
    'two pages at one address': site((content) => {
      for (const id of ['x', 'y'])
        content.pages.push({
          id,
          slug: 'insurance',
          title: { en: 'X' },
          sections: [],
        });
    }),
    'no English': site((content) => {
      content.languages = ['mr'];
    }),
    'too many pages': site((content) => {
      for (let index = 0; index < 12; index += 1)
        content.pages.push({
          id: `p${index}`,
          slug: `p${index}`,
          title: { en: 'X' },
          sections: [],
        });
    }),
    'more than 500 KB': site((_, { about }) => {
      about.sections = Array.from({ length: 20 }, (_, index) => ({
        id: `s${index}`,
        type: 'questions',
        items: Array.from({ length: 40 }, () => ({
          question: {},
          answer: { en: 'x'.repeat(2000) },
        })),
      }));
    }),
  }))
    assert.notEqual(problems(content).length, 0, name);
});

test('visitors get only the pages of their tier and nothing hidden', () => {
  const content = site((_, { home }) => {
    home.sections[1].hidden = true;
  });
  const pages = (tier) => visibleSite(content, tier).pages;
  assert.deepEqual(
    pages('HOME').map(({ id }) => id),
    ['home', 'terms', 'privacy'],
  );
  assert.deepEqual(
    pages('FULL').map(({ id }) => id),
    ['home', 'about', 'doctors', 'services', 'contact', 'terms', 'privacy'],
  );
  assert.ok(!pages('FULL')[0].sections.some(({ type }) => type === 'doctors'));
});

test('doctors with the same name get different pages', () => {
  const doctors = ['Dr. Asha Rao', 'Dr Asha Rao', 'डॉ. आशा राव'].map(
    (displayName, index) => ({ id: String(index), displayName }),
  );
  assert.deepEqual(
    [...doctorSlugs(doctors).values()],
    ['dr-asha-rao', 'dr-asha-rao-2', 'doctor'],
  );
});

test('a site over its limit stays online and is read every few seconds', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const reads = [];
  const controller = new PublicSitesController(
    {
      site: async (host) => {
        reads.push(host);
        if (host.startsWith('gone')) throw new Error('unavailable');
        return { host, read: reads.length };
      },
    },
    { allows: async (_bucket, host) => host.startsWith('quiet') },
  );
  const open = (host) => controller.site(host);

  await open('quiet.example.in');
  await open('quiet.example.in');
  assert.equal(reads.length, 2, 'a normal site is always read live');

  const visits = await Promise.all([
    open('Busy.example.in'),
    open('busy.example.in'),
    open('other.example.in'),
  ]);
  assert.deepEqual(
    visits.map(({ host }) => host),
    ['busy.example.in', 'busy.example.in', 'other.example.in'],
  );
  assert.equal(reads.length, 4);

  t.mock.timers.tick(5000);
  const { read } = await open('busy.example.in');
  assert.equal(read, 5, 'the copy is replaced');

  await assert.rejects(open('gone.example.in'), /unavailable/);
  await assert.rejects(open('gone.example.in'), /unavailable/);
});
