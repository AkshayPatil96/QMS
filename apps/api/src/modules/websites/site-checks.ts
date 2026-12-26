import type {
  LiveSite,
  SiteFinding,
  SiteLanguage,
  SiteSection,
  SiteText,
} from '@qms/types';
import { visibleSite } from '@qms/validation';
import { withoutDoctors } from '@qms/validation/site-template';
import { sectionPhotos } from './site-content.js';

// Words the National Medical Commission's advertising guidelines name, and
// close relatives. This catches obvious problems only: a list cannot judge
// meaning, so a match is a warning and no match proves nothing.
// In Marathi and Hindi, \p{L}* allows endings such as सवलतीत.
const riskyPhrases: { reads: string; phrases: string[] }[] = [
  {
    reads: 'a claim about being better than others',
    phrases: [
      'best',
      '(?<!(?:shop|room|plot|flat|gala|block|building|house|ward|floor|survey|gate|unit|office|sector|wing|lane|phase|clinic) )no\\.? ?1',
      'number one',
      '#1',
      'leading(?! to| cause| up)',
      'top[- ](?:class|notch|quality|rated|most|doctors?|dentists?|specialists?|surgeons?|clinics?|hospitals?)',
      'world[- ]class',
      'renowned',
      'famous',
      'finest',
      'unmatched',
      'unparalleled',
      'award[- ]winning',
      'most (?:trusted|experienced|advanced|popular|successful)',
      'सर्वोत्तम\\p{L}*',
      'सर्वोत्कृष्ट\\p{L}*',
      'सर्वश्रेष्ठ\\p{L}*',
      'सर्वात (?:चांगल|उत्तम|मोठ|विश्वास)\\p{L}*',
      'सबसे (?:अच्छ|बेहतर|बढ़िया|बड़|भरोसेमंद)\\p{L}*',
      'नंबर (?:1|१|वन|एक)',
      'एक नंबर',
      'क्रमांक एक',
      'अग्रगण्य',
      'अग्रणी',
      'सुप्रसिद्ध',
      'प्रसिद्ध',
      'मशहूर',
      'जागतिक दर्जा\\p{L}*',
      'विश्वस्तरीय',
    ],
  },
  {
    reads: 'a promise about the result',
    phrases: [
      'guarantee[ds]?',
      'painless(?:ly)?',
      'pain[- ]free',
      'risk[- ]free',
      'safest',
      '100 ?(?:%|percent|per cent)',
      '(?:no|without|zero) side[- ]effects?',
      'miracle',
      'cure[sd]?',
      'permanent (?:solution|relief|treatment)',
      'हमी(?:सह|ने|ची|चा|चे)?',
      'खात्रीशीर',
      'ग[ॅ]?रंटी\\p{L}*',
      'गारंटी\\p{L}*',
      'वेदना(?:रहित|मुक्त|विरहित)',
      'वेदनेशिवाय',
      'दर्द ?(?:रहित|मुक्त)',
      'बिना दर्द',
      '(?:100|१००) ?(?:%|टक्के|प्रतिशत)',
      'शत[- ]?प्रतिशत',
      'रामबाण',
      'चमत्कार\\p{L}*',
      'कायमचा इलाज',
      '(?:पक्का|स्थायी) इलाज',
      'जड़ से (?:खत्म|इलाज)',
    ],
  },
  {
    reads: 'patient stories or results',
    phrases: [
      'testimonials?',
      '(?:patient|google|customer|our)s? reviews?',
      'reviews? (?:from|by) (?:our )?(?:patients?|customers?)',
      '(?:patient|success) stor(?:y|ies)',
      'success rates?',
      'before[- ]and[- ]after (?:photos?|pictures?|images?|results?)',
      '(?:5|five)[- ]star',
      '(?:happy|satisfied) (?:patients?|customers?|smiles)',
      'रुग्णांचे (?:अनुभव|अभिप्राय)',
      'रुग्णांच्या प्रतिक्रिया',
      'मरीजों (?:के अनुभव|की राय|की प्रतिक्रिया)',
      'यशाचे प्रमाण',
      'सफलता दर',
    ],
  },
  {
    reads: 'an offer to attract patients',
    phrases: [
      'discounts?',
      'discounted',
      'coupons?',
      'cashback',
      '(?:special|limited|festive|festival|exclusive) offers?',
      'limited[- ]time',
      '\\d+ ?% off',
      'free (?:check[- ]?ups?|consultations?|camps?|tests?|screenings?|treatments?)',
      'cheapest',
      'lowest (?:prices?|fees?|costs?|rates?)',
      'सवलत\\p{L}*',
      'डिस्काउंट\\p{L}*',
      'ऑफर\\p{L}*',
      'छूट',
      'मोफत (?:तपासणी|सल्ला|शिबिर|उपचार)\\p{L}*',
      '(?:मुफ्त|निःशुल्क|निशुल्क) (?:जाँच|जांच|परामर्श|सलाह|शिविर|इलाज)',
      'कूपन\\p{L}*',
    ],
  },
];

