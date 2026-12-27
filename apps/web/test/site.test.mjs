import assert from 'node:assert/strict';
import { test } from 'node:test';
import { siteContentSchema } from '@qms/validation';
import { starterSite } from '@qms/validation/site-template';
import { movewellContent } from '../src/custom-sites/movewell/content.ts';
import { pearlDentalContent } from '../src/custom-sites/pearl-dental/content.ts';
import {
  customSiteOf,
  isDemo,
  recordState,
  siteHost,
  siteHref,
  sitePages,
  siteTarget,
  siteView,
} from '../src/lib/site.ts';
import { designPalettes, siteLook } from '../src/lib/site-look.ts';
import { feeRange } from '../src/lib/clinic-text.ts';

const week = Array(7).fill([{ open: '09:00', close: '13:00' }]);
const live = (change = {}) => ({
  state: 'LIVE',
  tier: 'FULL',
  organization: { name: 'Test Clinic' },
  branches: [{ slug: 'main', weeklyHours: week }],
  content: starterSite({
    design: 'pulse',
    languages: ['en', 'mr'],
    name: { en: 'Test Clinic' },
    city: { en: 'Pune' },
  }),
  photos: {},
  doctors: [{ slug: 'dr-rao' }],
  services: [{ id: 'visit' }],
  ...change,
});
const ids = (site) => sitePages(site).map(({ id }) => id);

test('only a clinic address opens a clinic site', () => {
  const path = (host, pathname) =>
    siteTarget(host, pathname, 'example.in')?.path;
  const site = '/site/city-care.example.in';
  assert.equal(path('city-care.example.in', '/'), `${site}/en`);
  assert.equal(path('City-Care.example.in:443', '/about'), `${site}/en/about`);
  assert.equal(path('city-care.example.in', '/mr'), `${site}/mr`);
  assert.equal(
    path('city-care.example.in', '/hi/doctors/dr-rao'),
    `${site}/hi/doctors/dr-rao`,
  );
  // A page whose name starts like a language, and our own paths, stay pages.
  assert.equal(path('city-care.example.in', '/mri'), `${site}/en/mri`);
  assert.equal(path('city-care.example.in', '/login'), `${site}/en/login`);
  assert.equal(path('city-care.example.in', '/sitemap.xml'), `${site}/sitemap`);
  for (const host of [
    'app.example.in',
    'example.in',
    'city-care.other.in',
    '',
    'a.b.example.in',
  ])
    assert.equal(path(host, '/'), undefined, host);
  assert.equal(siteTarget('city-care.example.in', '/', ''), null);
});

test('every domain that is not ours is a clinic’s own', () => {
  const path = (host, sites = 'sites.in', app = 'app.example.in') =>
    siteTarget(host, '/mr/about', sites, app)?.path;
  assert.equal(path('CityCare.in'), '/site/citycare.in/mr/about');
  assert.equal(path('www.citycare.in:443'), '/site/www.citycare.in/mr/about');
  assert.equal(path('city-care.sites.in'), '/site/city-care.sites.in/mr/about');
  for (const host of [
    'app.example.in',
    'sites.in',
    'www.sites.in',
    'a.b.sites.in',
    'our-project-git-main.vercel.app',
    'localhost:3000',
    '192.168.1.20:3000',
    '[::1]:3000',
    '',
  ])
    assert.equal(path(host), undefined, host);
  // Off until both our sites domain and our app's address are known.
  assert.equal(path('citycare.in', ''), undefined);
  assert.equal(siteTarget('citycare.in', '/', 'sites.in'), null);
});

test('visitors get the clinic’s domain once it works', () => {
  const host = 'city-care.sites.in';
  const domain = { name: 'citycare.in', active: true };
  assert.equal(siteHost({ host, domain }), 'citycare.in');
  assert.equal(siteHost({ host, domain: { ...domain, active: false } }), host);
  assert.equal(siteHost({ host, domain: null }), host);
});

