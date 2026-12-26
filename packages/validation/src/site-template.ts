// The first version of a clinic's site. Kept out of the main entry because the
// text below is long and only the server needs it.
import type { z } from 'zod';
import type {
  siteContentSchema,
  siteDesigns,
  siteLanguages,
  sitePictures,
} from './site';

type SiteContent = z.input<typeof siteContentSchema>;
type Page = SiteContent['pages'][number];
type Section = Page['sections'][number];
// Leaves the id off each kind of section on its own.
type NewSection = Section extends infer S
  ? S extends Section
    ? Omit<S, 'id'>
    : never
  : never;
type Text = { en?: string; mr?: string; hi?: string };
type AllLanguages = Record<(typeof siteLanguages)[number], string>;

const t = (en: string, mr: string, hi: string): AllLanguages => ({
  en,
  mr,
  hi,
});

const kinds: Record<string, AllLanguages> = {
  CLINIC: t('Clinic', 'क्लिनिक', 'क्लिनिक'),
  DENTAL_CLINIC: t('Dental clinic', 'दंत चिकित्सालय', 'दंत चिकित्सालय'),
  PHYSIOTHERAPY: t('Physiotherapy centre', 'फिजिओथेरपी केंद्र', 'फिजियोथेरेपी केंद्र'),
  AYUSH: t('AYUSH clinic', 'आयुष चिकित्सालय', 'आयुष चिकित्सालय'),
  DIAGNOSTIC_LAB: t('Diagnostic laboratory', 'पॅथॉलॉजी लॅब', 'पैथोलॉजी लैब'),
  IMAGING_CENTRE: t('Imaging centre', 'इमेजिंग केंद्र', 'इमेजिंग केंद्र'),
  DAY_CARE: t('Day-care centre', 'डे-केअर केंद्र', 'डे-केयर केंद्र'),
  NURSING_HOME: t('Nursing home', 'नर्सिंग होम', 'नर्सिंग होम'),
  HOSPITAL: t('Hospital', 'रुग्णालय', 'अस्पताल'),
};
/** People here are often not doctors, so the page is not called Doctors. */
export const withoutDoctors: readonly string[] = [
  'PHYSIOTHERAPY',
  'DIAGNOSTIC_LAB',
  'IMAGING_CENTRE',
];

/** The drawings that suit each type. The others get the general ones. */
const pictures: Record<string, (typeof sitePictures)[number]> = {
  DENTAL_CLINIC: 'dental',
  PHYSIOTHERAPY: 'physiotherapy',
  AYUSH: 'ayurveda',
  DIAGNOSTIC_LAB: 'laboratory',
};

const contactHeading = t('Contact', 'संपर्क', 'संपर्क');

// True at any clinic, whether or not it uses tokens.
const firstVisit: NewSection = {
  type: 'steps',
  heading: t('Your first visit', 'तुमची पहिली भेट', 'आपकी पहली विज़िट'),
  items: [
    {
      title: t('Bring your papers', 'कागदपत्रे सोबत आणा', 'कागज़ात साथ लाएँ'),
      text: t(
        'Old prescriptions, test reports and the medicines you take now.',
        'जुनी औषधचिठ्ठी, तपासणी अहवाल आणि सध्या घेत असलेली औषधे.',
        'पुराने पर्चे, जाँच रिपोर्ट और अभी ली जा रही दवाएँ।',
      ),
    },
    {
      title: t('Tell us at reception', 'स्वागत कक्षात सांगा', 'रिसेप्शन पर बताएँ'),
      text: t(
        'Give your name and phone number, and say what you came for.',
        'तुमचे नाव, फोन नंबर आणि येण्याचे कारण सांगा.',
        'अपना नाम, फ़ोन नंबर और आने का कारण बताएँ।',
      ),
    },
    {
      title: t('Ask your questions', 'तुमचे प्रश्न विचारा', 'अपने सवाल पूछें'),
      text: t(
        'Ask anything about your visit and what it costs.',
        'तुमच्या भेटीबद्दल आणि खर्चाबद्दल काहीही विचारा.',
        'अपनी विज़िट और उसके खर्च के बारे में कुछ भी पूछें।',
      ),
    },
  ],
};

type Clause = [heading: AllLanguages, text: AllLanguages];

