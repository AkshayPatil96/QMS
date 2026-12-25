import assert from 'node:assert/strict';
import { test } from 'node:test';
import { starterSite } from '@qms/validation/site-template';
import {
  recordState,
  siteHost,
  siteHref,
  sitePages,
  siteTarget,
  siteView,
} from '../src/lib/site.ts';
import { siteColors } from '../src/lib/utils.ts';

const week = Array(7).fill([{ open: '09:00', close: '13:00' }]);
const live = (change = {}) => ({
  state: 'LIVE',
  tier: 'FULL',
  organization: { name: 'Test Clinic' },
  branches: [{ slug: 'main', weeklyHours: week }],
  content: starterSite({
    design: 'signboard',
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
    ['intro', 'contact'],
  );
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

test('any brand colour stays readable', () => {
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
  for (const color of [
    '#ffffff',
    '#ffff00',
    '#00ffcc',
    '#777777',
    '#4f46e5',
    '#000000',
    null,
    'red',
  ]) {
    const colors = siteColors(color, '#0a4da2');
    assert.ok(contrast(colors['--ink'], '#ffffff') >= 4.5, `${color} text`);
    assert.ok(
      contrast(colors['--brand'], colors['--on-brand']) >= 4.5,
      `${color} board`,
    );
  }
});