test('a DNS record says what to do about it', () => {
  const value = '192.0.2.1';
  const state = (ok, ...found) => recordState({ ok, value, found });
  assert.equal(state(true), 'Correct');
  assert.equal(state(false), 'Not found yet');
  assert.match(state(false, '192.0.2.9'), /^Leads to 192\.0\.2\.9 now/);
  assert.match(
    state(false, value, '2001:db8::1'),
    /^Also leads to 2001:db8::1/,
  );
  assert.match(state(false, value), /^Found, but/);
});

test('addresses name every language except English', () => {
  assert.equal(siteHref('en'), '/');
  assert.equal(siteHref('en', 'about'), '/about');
  assert.equal(siteHref('mr'), '/mr');
  assert.equal(siteHref('hi', 'doctors/dr-rao'), '/hi/doctors/dr-rao');
});

test('pages with nothing to show leave the menu', () => {
  assert.deepEqual(ids(live()), [
    'home',
    'about',
    'doctors',
    'services',
    'contact',
    'terms',
    'privacy',
  ]);
  const bare = live({ doctors: [], services: [], branches: [] });
  assert.deepEqual(ids(bare), ['home', 'about', 'contact', 'terms', 'privacy']);
  assert.deepEqual(
    sitePages(bare)[0].sections.map(({ type }) => type),
    ['intro', 'steps', 'contact'],
  );
});

test('an unfinished section stays off the page', () => {
  const shown = (section, photos = {}) => {
    const site = live({ photos });
    site.content.pages[0].sections = [section];
    return sitePages(site)[0].sections.length === 1;
  };
  const photo = '7b1c1c86-53b8-4a7e-9d0c-0f6a3c1d2e4f';
  assert.ok(!shown({ type: 'text', photo: { id: photo } }));
  assert.ok(shown({ type: 'text', photo: { id: photo } }, { [photo]: 'url' }));
  assert.ok(shown({ type: 'text', photo: { library: 'leaves' } }));
  for (const type of ['steps', 'reasons']) {
    assert.ok(!shown({ type, items: [{ title: {}, text: { en: 'Text' } }] }));
    assert.ok(shown({ type, items: [{ title: { en: 'Fever' }, text: {} }] }));
  }
});

test('a service shows one fee or the lowest and highest', () => {
  const range = (...offers) =>
    feeRange(
      {
        offers: offers.map(([feePaise, ...doctors]) => ({
          feePaise,
          doctors: doctors.map((fee) => ({ feePaise: fee })),
        })),
      },
      'en',
    );
  assert.equal(range([50000, null]), '₹500');
  assert.equal(range([50000, 60000], [45000]), '₹450–₹600');
  assert.equal(range([null, 60000]), '₹600');
  assert.equal(range([null, null]), 'Ask at reception');
  assert.equal(range(), 'Ask at reception');
});

test('every address shows a page, moves or is missing', () => {
  const view = (path, lang = 'en', site = live()) =>
    siteView(site, lang, path ? path.split('/') : []);
  assert.equal(view('').page.id, 'home');
  assert.equal(view('about', 'mr').page.id, 'about');
  assert.equal(view('doctors/dr-rao').doctor.slug, 'dr-rao');
  assert.equal(view('doctors/dr-gone', 'mr').to, '/mr/doctors');
  assert.equal(view('about', 'hi').to, '/about');
  for (const path of ['login', 'about/more', 'doctors/dr-rao/more'])
    assert.equal(view(path).kind, 'missing', path);

  const home = live({ tier: 'HOME' });
  home.content.pages = home.content.pages.filter(({ id }) =>
    ['home', 'terms', 'privacy'].includes(id),
  );
  assert.equal(view('terms', 'en', home).page.id, 'terms');
  assert.equal(view('about', 'mr', home).to, '/mr');

  const paused = { state: 'PAUSED' };
  assert.equal(view('', 'en', paused).kind, 'paused');
  assert.equal(view('about', 'en', paused).to, '/');
  assert.equal(view('', 'mr', paused).to, '/');
});

const light = (color) => {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y);
  return (bright + 0.05) / (dark + 0.05);
};
const brandColors = [
  '#ffffff',
  '#ffff00',
  '#00ffcc',
  '#777777',
  '#4f46e5',
  '#e11d48',
  '#000000',
];