// Template wording, not legal advice. Every clinic reads and approves it
// before its first publish.
const terms = (name: AllLanguages): Clause[] => [
  [
    t('About this website', 'या वेबसाइटविषयी', 'इस वेबसाइट के बारे में'),
    t(
      `This website gives general information about ${name.en}: its doctors, services, fees, timings and contact details.`,
      `या वेबसाइटवर ${name.mr} विषयी सर्वसाधारण माहिती दिली आहे: डॉक्टर, सेवा, शुल्क, वेळा आणि संपर्काचा तपशील.`,
      `इस वेबसाइट पर ${name.hi} के बारे में सामान्य जानकारी दी गई है: डॉक्टर, सेवाएँ, शुल्क, समय और संपर्क विवरण।`,
    ),
  ],
  [
    t('Not medical advice', 'वैद्यकीय सल्ला नाही', 'चिकित्सकीय सलाह नहीं'),
    t(
      'Nothing here is medical advice, a diagnosis or a prescription. See a doctor about your health. In an emergency call 112, or 108 for an ambulance, or go to the nearest hospital.',
      'येथील माहिती म्हणजे वैद्यकीय सल्ला, निदान किंवा औषधोपचार नाही. आरोग्याच्या तक्रारीसाठी डॉक्टरांना भेटा. आपत्कालीन परिस्थितीत 112 किंवा रुग्णवाहिकेसाठी 108 वर कॉल करा किंवा जवळच्या रुग्णालयात जा.',
      'यहाँ दी गई जानकारी चिकित्सकीय सलाह, निदान या दवा का पर्चा नहीं है। अपनी सेहत के लिए डॉक्टर से मिलें। आपात स्थिति में 112 पर, या एम्बुलेंस के लिए 108 पर कॉल करें, या नज़दीकी अस्पताल जाएँ।',
    ),
  ],
  [
    t('Fees and timings', 'शुल्क आणि वेळा', 'शुल्क और समय'),
    t(
      'Fees and timings can change. Tests, medicines and procedures may cost extra. Please confirm at reception.',
      'शुल्क आणि वेळा बदलू शकतात. तपासण्या, औषधे आणि उपचारांसाठी वेगळे शुल्क लागू शकते. कृपया स्वागत कक्षात खात्री करून घ्या.',
      'शुल्क और समय बदल सकते हैं। जाँच, दवाओं और प्रक्रियाओं का शुल्क अलग हो सकता है। कृपया रिसेप्शन पर पुष्टि कर लें।',
    ),
  ],
  [
    t('Online tokens', 'ऑनलाइन टोकन', 'ऑनलाइन टोकन'),
    t(
      'If you take a token online, it keeps your place in the queue. It does not promise an exact time, and urgent patients may be seen first.',
      'ऑनलाइन टोकन घेतल्यास रांगेतील तुमची जागा राखली जाते. नेमक्या वेळेची हमी नसते, आणि तातडीच्या रुग्णांना आधी तपासले जाऊ शकते.',
      'ऑनलाइन टोकन लेने पर कतार में आपकी जगह सुरक्षित रहती है। इससे सटीक समय की गारंटी नहीं मिलती, और ज़रूरी मामलों वाले मरीज़ों को पहले देखा जा सकता है।',
    ),
  ],
  [
    t('Other websites', 'इतर वेबसाइट', 'दूसरी वेबसाइटें'),
    t(
      'Some links open other services, such as Google Maps. Their own terms apply there.',
      'काही लिंक Google Maps सारख्या इतर सेवा उघडतात. तेथे त्यांच्या अटी लागू होतात.',
      'कुछ लिंक Google Maps जैसी दूसरी सेवाएँ खोलते हैं। वहाँ उनकी अपनी शर्तें लागू होती हैं।',
    ),
  ],
  [
    contactHeading,
    t(
      'For questions about these terms, call or visit us. The contact details are on this website.',
      'या अटींविषयी प्रश्न असल्यास आम्हाला फोन करा किंवा भेट द्या. संपर्काचा तपशील या वेबसाइटवर आहे.',
      'इन शर्तों के बारे में सवाल हों तो हमें फ़ोन करें या यहाँ आएँ। संपर्क विवरण इस वेबसाइट पर है।',
    ),
  ],
];

