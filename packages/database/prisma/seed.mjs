import { createHash } from 'node:crypto';
import process, { env, stderr, stdout } from 'node:process';
import { URL } from 'node:url';
import { starterSite } from '@qms/validation/site-template';
import { movewellContent } from '../../../apps/web/src/custom-sites/movewell/content.ts';
import { pearlDentalContent } from '../../../apps/web/src/custom-sites/pearl-dental/content.ts';
import { createPrismaClient, hashPassword } from '../dist/index.js';

class SeedConfigurationError extends Error {}

const reception = {
  email: 'reception@qms-demo.test',
  firstName: 'Asha',
  lastName: 'Rao',
  role: 'RECEPTIONIST',
};
// Monday to Saturday, closed on Sunday.
const weekOf = (...slots) => [[], ...Array.from({ length: 6 }, () => slots)];
const morning = { open: '09:00', close: '13:00' };
const evening = { open: '17:00', close: '20:00' };

const mainBranch = {
  key: 'main',
  name: 'Main Branch',
  addressLine1: '100 Example Lane',
  city: 'Sample City',
  postalCode: '400001',
  translations: {
    mr: { name: 'मुख्य शाखा', city: 'नमुना शहर' },
    hi: { name: 'मुख्य शाखा', city: 'नमूना शहर' },
  },
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Mumbai+400001',
};

/** The text of the websites that were designed for one clinic. */
const customContent = {
  'pearl-dental': pearlDentalContent,
  movewell: movewellContent,
};

