import assert from 'node:assert/strict';
import { test } from 'node:test';
import { siteContentSchema } from '@qms/validation';
import { starterSite } from '@qms/validation/site-template';
import {
  addPage,
  isAddedPage,
  moveItem,
  moveSection,
  newReason,
  newSection,
  pageSlug,
  removePage,
  removeSection,
  savePage,
  saveSection,
  sectionKinds,
  setLanguage,
} from '../src/features/website/site-draft.ts';

const start = siteContentSchema.parse(
  starterSite({
    design: 'signboard',
    languages: ['en'],
    name: { en: 'City Care' },
    city: { en: 'Pune' },
  }),
);
const ids = (content) => content.pages.map(({ id }) => id);
const sections = (content, pageId) =>
  content.pages
    .find(({ id }) => id === pageId)
    .sections.map(({ id, type }) => `${type} ${id}`);
const valid = (content) => siteContentSchema.parse(content);

test('every new section can be saved as it is', () => {
  let content = { ...start, pages: start.pages.map((page) => ({ ...page })) };
  for (const type of Object.keys(sectionKinds))
    content = saveSection(content, 'about', newSection(type, `new-${type}`));
  valid(content);
  assert.ok(sections(content, 'about').includes('photos new-photos'));
});

test('every reason gets an id that no other has', () => {
  let items = [];
  for (let count = 0; count < 3; count += 1)
    items = [...items, newReason(items)];
  items = [items[0], items[2]];
  items.push(newReason(items));
  assert.equal(new Set(items.map(({ id }) => id)).size, 3);
});

test('saving a section replaces it and leaves the others alone', () => {
  const text = { ...newSection('text', 'one'), text: { en: 'First' } };
  const added = saveSection(start, 'about', text);
  const again = saveSection(added, 'about', { ...text, text: { en: 'Next' } });
  assert.deepEqual(sections(again, 'about'), sections(added, 'about'));
  assert.equal(
    again.pages.find(({ id }) => id === 'about').sections.at(-1).text.en,
    'Next',
  );
  assert.deepEqual(sections(again, 'home'), sections(start, 'home'));
  assert.deepEqual(removeSection(again, 'about', 'one'), start);
});

test('sections move one place and stop at the ends', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, -1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 1, 1), ['a', 'b']);

  const [first, second, ...rest] = sections(start, 'home');
  const [, id] = second.split(' ');
  assert.deepEqual(sections(moveSection(start, 'home', id, -1), 'home'), [
    second,
    first,
    ...rest,
  ]);
  assert.deepEqual(moveSection(start, 'home', 'gone', 1), start);
});

test('a new page gets its own address before Terms', () => {
  const add = (content, title) =>
    addPage(content, {
      id: `page-${content.pages.length}`,
      slug: pageSlug(content, title),
      title: { en: title },
      sections: [],
    });
  let content = add(start, 'Insurance & Cashless');
  content = add(content, 'Insurance, cashless!');
  content = add(content, 'About');
  content = add(content, 'लसीकरण');
  valid(content);
  assert.deepEqual(
    content.pages.slice(-6).map(({ slug }) => slug),
    [
      'insurance-cashless',
      'insurance-cashless-2',
      'about-2',
      'page',
      'terms',
      'privacy',
    ],
  );
  assert.deepEqual(
    content.pages.filter(isAddedPage).map(({ title }) => title.en),
    ['Insurance & Cashless', 'Insurance, cashless!', 'About', 'लसीकरण'],
  );
  const { id } = content.pages.find(isAddedPage);
  const renamed = savePage(content, id, { title: { en: 'Insurers' } });
  assert.equal(
    renamed.pages.find((page) => page.id === id).slug,
    'insurance-cashless',
  );
  assert.ok(!ids(removePage(renamed, id)).includes(id));
});

test('languages keep one order and English stays', () => {
  const hindi = setLanguage({ ...start, languages: ['en'] }, 'hi', true);
  assert.deepEqual(hindi.languages, ['en', 'hi']);
  const all = setLanguage(hindi, 'mr', true);
  assert.deepEqual(all.languages, ['en', 'mr', 'hi']);
  assert.deepEqual(setLanguage(all, 'hi', false).languages, ['en', 'mr']);
});