const privacy: Clause[] = [
  [
    t('On this website', 'या वेबसाइटवर', 'इस वेबसाइट पर'),
    t(
      'This website sets no cookies and has no advertising or visitor tracking. Its servers may briefly keep technical details, such as your IP address, to keep the site safe.',
      'ही वेबसाइट कुकीज वापरत नाही आणि त्यावर जाहिराती किंवा अभ्यागतांचा मागोवा नाही. वेबसाइट सुरक्षित ठेवण्यासाठी आयपी पत्त्यासारखे तांत्रिक तपशील सर्व्हरवर थोड्या काळासाठी ठेवले जाऊ शकतात.',
      'यह वेबसाइट कुकीज़ का इस्तेमाल नहीं करती और इस पर विज्ञापन या विज़िटर ट्रैकिंग नहीं है। वेबसाइट को सुरक्षित रखने के लिए आईपी पते जैसी तकनीकी जानकारी सर्वर पर कुछ समय के लिए रखी जा सकती है।',
    ),
  ],
  [
    t('When you take a token', 'टोकन घेताना', 'टोकन लेते समय'),
    t(
      'The token page asks for your name and, if you like, your phone number. The clinic uses them to manage the queue and to reach you about your visit. The company that runs the queue system stores them for the clinic.',
      'टोकनच्या पानावर तुमचे नाव आणि, तुमची इच्छा असल्यास, फोन नंबर विचारला जातो. रांगेचे व्यवस्थापन करण्यासाठी आणि तुमच्या भेटीविषयी संपर्क साधण्यासाठी क्लिनिक त्यांचा वापर करते. रांग व्यवस्थापन प्रणाली चालवणारी कंपनी ही माहिती क्लिनिकसाठी साठवते.',
      'टोकन पेज पर आपका नाम और, अगर आप चाहें तो, फ़ोन नंबर पूछा जाता है। क्लिनिक इनका इस्तेमाल कतार संभालने और आपकी विज़िट के बारे में संपर्क करने के लिए करता है। कतार प्रणाली चलाने वाली कंपनी यह जानकारी क्लिनिक के लिए सुरक्षित रखती है।',
    ),
  ],
  [
    t('Who can see it', 'ही माहिती कोण पाहू शकते', 'यह जानकारी कौन देख सकता है'),
    t(
      'Only the clinic’s staff and that company can see these details. They are not sold or used for advertising.',
      'ही माहिती फक्त क्लिनिकचे कर्मचारी आणि ती कंपनी पाहू शकतात. ती विकली जात नाही किंवा जाहिरातीसाठी वापरली जात नाही.',
      'यह जानकारी केवल क्लिनिक के कर्मचारी और वही कंपनी देख सकते हैं। इसे बेचा नहीं जाता और न ही विज्ञापन के लिए इस्तेमाल किया जाता है।',
    ),
  ],
  [
    t('Your medical details', 'तुमची वैद्यकीय माहिती', 'आपकी चिकित्सकीय जानकारी'),
    t(
      'This website does not ask about your health. What you tell your doctor during a visit is kept by the clinic as a medical record.',
      'ही वेबसाइट तुमच्या आरोग्याविषयी माहिती विचारत नाही. भेटीदरम्यान तुम्ही डॉक्टरांना दिलेली माहिती क्लिनिक वैद्यकीय नोंद म्हणून जतन करते.',
      'यह वेबसाइट आपकी सेहत के बारे में नहीं पूछती। विज़िट के दौरान आप डॉक्टर को जो बताते हैं, उसे क्लिनिक चिकित्सकीय रिकॉर्ड के रूप में रखता है।',
    ),
  ],
  [
    t('Your rights', 'तुमचे हक्क', 'आपके अधिकार'),
    t(
      'You can ask the clinic to show, correct or delete the personal details it holds about you. If you are not satisfied with the answer, you can complain to the Data Protection Board of India.',
      'क्लिनिककडे असलेली तुमची वैयक्तिक माहिती पाहण्याची, दुरुस्त करण्याची किंवा हटवण्याची विनंती तुम्ही करू शकता. उत्तराने समाधान न झाल्यास तुम्ही भारतीय डेटा संरक्षण मंडळाकडे तक्रार करू शकता.',
      'आप क्लिनिक से अपनी निजी जानकारी दिखाने, सुधारने या हटाने के लिए कह सकते हैं। जवाब से संतुष्ट न हों तो आप भारतीय डेटा संरक्षण बोर्ड में शिकायत कर सकते हैं।',
    ),
  ],
  [
    contactHeading,
    t(
      'For questions about your details, call or visit us. The contact details are on this website.',
      'तुमच्या माहितीविषयी प्रश्न असल्यास आम्हाला फोन करा किंवा भेट द्या. संपर्काचा तपशील या वेबसाइटवर आहे.',
      'अपनी जानकारी के बारे में सवाल हों तो हमें फ़ोन करें या यहाँ आएँ। संपर्क विवरण इस वेबसाइट पर है।',
    ),
  ],
];