const examples = [
  {
    name: 'City Care Clinic',
    slug: 'demo-city-care-clinic',
    businessCategory: 'HEALTHCARE',
    establishmentType: 'CLINIC',
    tokenPrefix: 'C',
    translations: {
      mr: { name: 'सिटी केअर क्लिनिक' },
      hi: { name: 'सिटी केयर क्लिनिक' },
    },
    registrationNumber: 'DEMO-REG-0001',
    website: {
      address: 'city-care',
      tier: 'FULL',
      design: 'sunrise',
      languages: ['en', 'mr', 'hi'],
      reasons: [
        {
          title: {
            en: 'Fever, cold or cough',
            mr: 'ताप, सर्दी किंवा खोकला',
            hi: 'बुखार, सर्दी या खाँसी',
          },
          text: {
            en: 'The doctor examines you and tells you which tests you need, if any.',
            mr: 'डॉक्टर तुम्हाला तपासतात आणि गरज असल्यास कोणत्या चाचण्या कराव्यात ते सांगतात.',
            hi: 'डॉक्टर आपकी जाँच करते हैं और ज़रूरत हो तो बताते हैं कि कौन से टेस्ट कराने हैं।',
          },
          service: 'General Consultation',
        },
        {
          title: {
            en: 'Blood pressure or sugar',
            mr: 'रक्तदाब किंवा साखर',
            hi: 'ब्लड प्रेशर या शुगर',
          },
          text: {
            en: 'Bring your last readings. We go through them and your medicines with you.',
            mr: 'मागील नोंदी सोबत आणा. आम्ही त्या आणि तुमची औषधे तुमच्यासोबत पाहतो.',
            hi: 'पिछली रीडिंग साथ लाएँ। हम उन्हें और आपकी दवाएँ आपके साथ देखते हैं।',
          },
          service: 'Follow-up Consultation',
        },
        {
          title: {
            en: 'Not sure whom to see',
            mr: 'कोणाला भेटावे हे माहीत नाही',
            hi: 'पता नहीं किससे मिलें',
          },
          text: {
            en: 'Ask at reception or call us, and we tell you where to start.',
            mr: 'स्वागत कक्षात विचारा किंवा फोन करा. सुरुवात कुठून करायची ते आम्ही सांगू.',
            hi: 'रिसेप्शन पर पूछें या फ़ोन करें। शुरुआत कहाँ से करें, हम बताएँगे।',
          },
        },
      ],
      emergency: {
        en: 'Chest pain, trouble breathing or heavy bleeding? Go to a hospital or call 108.',
        mr: 'छातीत दुखणे, श्वास घेण्यास त्रास किंवा जास्त रक्तस्राव? रुग्णालयात जा किंवा 108 वर फोन करा.',
        hi: 'सीने में दर्द, साँस लेने में तकलीफ़ या ज़्यादा ख़ून बहना? अस्पताल जाएँ या 108 पर फ़ोन करें।',
      },
      facilities: [
        {
          en: 'Wheelchair access',
          mr: 'व्हीलचेअरची सोय',
          hi: 'व्हीलचेयर की सुविधा',
        },
        { en: 'Drinking water', mr: 'पिण्याचे पाणी', hi: 'पीने का पानी' },
        {
          en: 'Two-wheeler parking',
          mr: 'दुचाकी पार्किंग',
          hi: 'दोपहिया पार्किंग',
        },
      ],
      questions: [
        {
          question: {
            en: 'What should I bring?',
            mr: 'सोबत काय आणावे?',
            hi: 'साथ में क्या लाएँ?',
          },
          answer: {
            en: 'Your old prescriptions, test reports and the medicines you take now.',
            mr: 'जुनी औषधचिठ्ठी, तपासणी अहवाल आणि सध्या घेत असलेली औषधे.',
            hi: 'पुराने पर्चे, जाँच रिपोर्ट और अभी ली जा रही दवाएँ।',
          },
        },
        {
          question: {
            en: 'How can I pay?',
            mr: 'पैसे कसे देता येतील?',
            hi: 'भुगतान कैसे कर सकते हैं?',
          },
          answer: {
            en: 'Cash or UPI at reception.',
            mr: 'स्वागत कक्षात रोख किंवा यूपीआयने.',
            hi: 'रिसेप्शन पर नकद या यूपीआई से।',
          },
        },
      ],
    },
    weeklyHours: weekOf(morning, evening),
    settings: {
      customerLabel: 'Patient',
      providerLabel: 'Doctor',
      serviceLabel: 'Consultation',
    },
    owner: {
      email: 'clinic.owner@qms-demo.test',
      firstName: 'Nila',
      lastName: 'Rao',
      role: 'OWNER',
    },
    provider: {
      email: 'clinic.provider@qms-demo.test',
      firstName: 'Mira',
      lastName: 'Shah',
      role: 'SERVICE_PROVIDER',
      specialization: 'Primary care',
      qualifications: 'MBBS, MD (Medicine)',
      registrationCouncil: 'Maharashtra Medical Council',
      registrationNumber: 'MMC-DEMO-1001',
      weeklyHours: weekOf({ open: '10:00', close: '13:00' }, evening),
      translations: {
        mr: {
          displayName: 'मीरा शहा',
          qualifications: 'एमबीबीएस, एमडी (मेडिसिन)',
          specialization: 'प्राथमिक उपचार',
        },
        hi: {
          displayName: 'मीरा शाह',
          qualifications: 'एमबीबीएस, एमडी (मेडिसिन)',
          specialization: 'प्राथमिक चिकित्सा',
        },
      },
    },
    services: [
      {
        name: 'General Consultation',
        minutes: 20,
        feePaise: 50_000,
        providerFeePaise: 60_000,
        translations: {
          mr: { name: 'सामान्य सल्ला' },
          hi: { name: 'सामान्य परामर्श' },
        },
      },
      {
        name: 'Follow-up Consultation',
        minutes: 15,
        feePaise: 30_000,
        translations: {
          mr: { name: 'पुन्हा तपासणी' },
          hi: { name: 'फॉलो-अप परामर्श' },
        },
      },
    ],
  },
  {
    name: 'Smile Care Dental Clinic',
    slug: 'demo-smile-care-dental',
    businessCategory: 'HEALTHCARE',
    establishmentType: 'DENTAL_CLINIC',
    tokenPrefix: 'D',
    translations: {
      mr: { name: 'स्माईल केअर डेंटल क्लिनिक' },
      hi: { name: 'स्माइल केयर डेंटल क्लिनिक' },
    },
    registrationNumber: 'DEMO-REG-0002',
    website: {
      address: 'smile-care',
      tier: 'HOME',
      design: 'pulse',
      languages: ['en', 'mr'],
    },
    weeklyHours: weekOf({ open: '10:00', close: '18:00' }),
    settings: {
      customerLabel: 'Patient',
      providerLabel: 'Dentist',
      serviceLabel: 'Treatment',
    },
    owner: {
      email: 'dental.owner@qms-demo.test',
      firstName: 'Ira',
      lastName: 'Sen',
      role: 'OWNER',
    },
    provider: {
      email: 'dental.provider@qms-demo.test',
      firstName: 'Riya',
      lastName: 'Das',
      role: 'SERVICE_PROVIDER',
      specialization: 'General dentistry',
      qualifications: 'BDS',
      registrationCouncil: 'Maharashtra State Dental Council',
      registrationNumber: 'MSDC-DEMO-2001',
      translations: {
        mr: {
          displayName: 'रिया दास',
          qualifications: 'बीडीएस',
          specialization: 'सामान्य दंतचिकित्सा',
        },
        hi: {
          displayName: 'रिया दास',
          qualifications: 'बीडीएस',
          specialization: 'सामान्य दंत चिकित्सा',
        },
      },
    },
    services: [
      {
        name: 'Dental Check-up',
        minutes: 20,
        feePaise: 30_000,
        translations: {
          mr: { name: 'दंत तपासणी' },
          hi: { name: 'दंत जांच' },
        },
      },
      {
        name: 'Scaling and Polishing',
        minutes: 40,
        feePaise: 150_000,
        feeNote: 'Starting from',
        feeNoteTranslations: {
          mr: { feeNote: 'सुरुवातीची किंमत' },
          hi: { feeNote: 'शुरुआती कीमत' },
        },
        translations: {
          mr: { name: 'स्केलिंग आणि पॉलिशिंग' },
          hi: { name: 'स्केलिंग और पॉलिशिंग' },
        },
      },
    ],
  },
  // The invented clinics behind our custom website demos.
  {
    name: 'Pearl Dental Care',
    slug: 'demo-pearl-dental',
    businessCategory: 'HEALTHCARE',
    establishmentType: 'DENTAL_CLINIC',
    tokenPrefix: 'P',
    publicBooking: true,
    translations: {
      mr: { name: 'पर्ल डेंटल केअर' },
      hi: { name: 'पर्ल डेंटल केयर' },
    },
    website: {
      address: 'pearl-dental',
      tier: 'CUSTOM',
      customSite: 'pearl-dental',
      design: 'sunrise',
      languages: ['en', 'mr', 'hi'],
    },
    branches: [
      {
        key: 'baner',
        name: 'Baner',
        addressLine1: '5 Sample Street, Baner',
        city: 'Pune',
        postalCode: '411045',
        phone: '5550100000',
        registrationNumber: 'DEMO-REG-PEARL-1',
        weeklyHours: weekOf({ open: '10:00', close: '18:00' }),
        translations: {
          mr: {
            name: 'बाणेर',
            addressLine1: '5 नमुना रस्ता, बाणेर',
            city: 'पुणे',
          },
          hi: {
            name: 'बाणेर',
            addressLine1: '5 नमूना सड़क, बाणेर',
            city: 'पुणे',
          },
        },
        mapsUrl:
          'https://www.google.com/maps/search/?api=1&query=Baner+Pune+411045',
      },
      {
        key: 'wakad',
        name: 'Wakad',
        addressLine1: '9 Sample Street, Wakad',
        city: 'Pune',
        postalCode: '411057',
        phone: '5550100001',
        registrationNumber: 'DEMO-REG-PEARL-2',
        weeklyHours: weekOf({ open: '11:00', close: '19:00' }),
        translations: {
          mr: {
            name: 'वाकड',
            addressLine1: '9 नमुना रस्ता, वाकड',
            city: 'पुणे',
          },
          hi: {
            name: 'वाकड',
            addressLine1: '9 नमूना सड़क, वाकड',
            city: 'पुणे',
          },
        },
        mapsUrl:
          'https://www.google.com/maps/search/?api=1&query=Wakad+Pune+411057',
      },
    ],
    settings: {
      customerLabel: 'Patient',
      providerLabel: 'Dentist',
      serviceLabel: 'Treatment',
    },
    owner: {
      email: 'pearl.owner@qms-demo.test',
      firstName: 'Tara',
      lastName: 'Iyer',
      role: 'OWNER',
    },
    provider: {
      email: 'pearl.provider@qms-demo.test',
      firstName: 'Riya',
      lastName: 'Das',
      displayName: 'Dr. Riya Das',
      role: 'SERVICE_PROVIDER',
      specialization: 'General dentistry',
      qualifications: 'BDS',
      registrationCouncil: 'Maharashtra State Dental Council',
      registrationNumber: 'MSDC-DEMO-4001',
      translations: {
        mr: {
          displayName: 'डॉ. रिया दास',
          qualifications: 'बीडीएस',
          specialization: 'सामान्य दंतचिकित्सा',
        },
        hi: {
          displayName: 'डॉ. रिया दास',
          qualifications: 'बीडीएस',
          specialization: 'सामान्य दंत चिकित्सा',
        },
      },
    },
    services: [
      {
        name: 'Dental Check-up',
        minutes: 20,
        feePaise: 30_000,
        translations: {
          mr: { name: 'दंत तपासणी' },
          hi: { name: 'दंत जांच' },
        },
      },
      {
        name: 'Scaling and Polishing',
        minutes: 40,
        feePaise: 150_000,
        translations: {
          mr: { name: 'स्केलिंग आणि पॉलिशिंग' },
          hi: { name: 'स्केलिंग और पॉलिशिंग' },
        },
      },
    ],
  },
  {
    name: 'MoveWell',
    slug: 'demo-movewell',
    businessCategory: 'HEALTHCARE',
    establishmentType: 'PHYSIOTHERAPY',
    tokenPrefix: 'M',
    publicBooking: true,
    translations: {
      mr: { name: 'मूव्हवेल' },
      hi: { name: 'मूववेल' },
    },
    website: {
      address: 'movewell',
      tier: 'CUSTOM',
      customSite: 'movewell',
      design: 'pulse',
      languages: ['en', 'mr', 'hi'],
    },
    branches: [
      {
        key: 'dadar',
        name: 'Dadar',
        addressLine1: '3 Sample Lane, Dadar East',
        city: 'Mumbai',
        postalCode: '400014',
        registrationNumber: 'DEMO-REG-MOVEWELL-1',
        weeklyHours: [
          [{ open: '08:00', close: '12:00' }],
          ...weekOf({ open: '08:00', close: '20:00' }).slice(1),
        ],
        translations: {
          mr: {
            name: 'दादर',
            addressLine1: '3 नमुना गल्ली, दादर पूर्व',
            city: 'मुंबई',
          },
          hi: {
            name: 'दादर',
            addressLine1: '3 नमूना गली, दादर पूर्व',
            city: 'मुंबई',
          },
        },
        mapsUrl:
          'https://www.google.com/maps/search/?api=1&query=Dadar+East+Mumbai+400014',
      },
    ],
    settings: {
      customerLabel: 'Patient',
      providerLabel: 'Physiotherapist',
      serviceLabel: 'Session',
    },
    owner: {
      email: 'movewell.owner@qms-demo.test',
      firstName: 'Kabir',
      lastName: 'Mehta',
      role: 'OWNER',
    },
    provider: {
      email: 'movewell.provider@qms-demo.test',
      firstName: 'Sana',
      lastName: 'Khan',
      role: 'SERVICE_PROVIDER',
      specialization: 'Sports injuries and rehab',
      qualifications: 'BPT, MPT (Sports)',
      registrationCouncil: 'Maharashtra OT & PT Council',
      registrationNumber: 'MSOTPT-DEMO-3001',
      // Two sittings a day in the week, and only mornings at the weekend.
      weeklyHours: [
        [{ open: '08:00', close: '12:00' }],
        ...Array.from({ length: 5 }, () => [
          { open: '08:00', close: '13:00' },
          { open: '16:00', close: '20:00' },
        ]),
        [{ open: '08:00', close: '14:00' }],
      ],
      translations: {
        mr: {
          displayName: 'सना खान',
          qualifications: 'बीपीटी, एमपीटी (स्पोर्ट्स)',
          specialization: 'खेळातील दुखापत आणि पुनर्वसन',
        },
        hi: {
          displayName: 'सना ख़ान',
          qualifications: 'बीपीटी, एमपीटी (स्पोर्ट्स)',
          specialization: 'खेल की चोट और रिहैब',
        },
      },
    },
    services: [
      {
        name: 'First Assessment',
        description: 'Questions, tests and a plan you can take home.',
        minutes: 45,
        feePaise: 90_000,
        translations: {
          mr: {
            name: 'पहिली तपासणी',
            description: 'प्रश्न, चाचण्या आणि घरी नेता येईल असे नियोजन.',
          },
          hi: {
            name: 'पहली जाँच',
            description: 'सवाल, जाँच और एक योजना जो आप घर ले जा सकें।',
          },
        },
      },
      {
        name: 'Physiotherapy Session',
        description: 'Hands-on treatment and exercises, one to one.',
        minutes: 40,
        feePaise: 70_000,
        translations: {
          mr: {
            name: 'फिजिओथेरपी सत्र',
            description: 'एका वेळी एकाच रुग्णावर उपचार आणि व्यायाम.',
          },
          hi: {
            name: 'फिजियोथेरेपी सेशन',
            description: 'एक समय में एक ही मरीज़ का इलाज और कसरत।',
          },
        },
      },
      {
        name: 'Rehab After Surgery',
        description: "Step by step, following your surgeon's instructions.",
        minutes: 45,
        feePaise: 90_000,
        translations: {
          mr: {
            name: 'शस्त्रक्रियेनंतरचे पुनर्वसन',
            description: 'सर्जनच्या सूचनांनुसार, टप्प्याटप्प्याने.',
          },
          hi: {
            name: 'ऑपरेशन के बाद रिहैब',
            description: 'सर्जन की सलाह के अनुसार, क़दम दर क़दम।',
          },
        },
      },
      {
        name: 'Sports Taping',
        description: 'Support for a joint or a muscle before you train.',
        minutes: 15,
        feePaise: 40_000,
        translations: {
          mr: {
            name: 'स्पोर्ट्स टेपिंग',
            description: 'सरावापूर्वी सांधा किंवा स्नायूला आधार.',
          },
          hi: {
            name: 'स्पोर्ट्स टेपिंग',
            description: 'ट्रेनिंग से पहले जोड़ या मांसपेशी को सहारा।',
          },
        },
      },
      {
        name: 'Posture Check',
        description: 'How you sit, stand and work, and what to change.',
        minutes: 20,
        feePaise: 50_000,
        translations: {
          mr: {
            name: 'शरीरस्थिती तपासणी',
            description: 'तुम्ही कसे बसता, उभे राहता आणि काम करता, आणि काय बदलावे.',
          },
          hi: {
            name: 'पोस्चर की जाँच',
            description: 'आप कैसे बैठते, खड़े होते और काम करते हैं, और क्या बदलें।',
          },
        },
      },
      {
        name: 'Home Visit',
        description: 'Within 5 km of the clinic, if you cannot travel.',
        minutes: 60,
        feePaise: 120_000,
        translations: {
          mr: {
            name: 'घरी भेट',
            description: 'प्रवास शक्य नसल्यास, क्लिनिकपासून 5 किमीच्या आत.',
          },
          hi: {
            name: 'घर पर विज़िट',
            description: 'आ न सकें तो, क्लिनिक से 5 किमी के अंदर।',
          },
        },
      },
    ],
  },
];

