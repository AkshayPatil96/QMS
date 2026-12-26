import type { SiteContent, SitePhoto, SiteSection } from '@qms/types';

/** The clinic's own photos. Library photos have no file or description here. */
export const sectionPhotos = (section: SiteSection): SitePhoto[] =>
  section.type === 'photos'
    ? section.photos
    : 'photo' in section && section.photo && 'id' in section.photo
      ? [section.photo]
      : [];

export const sitePhotoIds = ({ pages }: SiteContent) => [
  ...new Set(
    pages
      .flatMap(({ sections }) => sections)
      .flatMap(sectionPhotos)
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
