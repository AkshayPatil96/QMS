import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  freeSiteAddress,
  isSiteAddress,
  referenceLink,
  siteAddressOf,
  siteContentSchema,
  siteDomain,
  visibleSite,
  websiteOffer,
} from '@qms/validation';
import { starterSite } from '@qms/validation/site-template';
import {
  doctorSlugs,
  sitePhotoIds,
} from '../dist/modules/websites/site-content.js';
import {
  riskyWords,
  siteFindings,
} from '../dist/modules/websites/site-checks.js';
import { PublicSitesController } from '../dist/modules/websites/public-sites.controller.js';

const photoId = '7b1c1c86-53b8-4a7e-9d0c-0f6a3c1d2e4f';
const site = (change = () => {}) => {
  const content = starterSite({
    design: 'arch',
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

test('a domain is found in what people type and paste', () => {
  for (const [input, domain] of [
    ['citycare.in', 'citycare.in'],
    [' CityCare.co.in ', 'citycare.co.in'],
    ['www.citycare.in', 'citycare.in'],
    ['https://www.citycare.in/about?x=1#y', 'citycare.in'],
    ['http://citycare.in:8080', 'citycare.in'],
    ['citycare.in.', 'citycare.in'],
    ['clinic.citycare.in', 'clinic.citycare.in'],
    ['xn--11b4c3d.xn--h2brj9c', 'xn--11b4c3d.xn--h2brj9c'],
  ])
    assert.equal(siteDomain(input), domain, input);
  for (const input of [
    '',
    'citycare',
    'localhost',
    'www.in',
    '192.0.2.1',
    '[::1]',
    'city care.in',
    'info@citycare.in',
    '-citycare.in',
    'city..in',
    'ftp://citycare.in',
    `${'a'.repeat(64)}.in`,
    `${'a.'.repeat(130)}in`,
  ])
    assert.equal(siteDomain(input), null, input);
});

test('a website someone likes is a web address and nothing else', () => {
  for (const [input, link] of [
    [' nacre.example.com ', 'https://nacre.example.com/'],
    ['http://example.com/a?b=c', 'http://example.com/a?b=c'],
    ['HTTPS://Example.com', 'https://example.com/'],
    ['example.com:8080/x', 'https://example.com:8080/x'],
  ])
    assert.equal(referenceLink(input), link, input);
  for (const input of [
    '',
    'blue and calm',
    'localhost',
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com',
    'mailto:someone@example.com',
    'https://user:pass@example.com',
    `https://example.com/${'a'.repeat(500)}`,
  ])
    assert.equal(referenceLink(input), null, input);
});

test('a clinic gets the free address closest to its name', () => {
  const taken = ['city-care', 'city-care-2', 'mail-clinic'];
  for (const [slug, address] of [
    ['sunrise', 'sunrise'],
    ['city-care', 'city-care-3'],
    ['ab', 'ab-clinic'],
    ['mail', 'mail-clinic-2'],
    [`${'a'.repeat(53)}-long-name`, 'a'.repeat(53)],
  ]) {
    assert.equal(freeSiteAddress(slug, taken), address);
    assert.ok(isSiteAddress(address), address);
  }
});

test('suggests the agreed website offer', () => {
  assert.deepEqual([0, 1, 2, 3].map(websiteOffer), [
    'CHARGED',
    'CHARGED',
    'HOME_FREE',
    'FULL_FREE',
  ]);
});

test('finds words doctors may not advertise with, in three languages', () => {
  const words = (text) => riskyWords(text).map(({ word }) => word);
  for (const [text, ...found] of [
    [
      'The BEST dentist. Best care, painless and guaranteed!',
      'best',
      'painless',
      'guaranteed',
    ],
    ['Pune’s No. 1 clinic', 'no. 1'],
    ['100% results', '100%'],
    ['A leading hospital with 5-star care', 'leading', '5-star'],
    ['20% off and a free check-up', '20% off', 'free check-up'],
    ['पुण्यातील सर्वोत्तम दवाखाना, १००% हमी', 'सर्वोत्तम', '१००%', 'हमी'],
    ['सवलतीच्या दरात मोफत तपासणी', 'सवलतीच्या', 'मोफत तपासणी'],
    ['सबसे अच्छे डॉक्टर, बिना दर्द इलाज', 'सबसे अच्छे', 'बिना दर्द'],
    // With and without the dot under फ, which can be typed in two ways.
    ['मुफ्त जाँच, मुफ़्त जाँच, मुफ\u093cत जाँच', 'मुफ्त जाँच'],
  ])
    assert.deepEqual(words(text).sort(), found.sort(), text);
  for (const text of [
    'Asbestos bestows securely; obscure manicures',
    'High sugar can be a leading cause of eye problems',
    'Shop No. 1, Plot No 12, Room no. 10',
    'The doctor reviews your reports before and after the test',
    'श्री. हमीद शेख, सुरक्षित वातावरण',
    'अपॉइंटमेंट छूटने पर फ़ोन करें',
    'Fees: ₹100. Open all days except Sunday.',
  ])
    assert.deepEqual(words(text), [], text);
});

test('lists what to look at before publishing', () => {
  const content = site((_, { home, about, terms, gallery }) => {
    home.sections[0].text = { en: 'The best clinic' };
    home.sections[0].photo = { id: photoId };
    about.sections[0].text = { mr: 'फक्त मराठी' };
    // Hidden, so nobody will see it.
    gallery.description = { en: 'Painless' };
    terms.sections[0].text = { en: 'No guarantee', mr: 'हमी नाही' };
  });
  const live = {
    content,
    tier: 'FULL',
    branches: [{ establishmentType: 'DENTAL_CLINIC' }],
    doctors: [
      { displayName: 'Dr. Asha Rao', registrationNumber: 'MMC 1' },
      { displayName: 'Dr. Neel Shah', registrationNumber: null },
    ],
    services: [
      {
        name: 'Cleaning',
        description: null,
        translations: { mr: { name: 'सफाई' } },
        offers: [{ feeNote: 'Festive offer', translations: null }],
      },
    ],
  };
  const found = (change) =>
    siteFindings({ ...live, ...change }).map(
      ({ kind, pageId, sectionId, message }) =>
        [kind, pageId, sectionId, message].filter(Boolean).join(' | '),
    );
  assert.deepEqual(found(), [
    'WORDS | home | s1 | “best” reads as a claim about being better than others',
    'TRANSLATION | home | s1 | 1 text has no Marathi. Visitors see the English instead',
    'PHOTO | home | s1 | 1 photo has no description for people who can’t see it',
    'TRANSLATION | about | s1 | 1 text has no English, so visitors who read English won’t see it',
    'WORDS | “festive offer” in the service Cleaning reads as an offer to attract patients',
    'REGISTRATION | Dr. Neel Shah has no registration number',
  ]);
  assert.ok(
    !found({ tier: 'HOME' }).some((line) => line.includes('| about |')),
  );
  // The newer sections are read too. Library photos bring their own words.
  const all = (text) => ({ en: text, mr: text });
  const newer = site((_, { home }) => {
    home.sections = [
      {
        id: 'steps',
        type: 'steps',
        items: [{ title: all('Visit'), text: all('Painless') }],
      },
      {
        id: 'reasons',
        type: 'reasons',
        items: [{ id: 'r1', title: all('Fever'), text: { en: 'Rest' } }],
        emergency: all('Our best advice'),
      },
      {
        id: 'text',
        type: 'text',
        text: all('Text'),
        photo: { library: 'leaves' },
      },
    ];
  });
  assert.deepEqual(
    found({ content: newer, tier: 'HOME' }).filter((line) =>
      line.includes('| home |'),
    ),
    [
      'WORDS | home | steps | “painless” reads as a promise about the result',
      'WORDS | home | reasons | “best” reads as a claim about being better than others',
      'TRANSLATION | home | reasons | 1 text has no Marathi. Visitors see the English instead',
    ],
  );
  const lab = { branches: [{ establishmentType: 'DIAGNOSTIC_LAB' }] };
  assert.ok(!found(lab).some((line) => line.startsWith('REGISTRATION')));
});

test('the starter site is valid and uses only what is known', () => {
  const content = siteContentSchema.parse(site());
  assert.deepEqual(
    content.pages.filter(({ hidden }) => hidden).map(({ id }) => id),
    ['gallery', 'faq'],
  );
  assert.equal(content.pictures, 'dental');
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
    { type: 'text', text: { en: 'Text' }, photo: { library: 'leaves' } },
    { type: 'steps', heading, items: [{ title: heading, text: heading }] },
    {
      type: 'reasons',
      items: [
        { id: 'r1', title: heading, text: {}, serviceId: photoId },
        { id: 'r2', title: heading, text: heading },
      ],
      emergency: { en: 'Call 108' },
    },
  ].map((section, index) => ({ id: `s${index}`, ...section }));
  const saved = site((content, { home }) => {
    content.palette = 'plum';
    Object.assign(home, { sections });
  });
  const read = siteContentSchema.parse(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(read.pages[0])), saved.pages[0]);
  assert.deepEqual(sitePhotoIds(read), [photoId]);
});

test('a site with an earlier design opens in the new one', () => {
  for (const [earlier, design] of [
    ['courtyard', 'sunrise'],
    ['signboard', 'pulse'],
    ['letterhead', 'arch'],
  ]) {
    const old = site((content) => {
      content.design = earlier;
      delete content.pictures;
    });
    assert.deepEqual(problems(old), []);
    assert.equal(siteContentSchema.parse(old).design, design);
  }
});

test('refuses content a site cannot show', () => {
  const text = (value) =>
    site((_, { about }) => {
      about.sections[0].text = value;
    });
  const section = (type, items) =>
    site((_, { home }) => {
      home.sections = [{ id: 's1', type, items }];
    });
  const reason = (id) => ({ id, title: {}, text: {} });
  assert.deepEqual(problems(section('reasons', [reason('r')])), []);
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
    'unknown palette': site((content) => {
      content.palette = 'neon';
    }),
    'unknown library photo': site((_, { home }) => {
      home.sections[0].photo = { library: '../secret' };
    }),
    // The gallery is for the clinic's own rooms.
    'library photo in the gallery': site((_, { gallery }) => {
      gallery.sections[0].photos = [{ library: 'leaves' }];
    }),
    'nine steps': section('steps', Array(9).fill({ title: {}, text: {} })),
    'thirteen reasons': section(
      'reasons',
      Array.from({ length: 13 }, (_, index) => reason(`r${index}`)),
    ),
    'two reasons with one id': section('reasons', [reason('r'), reason('r')]),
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