function fixtureId(key) {
  const hash = createHash('sha256')
    .update(`qms-phase-1-demo:${key}`)
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function readInputs() {
  if (env.NODE_ENV === 'production')
    throw new SeedConfigurationError('Demo seeding is disabled in production.');
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.test$/.test(email)) {
    throw new SeedConfigurationError(
      'Set SEED_ADMIN_EMAIL to a fictional address ending in .test.',
    );
  }
  const password = (key) => {
    const value = env[key];
    if (!value || value.length < 8 || value.length > 128)
      throw new SeedConfigurationError(
        `Set ${key} to a password of 8–128 characters.`,
      );
    return value;
  };
  const databaseUrl = URL.parse(env.DATABASE_URL ?? '');
  if (
    !databaseUrl ||
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
  )
    throw new SeedConfigurationError(
      'Set DATABASE_URL to a PostgreSQL database for the demo.',
    );
  return {
    databaseUrl: databaseUrl.href,
    email,
    adminPassword: password('SEED_ADMIN_PASSWORD'),
    demoPassword: password('SEED_DEMO_PASSWORD'),
  };
}

async function addFirstAdmin(tx, email, passwordHash) {
  const existing = await tx.user.findFirst({
    where: { platformRole: 'SUPER_ADMIN' },
    select: { status: true },
  });
  if (existing?.status === 'ACTIVE')
    return 'Existing active superadmin retained.';
  if (existing)
    throw new SeedConfigurationError(
      'The existing superadmin is inactive. Restore access before seeding demo accounts.',
    );
  const { id } = await tx.user.create({
    data: {
      email,
      passwordHash,
      firstName: 'Platform',
      lastName: 'Administrator',
      platformRole: 'SUPER_ADMIN',
    },
    select: { id: true },
  });
  await tx.auditLog.create({
    data: {
      actorUserId: id,
      entityId: id,
      entityType: 'User',
      action: 'platform.super_admin_bootstrapped',
      metadata: { source: 'demo_seed' },
    },
  });
  return 'Created the first superadmin.';
}