test('words stay readable on every colour of a design', () => {
  const looks = Object.entries(designPalettes).flatMap(([design, palettes]) => [
    ...Object.keys(palettes).map((palette) => [design, palette, null]),
    ...brandColors.map((color) => [design, 'brand', color]),
  ]);
  for (const [design, palette, color] of looks) {
    const look = siteLook({ design, palette }, color);
    // Small labels are a lighter shade of the text (--quiet in site.css).
    const quiet = `#${[1, 3, 5]
      .map((start) => parseInt(look['--text'].slice(start, start + 2), 16))
      .map((channel) => Math.round(channel * 0.82 + 255 * 0.18))
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')}`;
    const readable = (text, name, ...grounds) => {
      for (const ground of grounds)
        assert.ok(
          contrast(text, look[ground] ?? '#ffffff') >= 4.5,
          `${name} on ${ground}, ${design} ${palette} ${color}`,
        );
    };
    const soft = ['--sun-soft', '--roof-soft'];
    readable(look['--text'], 'text', 'white', '--sky', '--ground', ...soft);
    if (design === 'sunrise') readable(look['--text'], 'step number', '--sun');
    if (design === 'arch') readable(look['--text'], 'timings', '--hill');
    readable(quiet, 'label', 'white', '--sky', '--ground', ...soft);
    readable(look['--ink'], 'link', 'white', '--sky', '--ground');
  }
});

test('a palette the design does not have becomes its first one', () => {
  for (const [design, first, missing] of [
    ['sunrise', 'teal', 'indigo'],
    ['pulse', 'indigo', 'green'],
    ['arch', 'green', 'teal'],
  ]) {
    const look = (palette, color = null) =>
      siteLook({ design, palette }, color);
    assert.deepEqual(look(missing), look(first));
    // A clinic without a brand colour, or with one that is not a colour
    assert.deepEqual(look('brand'), look(first));
    assert.deepEqual(look('brand', 'red'), look(first));
    assert.deepEqual(look(undefined, '#e11d48'), look(first));
    assert.notDeepEqual(look('brand', '#e11d48'), look(first));
  }
});

test('a custom design shows only on a live site, and only one we have', () => {
  const pearl = live({ customSite: 'pearl-dental' });
  assert.equal(customSiteOf(pearl), 'pearl-dental');
  assert.equal(isDemo(pearl), true);
  for (const site of [
    null,
    live(),
    live({ customSite: null }),
    live({ customSite: 'not-made-yet' }),
    live({ customSite: 'toString' }),
    { ...pearl, state: 'PAUSED' },
  ])
    assert.equal(customSiteOf(site), null);
  assert.equal(isDemo(live()), false);
});

test('a design’s own text fits the editor and keeps the clinic’s pages', () => {
  const { content } = live();
  const added = {
    id: 'camps',
    slug: 'camps',
    title: { en: 'Camps' },
    sections: [],
  };
  const before = { ...content, pages: [...content.pages, added] };
  const page = (site, name) => site.pages.find(({ id }) => id === name);
  for (const [contentOf, known, heading, linked] of [
    [
      pearlDentalContent,
      'Dental Check-up',
      'Dental care in Baner and Wakad',
      // A service the clinic doesn't have is left out, not guessed.
      [true, false],
    ],
    [
      movewellContent,
      'First Assessment',
      "Let's get you moving",
      // Here every reason can start with an assessment.
      [true],
    ],
  ]) {
    const service = { id: '6f0c5b8e-5a39-4bb4-9c0e-0f4f0e6f2a11', name: known };
    const after = siteContentSchema.parse(contentOf(before, [service]));
    for (const id of ['terms', 'privacy', 'camps'])
      assert.deepEqual(page(after, id).sections, page(before, id).sections, id);
    assert.deepEqual(after.languages, before.languages);
    const { sections } = page(after, 'home');
    assert.equal(sections[0].heading.en, heading);
    const { items } = sections.find(({ type }) => type === 'reasons');
    assert.deepEqual(
      [...new Set(items.map(({ serviceId }) => serviceId === service.id))],
      linked,
    );
    // With no services at all the text still fits.
    siteContentSchema.parse(contentOf(before, []));
  }
});
