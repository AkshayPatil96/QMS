import type {
  PublicSiteService,
  SiteLanguage,
  SiteText,
  Translations,
} from '@qms/types';
import { formatFee } from './presentation.ts';

export const languageNames: Record<SiteLanguage, string> = {
  en: 'English',
  mr: 'मराठी',
  hi: 'हिंदी',
};

// Words every public clinic page uses, on the rate card and the website.
// ponytail: three fixed languages; move to message files if the dashboard gets translated.
export const clinicWords = {
  en: {
    branch: 'Branch',
    services: 'Services and fees',
    doctors: 'Doctors',
    free: 'Free',
    ask: 'Ask at reception',
    registration: 'Registration',
    number: 'Registration number',
    authority: 'Issued by',
    validUntil: 'Valid until',
    book: 'Join the queue',
    hours: 'Opening hours',
    directions: 'Directions',
  },
  mr: {
    branch: 'शाखा',
    services: 'सेवा आणि शुल्क',
    doctors: 'डॉक्टर',
    free: 'मोफत',
    ask: 'स्वागत कक्षात विचारा',
    registration: 'नोंदणी',
    number: 'नोंदणी क्रमांक',
    authority: 'जारीकर्ता',
    validUntil: 'वैधता',
    book: 'रांगेत सामील व्हा',
    hours: 'कामकाजाची वेळ',
    directions: 'नकाशावर पहा',
  },
  hi: {
    branch: 'शाखा',
    services: 'सेवाएँ और शुल्क',
    doctors: 'डॉक्टर',
    free: 'निःशुल्क',
    ask: 'रिसेप्शन पर पूछें',
    registration: 'पंजीकरण',
    number: 'पंजीकरण संख्या',
    authority: 'जारीकर्ता',
    validUntil: 'वैधता',
    book: 'कतार में शामिल हों',
    hours: 'खुलने का समय',
    directions: 'नक्शे पर देखें',
  },
} satisfies Record<SiteLanguage, Record<string, string>>;

export const siteWords = {
  en: {
    menu: 'Menu',
    skip: 'Skip to content',
    languages: 'Language',
    timings: 'Timings',
    today: (weekday: string) => `${weekday} timings`,
    contact: 'Contact',
    photos: 'Photos',
    questions: 'Questions',
    steps: 'Your first visit',
    reasons: 'What brings you in?',
    call: 'Call',
    qualifications: 'Qualifications',
    allDoctors: 'See all doctors',
    missing: 'Page not found',
    missingText: 'This page may have moved. Start again from the home page.',
    home: 'Go to the home page',
    gone: 'This website is not available',
    goneText: 'Check the address and try again.',
    failed: 'This page did not load',
    failedText: 'Wait a minute, then try again.',
    retry: 'Try again',
    demo: (clinic: string) =>
      `This is a demo. ${clinic} is not a real clinic. Your website will be designed from your own ideas.`,
  },
  mr: {
    menu: 'मेनू',
    skip: 'थेट मजकुराकडे जा',
    languages: 'भाषा',
    timings: 'वेळा',
    today: (weekday: string) => `${weekday}च्या वेळा`,
    contact: 'संपर्क',
    photos: 'छायाचित्रे',
    questions: 'प्रश्नोत्तरे',
    steps: 'तुमची पहिली भेट',
    reasons: 'तुम्हाला काय त्रास आहे?',
    call: 'कॉल करा',
    qualifications: 'शैक्षणिक पात्रता',
    allDoctors: 'सर्व डॉक्टर पहा',
    missing: 'हे पान सापडले नाही',
    missingText: 'हे पान हलवले गेले असू शकते. मुख्यपृष्ठापासून पुन्हा सुरुवात करा.',
    home: 'मुख्यपृष्ठावर जा',
    gone: 'ही वेबसाइट उपलब्ध नाही',
    goneText: 'पत्ता तपासून पुन्हा प्रयत्न करा.',
    failed: 'हे पान उघडले नाही',
    failedText: 'एक मिनिट थांबून पुन्हा प्रयत्न करा.',
    retry: 'पुन्हा प्रयत्न करा',
    demo: (clinic: string) =>
      `हा नमुना आहे. ${clinic} हे खरे क्लिनिक नाही. तुमची वेबसाइट तुमच्या कल्पनेनुसार बनवली जाईल.`,
  },
  hi: {
    menu: 'मेनू',
    skip: 'सीधे मुख्य जानकारी पर जाएँ',
    languages: 'भाषा',
    timings: 'समय',
    today: (weekday: string) => `${weekday} का समय`,
    contact: 'संपर्क',
    photos: 'तस्वीरें',
    questions: 'सवाल-जवाब',
    steps: 'आपकी पहली विज़िट',
    reasons: 'आपको क्या परेशानी है?',
    call: 'कॉल करें',
    qualifications: 'शैक्षणिक योग्यता',
    allDoctors: 'सभी डॉक्टर देखें',
    missing: 'यह पेज नहीं मिला',
    missingText: 'हो सकता है यह पेज हट गया हो। होम पेज से फिर शुरू करें।',
    home: 'होम पेज पर जाएँ',
    gone: 'यह वेबसाइट उपलब्ध नहीं है',
    goneText: 'पता जाँचकर फिर कोशिश करें।',
    failed: 'यह पेज नहीं खुला',
    failedText: 'एक मिनट रुककर फिर कोशिश करें।',
    retry: 'फिर कोशिश करें',
    demo: (clinic: string) =>
      `यह एक नमूना है। ${clinic} असली क्लिनिक नहीं है। आपकी वेबसाइट आपके विचारों के अनुसार बनाई जाएगी।`,
  },
} satisfies Record<
  SiteLanguage,
  Record<string, string | ((name: string) => string)>
>;

/** Reads a field in one language. English stays in the record itself. */
export const sayIn =
  (lang: SiteLanguage) =>
  <F extends string>(
    record: { translations: Translations<F> } & Partial<
      Record<F, string | null>
    >,
    field: F,
  ) =>
    (lang !== 'en' && record.translations?.[lang]?.[field]) ||
    record[field] ||
    '';

export const textIn = (text: SiteText | undefined, lang: SiteLanguage) =>
  text?.[lang] || text?.en || '';

export const feeText = (paise: number | null, lang: SiteLanguage) =>
  paise === null
    ? clinicWords[lang].ask
    : paise === 0
      ? clinicWords[lang].free
      : (formatFee(paise) ?? '');

/** One line for what a service costs at any branch and with any doctor. */
export function feeRange(
  { offers }: Pick<PublicSiteService, 'offers'>,
  lang: SiteLanguage,
) {
  const fees = offers
    .flatMap(({ feePaise, doctors }) => [
      feePaise,
      ...doctors.map((doctor) => doctor.feePaise),
    ])
    .filter((fee) => fee !== null);
  if (!fees.length) return feeText(null, lang);
  const [low, high] = [Math.min(...fees), Math.max(...fees)];
  return low === high
    ? feeText(low, lang)
    : `${feeText(low, lang)}–${feeText(high, lang)}`;
}

// Fees, phone numbers and times use 0-9, so dates do too.
export const dayText = (value: string, lang: SiteLanguage) =>
  new Intl.DateTimeFormat(`${lang}-IN-u-nu-latn`, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(value));