function siteContent({
  name,
  slug,
  translations,
  establishmentType,
  website,
  services,
  branches: [{ city, translations: cities }] = [mainBranch],
}) {
  const inEach = (field, en, source) => ({
    en,
    mr: source.mr[field],
    hi: source.hi[field],
  });
  const content = starterSite({
    design: website.design,
    languages: website.languages,
    name: inEach('name', name, translations),
    city: inEach('city', city, cities),
    establishmentType,
  });
  if (website.customSite)
    return customContent[website.customSite](
      content,
      services.map((service) => ({
        id: fixtureId(`${slug}:${service.name}`),
        name: service.name,
      })),
    );
  const page = (id) => content.pages.find((page) => page.id === id);
  if (website.reasons)
    // Below the fees and above the first visit.
    page('home').sections.splice(3, 0, {
      id: 'reasons',
      type: 'reasons',
      heading: {
        en: 'What brings you in?',
        mr: 'तुम्हाला काय त्रास आहे?',
        hi: 'आपको क्या परेशानी है?',
      },
      items: website.reasons.map(({ service, ...reason }, index) => ({
        id: `r${index + 1}`,
        ...reason,
        ...(service && { serviceId: fixtureId(`${slug}:${service}`) }),
      })),
      emergency: website.emergency,
    });
  if (website.facilities)
    page('about').sections.push({
      id: 'facilities',
      type: 'list',
      heading: { en: 'At the clinic', mr: 'क्लिनिकमध्ये', hi: 'क्लिनिक में' },
      items: website.facilities,
    });
  if (website.questions)
    Object.assign(page('faq'), {
      hidden: false,
      sections: [{ id: 's1', type: 'questions', items: website.questions }],
    });
  return content;
}