const inAll = (text: Text, fallback = ''): AllLanguages => {
  const en = text.en || fallback;
  return { en, mr: text.mr || en, hi: text.hi || en };
};

/** Every page, filled in from what we already know about the clinic. */
export function starterSite(clinic: {
  design: (typeof siteDesigns)[number];
  languages: (typeof siteLanguages)[number][];
  name: Text;
  city: Text;
  establishmentType?: string | null;
}): SiteContent {
  const name = inAll(clinic.name);
  const city = inAll(clinic.city);
  const type = clinic.establishmentType ?? 'CLINIC';
  const kind = kinds[type] ?? kinds.CLINIC!;
  const tagline = t(
    `${kind.en} in ${city.en}`,
    `${city.mr} येथील ${kind.mr}`,
    `${city.hi} में ${kind.hi}`,
  );
  const people = withoutDoctors.includes(type)
    ? t('Our team', 'आमची टीम', 'हमारी टीम')
    : t('Doctors', 'डॉक्टर', 'डॉक्टर');
  const timings = t('Timings', 'वेळा', 'समय');
  const page = (
    id: string,
    title: AllLanguages,
    sections: NewSection[],
    more?: Partial<Page>,
  ): Page => ({
    id,
    slug: id === 'home' ? '' : id,
    title,
    sections: sections.map(
      (section, index) => ({ id: `s${index + 1}`, ...section }) as Section,
    ),
    ...more,
  });
  const clauses = (list: Clause[]) =>
    list.map(([heading, text]): NewSection => ({
      type: 'text',
      heading,
      text,
      photo: null,
    }));
  return {
    design: clinic.design,
    pictures: pictures[type] ?? 'general',
    languages: clinic.languages,
    pages: [
      page(
        'home',
        t('Home', 'मुख्यपृष्ठ', 'होम'),
        [
          {
            type: 'intro',
            heading: name,
            text: tagline,
            photo: null,
            buttons: ['queue', 'call', 'directions'],
          },
          { type: 'doctors', heading: people },
          { type: 'services' },
          firstVisit,
          { type: 'timings', heading: timings },
          { type: 'contact', heading: contactHeading },
        ],
        {
          description: t(
            `${tagline.en}. Doctors, fees, timings and directions.`,
            `${tagline.mr}. डॉक्टर, शुल्क, वेळा आणि पत्ता.`,
            `${tagline.hi}। डॉक्टर, शुल्क, समय और पता।`,
          ),
        },
      ),
      page('about', t('About', 'आमच्याविषयी', 'हमारे बारे में'), [
        {
          type: 'text',
          text: t(
            `${name.en} is in ${city.en}. Our qualifications, registration numbers, fees and timings are all on this website.`,
            `${name.mr} ${city.mr} येथे आहे. आमची शैक्षणिक पात्रता, नोंदणी क्रमांक, शुल्क आणि वेळा या वेबसाइटवर दिल्या आहेत.`,
            `${name.hi} ${city.hi} में है। हमारी योग्यता, पंजीकरण संख्या, शुल्क और समय इस वेबसाइट पर दिए गए हैं।`,
          ),
          photo: null,
        },
        { type: 'doctors', heading: people },
      ]),
      page('doctors', people, [{ type: 'doctors' }]),
      page('services', t('Services and fees', 'सेवा आणि शुल्क', 'सेवाएँ और शुल्क'), [
        { type: 'services' },
      ]),
      page(
        'gallery',
        t('Photos', 'छायाचित्रे', 'तस्वीरें'),
        [{ type: 'photos', photos: [] }],
        { hidden: true },
      ),
      page(
        'faq',
        t('Questions', 'प्रश्नोत्तरे', 'सवाल-जवाब'),
        [{ type: 'questions', items: [] }],
        { hidden: true },
      ),
      page('contact', contactHeading, [
        { type: 'contact' },
        { type: 'timings', heading: timings },
      ]),
      page(
        'terms',
        t('Terms of use', 'वापराच्या अटी', 'उपयोग की शर्तें'),
        clauses(terms(name)),
      ),
      page('privacy', t('Privacy', 'गोपनीयता', 'गोपनीयता'), clauses(privacy)),
    ],
  };
}
