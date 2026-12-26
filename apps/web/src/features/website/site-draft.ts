import type {
  SiteContent,
  SiteLanguage,
  SitePage,
  SiteSection,
} from '@qms/types';
import { fixedSitePages, siteLanguages } from '@qms/validation';

// Every change to a draft is a function of the draft, so changes made quickly
// after each other all apply.

export type SectionType = SiteSection['type'];
export const sectionKinds: Record<
  SectionType,
  { label: string; hint: string }
> = {
  intro: {
    label: 'Intro',
    hint: 'The clinic’s name, a few words, a photo and buttons.',
  },
  text: { label: 'Text', hint: 'A heading, paragraphs and a photo.' },
  list: {
    label: 'List',
    hint: 'Short points, such as facilities or insurers.',
  },
  doctors: { label: 'Doctors', hint: 'Shown from your doctors.' },
  services: {
    label: 'Services and fees',
    hint: 'Shown from your services.',
  },
  timings: { label: 'Timings', hint: 'Shown from your opening hours.' },
  contact: { label: 'Contact', hint: 'Shown from your branches.' },
  photos: { label: 'Photos', hint: 'Pictures of your clinic.' },
  questions: {
    label: 'Questions',
    hint: 'What patients often ask, with answers.',
  },
  steps: {
    label: 'First visit',
    hint: 'What happens at the clinic, in numbered steps.',
  },
  reasons: {
    label: 'What brings you in?',
    hint: 'Common problems, each with a service and its fee.',
  },
};

/** A row for a new problem, with an id that no other row has. */
export function newReason(
  items: { id: string }[],
): Extract<SiteSection, { type: 'reasons' }>['items'][number] {
  let next = items.length + 1;
  while (items.some(({ id }) => id === `r${next}`)) next += 1;
  return { id: `r${next}`, title: {}, text: {} };
}

export function newSection(type: SectionType, id: string): SiteSection {
  switch (type) {
    case 'intro':
      return {
        id,
        type,
        photo: null,
        buttons: ['queue', 'call', 'directions'],
      };
    case 'text':
      return { id, type, photo: null };
    case 'list':
      return { id, type, items: [{}] };
    case 'photos':
      return { id, type, photos: [] };
    case 'questions':
      return { id, type, items: [{ question: {}, answer: {} }] };
    case 'steps':
      return { id, type, items: [{ title: {}, text: {} }] };
    case 'reasons':
      return { id, type, items: [newReason([])] };
    default:
      return { id, type };
  }
}

const isFixed = (id: string) =>
  (fixedSitePages as readonly string[]).includes(id);
/** A page the clinic added, so it can also be deleted. */
export const isAddedPage = ({ id }: SitePage) => !isFixed(id);

const editPage = (
  content: SiteContent,
  pageId: string,
  edit: (page: SitePage) => SitePage,
): SiteContent => ({
  ...content,
  pages: content.pages.map((page) => (page.id === pageId ? edit(page) : page)),
});

/** Replaces the section, or adds it at the end when it is new. */
export const saveSection = (
  content: SiteContent,
  pageId: string,
  section: SiteSection,
) =>
  editPage(content, pageId, (page) => ({
    ...page,
    sections: page.sections.some(({ id }) => id === section.id)
      ? page.sections.map((item) => (item.id === section.id ? section : item))
      : [...page.sections, section],
  }));

export const removeSection = (
  content: SiteContent,
  pageId: string,
  sectionId: string,
) =>
  editPage(content, pageId, (page) => ({
    ...page,
    sections: page.sections.filter(({ id }) => id !== sectionId),
  }));

/** Moves an item up (-1) or down (1). At the end of the list it stays. */
export function moveItem<T>(items: T[], index: number, by: number) {
  const target = index + by;
  const item = items[index];
  if (item === undefined || target < 0 || target >= items.length) return items;
  const next = items.toSpliced(index, 1);
  next.splice(target, 0, item);
  return next;
}

export const moveSection = (
  content: SiteContent,
  pageId: string,
  sectionId: string,
  by: number,
) =>
  editPage(content, pageId, (page) => ({
    ...page,
    sections: moveItem(
      page.sections,
      page.sections.findIndex(({ id }) => id === sectionId),
      by,
    ),
  }));

export const savePage = (
  content: SiteContent,
  pageId: string,
  values: Partial<SitePage>,
) => editPage(content, pageId, (page) => ({ ...page, ...values }));

export const removePage = (content: SiteContent, pageId: string) => ({
  ...content,
  pages: content.pages.filter(({ id }) => id !== pageId),
});

/** An address made from the title that no other page of the site has. */
export function pageSlug(content: SiteContent, title: string) {
  const taken = [
    ...siteLanguages,
    ...fixedSitePages,
    ...content.pages.map(({ slug }) => slug),
  ] as string[];
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 50)
      .replace(/^-|-$/g, '') || 'page';
  let slug = base;
  for (let next = 2; taken.includes(slug); next += 1) slug = `${base}-${next}`;
  return slug;
}

/** Terms and Privacy stay last. */
export function addPage(content: SiteContent, page: SitePage): SiteContent {
  const terms = content.pages.findIndex(({ id }) => id === 'terms');
  return { ...content, pages: content.pages.toSpliced(terms, 0, page) };
}

export const setLanguage = (
  content: SiteContent,
  language: SiteLanguage,
  on: boolean,
): SiteContent => ({
  ...content,
  // The menu lists languages in one order on every site.
  languages: siteLanguages.filter((code) =>
    code === language ? on : content.languages.includes(code),
  ),
});