async function seedWebsite(tx, organizationId, example) {
  const content = siteContent(example);
  const { address, customSite } = example.website;
  const id = fixtureId(`${example.slug}:website`);
  await tx.websiteVersion.upsert({
    where: { id },
    create: {
      id,
      organizationId,
      number: 1,
      content,
      customSite,
      publishedByUserId: fixtureId(example.owner.email),
    },
    update: {},
  });
  await tx.website.upsert({
    where: { organizationId },
    create: {
      organizationId,
      address,
      customSite,
      draft: content,
      publishedVersionId: id,
      legalApprovedAt: new Date(),
      legalApprovedByUserId: fixtureId(example.owner.email),
    },
    update: {},
  });
}

async function seedOrganization(tx, example, demoHashes) {
  const { name, slug, businessCategory } = example;
  const organizationId = fixtureId(slug);
  await tx.organization.upsert({
    where: { id: organizationId },
    create: {
      id: organizationId,
      name,
      slug,
      businessCategory,
      email: `${slug}@qms-demo.test`,
      phone: '5550100000',
      translations: example.translations,
    },
    update: {},
  });
  await tx.businessSettings.upsert({
    where: { organizationId },
    create: { organizationId, ...example.settings },
    update: {},
  });

  await tx.subscription.upsert({
    where: { organizationId },
    create: {
      organizationId,
      features: {
        create: [
          { feature: 'TOKENS' },
          { feature: 'WEBSITE', websiteTier: example.website.tier },
        ],
      },
    },
    update: {},
  });

  for (const { email, firstName, lastName, role } of [
    example.owner,
    example.provider,
    reception,
  ]) {
    const userId = fixtureId(email);
    await tx.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        email,
        firstName,
        lastName,
        passwordHash: demoHashes.get(email),
      },
      update: {},
    });
    const membership = { organizationId, userId };
    await tx.membership.upsert({
      where: { organizationId_userId: membership },
      create: { ...membership, role },
      update: {},
    });
  }

  const branches = (example.branches ?? [mainBranch]).map((branch) => ({
    ...branch,
    id: fixtureId(`${slug}:${branch.key}`),
  }));
  for (const { id, key, ...branch } of branches)
    await tx.branch.upsert({
      where: { organizationId_id: { organizationId, id } },
      create: {
        id,
        organizationId,
        slug: key,
        state: 'Maharashtra',
        establishmentType: example.establishmentType,
        // Fictional registration details for the demo only.
        registrationNumber: example.registrationNumber,
        registrationAuthority: 'Demo Municipal Corporation',
        registrationValidUntil: new Date('2028-03-31T00:00:00Z'),
        weeklyHours: example.weeklyHours,
        ...branch,
      },
      update: {},
    });
  await seedWebsite(tx, organizationId, example);
  const providerId = fixtureId(`${slug}:provider`);
  const {
    email,
    firstName,
    lastName,
    displayName = `${firstName} ${lastName}`,
    specialization,
    qualifications,
    registrationCouncil,
    registrationNumber,
    translations: providerTranslations,
    weeklyHours,
  } = example.provider;
  await tx.serviceProvider.upsert({
    where: { organizationId_id: { organizationId, id: providerId } },
    create: {
      id: providerId,
      organizationId,
      userId: fixtureId(email),
      firstName,
      lastName,
      displayName,
      specialization,
      qualifications,
      registrationCouncil,
      registrationNumber,
      translations: providerTranslations,
      branchHours: weeklyHours && {
        create: branches.map(({ id }) => ({ branchId: id, weeklyHours })),
      },
    },
    update: {},
  });

  for (const {
    name: serviceName,
    description,
    minutes: defaultDurationMinutes,
    translations,
    feePaise,
    feeNote,
    feeNoteTranslations,
    providerFeePaise,
  } of example.services) {
    const serviceId = fixtureId(`${slug}:${serviceName}`);
    await tx.service.upsert({
      where: { organizationId_id: { organizationId, id: serviceId } },
      create: {
        id: serviceId,
        organizationId,
        name: serviceName,
        description,
        defaultDurationMinutes,
        translations,
      },
      update: {},
    });
    for (const { id: branchId } of branches) {
      const offering = { organizationId, branchId, serviceId };
      await tx.branchService.upsert({
        where: { organizationId_branchId_serviceId: offering },
        create: {
          ...offering,
          feePaise,
          feeNote,
          translations: feeNoteTranslations,
        },
        update: {},
      });
      const assignment = { ...offering, providerId };
      await tx.providerAssignment.upsert({
        where: { organizationId_providerId_branchId_serviceId: assignment },
        create: { ...assignment, feePaise: providerFeePaise },
        update: {},
      });
      if (serviceName === example.services[0]?.name) {
        await tx.queue.upsert({
          where: { organizationId_branchId_serviceId: offering },
          create: {
            ...offering,
            name: `${serviceName} queue`,
            tokenPrefix: example.tokenPrefix,
            requiresCheckIn: true,
            allowPublicBooking: example.publicBooking,
          },
          update: {},
        });
      }
    }
  }
}