// Hindi and Marathi can be typed with or without the dot under a letter, and
// with joiners that nobody sees.
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u093c\u200c\u200d]/g, '')
    .replace(/\s+/g, ' ');

// \b only knows English letters, so word edges are spelled out. Vowel signs
// are marks (\p{M}), not letters.
const riskyPatterns = riskyPhrases.map(({ reads, phrases }) => ({
  reads,
  pattern: new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}])(?:${phrases
      .map((phrase) => plain(phrase).replaceAll('\\p{L}*', '[\\p{L}\\p{M}]*'))
      .join('|')})(?![\\p{L}\\p{M}\\p{N}])`,
    'giu',
  ),
}));

/** Words that doctors may not use in advertising, in any of the languages. */
export function riskyWords(text: string) {
  const words = plain(text);
  return riskyPatterns.flatMap(({ reads, pattern }) =>
    [
      ...new Set(
        [...words.matchAll(pattern)].map(([word]) => word.toLowerCase()),
      ),
    ].map((word) => ({ word, reads })),
  );
}

const languageNames: Record<SiteLanguage, string> = {
  en: 'English',
  mr: 'Marathi',
  hi: 'Hindi',
};

const sectionTexts = (section: SiteSection) =>
  [
    section.heading,
    'text' in section ? section.text : undefined,
    ...sectionPhotos(section).map(({ description }) => description),
    ...(section.type === 'list' ? section.items : []),
    ...(section.type === 'questions'
      ? section.items.flatMap(({ question, answer }) => [question, answer])
      : []),
    ...(section.type === 'steps' || section.type === 'reasons'
      ? section.items.flatMap(({ title, text }) => [title, text])
      : []),
    section.type === 'reasons' ? section.emergency : undefined,
  ].filter((text) => text !== undefined);

const values = (text: SiteText) => Object.values(text).filter(Boolean);
const count = (number: number, one: string, many: string) =>
  `${number} ${number === 1 ? one : many}`;

function wordFindings(
  texts: string[],
  where: Pick<SiteFinding, 'pageId' | 'sectionId'>,
  place = '',
) {
  const found = new Map(
    texts.flatMap(riskyWords).map(({ word, reads }) => [word, reads]),
  );
  return [...found].map(([word, reads]): SiteFinding => ({
    kind: 'WORDS',
    message: `“${word}”${place} reads as ${reads}`,
    ...where,
  }));
}

/** What a person should look at before this site goes live. */
export function siteFindings(site: LiveSite): SiteFinding[] {
  const { pages, languages } = visibleSite(site.content, site.tier);
  const findings: SiteFinding[] = [];

  for (const { id: pageId, title, description, sections } of pages) {
    const parts = [
      { texts: [title, ...(description ? [description] : [])] },
      ...sections.map((section) => ({
        sectionId: section.id,
        texts: sectionTexts(section),
      })),
    ];
    // Our Terms say that a token does not guarantee an exact time.
    if (!['terms', 'privacy'].includes(pageId))
      for (const { texts, ...section } of parts)
        findings.push(
          ...wordFindings(texts.flatMap(values), { pageId, ...section }),
        );

    for (const language of languages) {
      const missing = parts.flatMap(({ texts, ...section }) =>
        texts
          .filter((text) => values(text).length && !text[language])
          .map(() => section),
      );
      if (missing.length)
        findings.push({
          kind: 'TRANSLATION',
          message:
            `${count(missing.length, 'text has', 'texts have')} no ${languageNames[language]}` +
            (language === 'en'
              ? ', so visitors who read English won’t see it'
              : '. Visitors see the English instead'),
          pageId,
          ...missing[0],
        });
    }

    for (const section of sections) {
      const unnamed = sectionPhotos(section).filter(
        ({ description }) => !description?.en,
      ).length;
      if (unnamed)
        findings.push({
          kind: 'PHOTO',
          message: `${count(unnamed, 'photo has', 'photos have')} no description for people who can’t see it`,
          pageId,
          sectionId: section.id,
        });
    }
  }

  const shows = (type: SiteSection['type']) =>
    pages.some(({ sections }) =>
      sections.some((section) => section.type === type),
    );
  if (shows('services'))
    for (const service of site.services) {
      const texts = [service, ...service.offers].flatMap(
        ({ translations, ...text }) => [
          'description' in text ? text.description : text.feeNote,
          'name' in text ? text.name : null,
          ...Object.values(translations ?? {}).flatMap((item) =>
            Object.values(item),
          ),
        ],
      );
      findings.push(
        ...wordFindings(
          texts.filter((text) => typeof text === 'string'),
          {},
          ` in the service ${service.name}`,
        ),
      );
    }

  // Labs and physiotherapy centres list people who are not doctors.
  const hasDoctors = site.branches.some(
    ({ establishmentType }) =>
      !establishmentType || !withoutDoctors.includes(establishmentType),
  );
  if (hasDoctors && shows('doctors'))
    for (const { displayName, registrationNumber } of site.doctors)
      if (!registrationNumber)
        findings.push({
          kind: 'REGISTRATION',
          message: `${displayName} has no registration number`,
        });
  return findings;
}
