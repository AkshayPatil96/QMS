import type { SiteContent } from '@qms/types';
import { homeTierPages } from '@qms/validation';

/** What visitors get: no hidden pages or sections, and only what the tier has. */
export function visibleSite(
  content: SiteContent,
  tier: 'HOME' | 'FULL',
): SiteContent {
  return {
    ...content,
    pages: content.pages
      .filter(
        ({ id, hidden }) =>
          !hidden && (tier === 'FULL' || homeTierPages.includes(id)),
      )
      .map((page) => ({
        ...page,
        sections: page.sections.filter(({ hidden }) => !hidden),
      })),
  };
}

export const sitePhotoIds = ({ pages }: SiteContent) => [
  ...new Set(
    pages
      .flatMap(({ sections }) => sections)
      .flatMap((section) =>
        section.type === 'photos'
          ? section.photos
          : 'photo' in section && section.photo
            ? [section.photo]
            : [],
      )
      .map(({ id }) => id),
  ),
];

/** Gives each doctor a page address. The second Dr. Rao gets dr-rao-2. */
export function doctorSlugs(doctors: { id: string; displayName: string }[]) {
  const taken = new Set<string>();
  return new Map(
    doctors.map(({ id, displayName }) => {
      const name =
        displayName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'doctor';
      let slug = name;
      for (let next = 2; taken.has(slug); next += 1) slug = `${name}-${next}`;
      taken.add(slug);
      return [id, slug];
    }),
  );
}