async function main() {
  const { databaseUrl, email, adminPassword, demoPassword } = readInputs();
  const demoEmails = [
    reception.email,
    ...examples.flatMap(({ owner, provider }) => [owner.email, provider.email]),
  ];
  if (demoEmails.includes(email))
    throw new SeedConfigurationError(
      'Choose a separate email for the platform superadmin.',
    );
  const [adminHash, demoEntries] = await Promise.all([
    hashPassword(adminPassword),
    Promise.all(
      demoEmails.map(async (email) => [
        email,
        await hashPassword(demoPassword),
      ]),
    ),
  ]);
  const demoHashes = new Map(demoEntries);
  const prisma = createPrismaClient(databaseUrl);
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const admin = await addFirstAdmin(tx, email, adminHash);
        for (const example of examples)
          await seedOrganization(tx, example, demoHashes);
        return admin;
      },
      { isolationLevel: 'Serializable' },
    );
    stdout.write(
      `${result}\nSeeded ${examples.map(({ name }) => name).join(', ')}.\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

await main().catch((error) => {
  const message =
    error instanceof SeedConfigurationError
      ? error.message
      : error?.code === 'P2002'
        ? 'Demo seed conflicts with an existing email or slug.'
        : 'Demo seed failed. Check the connection and applied migrations.';
  stderr.write(`${message}\n`);
  process.exitCode = 1;
});
