import { createHash } from 'node:crypto';
import process, { env, stderr, stdout } from 'node:process';
import { URL } from 'node:url';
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
    create: { organizationId, features: { create: { feature: 'TOKENS' } } },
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

  const branchId = fixtureId(`${slug}:main`);
  await tx.branch.upsert({
    where: { organizationId_id: { organizationId, id: branchId } },
    create: {
      id: branchId,
      organizationId,
      name: 'Main Branch',
      slug: 'main',
      addressLine1: '100 Example Lane',
      city: 'Sample City',
      state: 'Maharashtra',
      postalCode: '400001',
      establishmentType: example.establishmentType,
      // Fictional registration details for the demo only.
      registrationNumber: example.registrationNumber,
      registrationAuthority: 'Demo Municipal Corporation',
      registrationValidUntil: new Date('2028-03-31T00:00:00Z'),
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Mumbai+400001',
      weeklyHours: example.weeklyHours,
      translations: {
        mr: { name: 'मुख्य शाखा', city: 'नमुना शहर' },
        hi: { name: 'मुख्य शाखा', city: 'नमूना शहर' },
      },
    },
    update: {},
  });
  const providerId = fixtureId(`${slug}:provider`);
  const {
    email,
    firstName,
    lastName,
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
      displayName: `${firstName} ${lastName}`,
      specialization,
      qualifications,
      registrationCouncil,
      registrationNumber,
      translations: providerTranslations,
      branchHours: weeklyHours && { create: { branchId, weeklyHours } },
    },
    update: {},
  });

  for (const {
    name: serviceName,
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
        defaultDurationMinutes,
        translations,
      },
      update: {},
    });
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
        },
        update: {},
      });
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
      `${result}\nSeeded City Care Clinic and Smile Care Dental Clinic.\n`,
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
