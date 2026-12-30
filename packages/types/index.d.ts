export type HealthStatus = { status: 'ok' };

export type WhatsAppTestStatus = { enabled: boolean };

export type ApiError = {
  statusCode: number;
  message: string | string[];
  requestId: string;
};

export type Status = 'ACTIVE' | 'INACTIVE';
export type OrganizationRole =
  'OWNER' | 'ADMIN' | 'RECEPTIONIST' | 'SERVICE_PROVIDER';
export type BusinessCategory =
  | 'HEALTHCARE'
  | 'BEAUTY_AND_WELLNESS'
  | 'DIAGNOSTICS'
  | 'AUTOMOTIVE'
  | 'RESTAURANT'
  | 'RETAIL'
  | 'OTHER';
export type EstablishmentType =
  | 'CLINIC'
  | 'DENTAL_CLINIC'
  | 'PHYSIOTHERAPY'
  | 'AYUSH'
  | 'DIAGNOSTIC_LAB'
  | 'IMAGING_CENTRE'
  | 'DAY_CARE'
  | 'NURSING_HOME'
  | 'HOSPITAL';
/** Marathi and Hindi values; English stays in the record's own fields. */
export type Translations<F extends string> = Partial<
  Record<'mr' | 'hi', Partial<Record<F, string>>>
> | null;
export type StaffUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  platformRole: 'USER' | 'SUPER_ADMIN';
};
export type Organization = {
  id: string;
  name: string;
  slug: string;
  businessCategory: BusinessCategory;
  email: string;
  phone: string;
  timezone: string;
  status: Status;
  logoUrl: string | null;
  brandColor: string | null;
  translations: Translations<'name'>;
  createdAt: string;
};
/** WHATSAPP is an add-on that needs TOKENS or APPOINTMENTS. */
export type FeatureKey = 'TOKENS' | 'APPOINTMENTS' | 'WHATSAPP' | 'WEBSITE';
export type Plan = {
  /** GRACE still works. PAUSED stops new work; work already started can finish. */
  state: 'ACTIVE' | 'GRACE' | 'PAUSED';
  /** What the organization bought and has not ended, also while paused. */
  features: FeatureKey[];
  /** First day (YYYY-MM-DD) that late payment pauses the plan; null without an end date. */
  pausesOn: string | null;
};
/** Dates are calendar days (YYYY-MM-DD) and prices are paise per month. */
/** CUSTOM is a full website in a design made for this clinic. */
export type WebsiteTier = 'HOME' | 'FULL' | 'CUSTOM';
export type OrganizationSubscription = {
  /** The organization's id. */
  id: string;
  name: string;
  plan: Plan;
  features: {
    feature: FeatureKey;
    /** Null for every feature except WEBSITE. */
    websiteTier: WebsiteTier | null;
    /** Messages per month; null for every feature except WHATSAPP. */
    messageLimit: number | null;
    pricePaise: number;
    /** Last day of a trial. */
    endsOn: string | null;
  }[];
  basePricePaise: number;
  includedBranches: number;
  extraBranchPricePaise: number;
  /** Last paid day; null means no end date. */
  activeUntil: string | null;
  graceDays: number;
  /** Set while paused by hand. */
  pausedAt: string | null;
  note: string | null;
  /** Send it back when saving; null when no plan was ever saved. */
  updatedAt: string | null;
  activeBranches: number;
  monthlyTotalPaise: number;
  /** The month a new payment would normally cover. */
  nextPeriod: { from: string; until: string };
};
/** What owners and admins see of their own plan. */
export type ClinicSubscription = Omit<OrganizationSubscription, 'note'>;
export type PaymentMethod = 'UPI' | 'BANK' | 'CASH' | 'OTHER';
export type SubscriptionPayment = {
  id: string;
  amountPaise: number;
  paidOn: string;
  method: PaymentMethod;
  reference: string | null;
  /** Both are null for a one-time payment, such as a design fee. */
  coversFrom: string | null;
  coversUntil: string | null;
  createdAt: string;
  recordedBy: { firstName: string; lastName: string };
  /** A voided payment stays in the history and no longer counts. */
  voidedAt: string | null;
};
export type SessionMembership = {
  role: OrganizationRole;
  /** False when the member is limited to some branches. */
  allBranches: boolean;
  organization: Pick<
    Organization,
    'id' | 'name' | 'slug' | 'businessCategory' | 'status'
  >;
  plan: Plan;
};
export type BusinessSettings = {
  customerLabel: string;
  providerLabel: string;
  serviceLabel: string;
  defaultLocale: string;
  /** Covers every public page, including the rate card. */
  showDoctorPhotos: boolean;
};
export type Membership = {
  id: string;
  role: OrganizationRole;
  status: Status;
  user: Pick<StaffUser, 'id' | 'email' | 'firstName' | 'lastName'> & {
    status: Status;
  };
  /** Empty means every branch. */
  branchIds: string[];
};
export type MediaKind =
  'LOGO' | 'PROVIDER_PHOTO' | 'REGISTRATION_CERTIFICATE' | 'SITE_PHOTO';
/** A finished upload; url is null for private files such as certificates. */
export type MediaAsset = {
  id: string;
  kind: MediaKind;
  fileName: string;
  url: string | null;
};
export type MediaUpload = {
  assetId: string;
  uploadUrl: string;
  headers: Record<string, string>;
  expiresAt: string;
};
export type Branch = {
  id: string;
  name: string;
  slug: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string | null;
  timezone: string;
  establishmentType: EstablishmentType | null;
  registrationNumber: string | null;
  registrationAuthority: string | null;
  /** ISO timestamp at midnight UTC; the date part is what matters. */
  registrationValidUntil: string | null;
  registrationCertificateId: string | null;
  registrationCertificate: Pick<MediaAsset, 'id' | 'fileName'> | null;
  mapsUrl: string | null;
  /** Shown to patients; queues keep their own hours. Null is not given. */
  weeklyHours: WeeklyHours | null;
  translations: Translations<'name' | 'addressLine1' | 'addressLine2' | 'city'>;
  status: Status;
};
export type Service = {
  id: string;
  name: string;
  description: string | null;
  defaultDurationMinutes: number;
  translations: Translations<'name' | 'description'>;
  status: Status;
};
export type Provider = {
  id: string;
  firstName: string;
  lastName: string;
  displayName: string;
  specialization: string | null;
  qualifications: string | null;
  registrationCouncil: string | null;
  registrationNumber: string | null;
  photoId: string | null;
  photoUrl: string | null;
  translations: Translations<
    'displayName' | 'qualifications' | 'specialization'
  >;
  userId: string | null;
  status: Status;
};
/** When a doctor sees patients at a branch. */
export type ProviderBranchHours = {
  branchId: string;
  weeklyHours: WeeklyHours;
};
export type ProviderDetails = Provider & { branchHours: ProviderBranchHours[] };
export type BranchService = {
  id: string;
  branchId: string;
  serviceId: string;
  /** Paise; 0 is free and null is not published. */
  feePaise: number | null;
  feeNote: string | null;
  translations: Translations<'feeNote'>;
  status: Status;
  service: Service;
};
export type ProviderAssignment = {
  id: string;
  branchId: string;
  serviceId: string;
  /** Overrides the branch service fee; null uses it. */
  feePaise: number | null;
  status: Status;
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};
export type OwnerSetup = { code: string; expiresAt: string };
export type StaffInviteRole = Exclude<OrganizationRole, 'OWNER'>;
export type StaffInvitation = {
  id: string;
  email: string;
  role: StaffInviteRole;
  branchIds: string[];
  expiresAt: string;
};
export type StaffInvitationResult = StaffInvitation &
  ({ delivery: 'copy'; code: string } | { delivery: 'sent' | 'failed' });
export type StaffInvitationPreview = {
  email: string;
  organizationName: string;
  account: 'new' | 'existing';
};
export type OrganizationDetail = Organization & {
  branches: Branch[];
  settings: BusinessSettings | null;
  memberships: { id: string; user: Membership['user'] }[];
};

/** Times are HH:MM in the branch time zone. */
export type OpeningSlot = { open: string; close: string };
/** Seven days, Sunday first. A day with no slots is closed. */
export type WeeklyHours = OpeningSlot[][];
export type QueueSpecialDay = {
  id: string;
  queueId: string;
  date: string;
  slots: OpeningSlot[];
  note: string | null;
};
export type SpecialDayNotice = Pick<QueueSpecialDay, 'date' | 'slots' | 'note'>;
export type Queue = {
  allowPublicBooking: boolean;
  autoSchedule: boolean;
  weeklyHours: WeeklyHours;
  onlineBookingCutoffMinutes: number;
  /** Most online bookings a session takes; null for no limit. */
  onlineBookingQuota: number | null;
  id: string;
  organizationId: string;
  branchId: string;
  serviceId: string;
  name: string;
  tokenPrefix: string;
  maxTokens: number | null;
  requiresCheckIn: boolean;
  status: Status;
  createdAt: string;
  updatedAt: string;
};
export type QueueSessionStatus = 'OPEN' | 'PAUSED' | 'CLOSED';
export type PublicBookingListing = {
  organization: {
    name: string;
    slug: string;
    logoUrl: string | null;
    brandColor: string | null;
    settings: {
      customerLabel: string;
      serviceLabel: string;
      providerLabel: string;
    } | null;
  };
  /** The name WhatsApp messages come from; null when they are not offered. */
  whatsapp: string | null;
  offerings: {
    id: string;
    name: string;
    branch: Pick<
      Branch,
      | 'id'
      | 'name'
      | 'slug'
      | 'addressLine1'
      | 'addressLine2'
      | 'city'
      | 'state'
      | 'postalCode'
      | 'country'
      | 'timezone'
    >;
    service: { id: string; name: string };
    /**
     * ONLINE_OFF: staff turned online booking off for this session (walk-ins
     * continue). ONLINE_FULL: the session took its online booking quota.
     */
    availability:
      | QueueSessionStatus
      | 'FULL'
      | 'UNAVAILABLE'
      | 'ONLINE_OFF'
      | 'ONLINE_FULL';
    /** Staff message shown while online booking is off. */
    onlineBookingMessage: string | null;
    sessionId: string | null;
    /** Present when the queue opens on a schedule. */
    schedule: {
      weeklyHours: WeeklyHours;
      opensAt: string | null;
      /** Special days in the next two weeks, earliest first. */
      specialDays: SpecialDayNotice[];
    } | null;
    providers: { id: string; displayName: string }[];
  }[];
};
export type PublicBookingConfirmation = {
  displayLabel: string;
  trackingCredential: string;
  trackingExpiresAt: string;
  /** WhatsApp messages are on for this token. */
  whatsapp: boolean;
};
export type PublicTrackingSnapshot = {
  displayLabel: string;
  status: QueueTokenStatus;
  checkedIn: boolean;
  requiresCheckIn: boolean;
  sessionId: string;
  sessionStatus: QueueSessionStatus;
  revision: number;
  ahead: number | null;
  estimatedWaitMinutes: number | null;
  branch: PublicBookingListing['offerings'][number]['branch'];
  service: { id: string; name: string };
  providerLabel: string | null;
  organization: {
    name: string;
    /** For a link back to the booking page. */
    slug: string;
    logoUrl: string | null;
    brandColor: string | null;
  };
};
export type PublicDisplayQueue = {
  id: string;
  name: string;
  status: QueueSessionStatus;
  serving: {
    displayLabel: string;
    providerLabel: string | null;
    status: 'CALLED' | 'IN_SERVICE';
  }[];
  upcoming: string[];
};
/** A queue link shows one queue; a branch link shows every queue in the branch. */
export type PublicDisplaySnapshot = {
  organizationName: string;
  logoUrl: string | null;
  brandColor: string | null;
  branchName: string;
  timezone: string;
  booking:
    | { slug: string; queueId: string }
    | { slug: string; branchSlug: string }
    | null;
  queues: PublicDisplayQueue[];
};
export type AnalyticsTotals = {
  tokens: number;
  served: number;
  cancelled: number;
  noShow: number;
  /** Null when nothing in the period was called or finished. */
  avgWaitMinutes: number | null;
  avgServiceMinutes: number | null;
};
/** Token activity for the last few local days; previous is the period before. */
export type AnalyticsReport = {
  from: string;
  to: string;
  days: number;
  timezone: string;
  summary: AnalyticsTotals;
  previous: AnalyticsTotals;
  daily: {
    date: string;
    tokens: number;
    walkIn: number;
    online: number;
    served: number;
    cancelled: number;
    noShow: number;
  }[];
  hourly: { hour: number; tokens: number }[];
  services: { id: string; name: string; tokens: number }[];
  /** id is null for tokens no provider was assigned to. */
  providers: ({ id: string | null; name: string } & AnalyticsTotals)[];
  /** Providers working in the reported branches, for the filter. */
  providerOptions: { id: string; name: string }[];
};
export type QueueSummary = Queue & {
  branch: Pick<Branch, 'id' | 'name' | 'slug' | 'timezone' | 'status'>;
  service: Pick<Service, 'id' | 'name' | 'status'>;
  offeringStatus: Status;
  activeSession: {
    id: string;
    status: Exclude<QueueSessionStatus, 'CLOSED'>;
    waiting: number;
    scheduledEnd: string | null;
    onlineBooking: boolean;
    onlineBookingMessage: string | null;
    /** Online bookings taken this session, for the quota. */
    onlineTokens: number;
  } | null;
  /** Next scheduled opening, when the queue opens on a schedule. */
  opensAt: string | null;
  /** Special days in the next two weeks, earliest first. */
  specialDays: SpecialDayNotice[];
};
export type QueueSessionAction = 'PAUSE' | 'RESUME' | 'CLOSE' | 'END_DAY';
export type QueueSession = {
  id: string;
  organizationId: string;
  queueId: string;
  branchId: string;
  serviceId: string;
  serviceDate: string;
  ordinal: number;
  timezone: string;
  tokenPrefix: string;
  maxTokens: number | null;
  requiresCheckIn: boolean;
  status: QueueSessionStatus;
  revision: number;
  openedAt: string;
  closedAt: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  /** Whether this session takes online bookings; walk-ins are unaffected. */
  onlineBooking: boolean;
  onlineBookingMessage: string | null;
};
export type QueueTokenStatus =
  | 'WAITING'
  | 'CALLED'
  | 'IN_SERVICE'
  | 'SKIPPED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';
export type QueueTokenAction =
  | 'CHECK_IN'
  | 'ASSIGN'
  | 'RECALL'
  | 'START'
  | 'COMPLETE'
  | 'SKIP'
  | 'REQUEUE'
  | 'CANCEL'
  | 'NO_SHOW';
export type QueueTokenResolutionReason =
  'CUSTOMER_REQUEST' | 'DUPLICATE' | 'LEFT' | 'NO_RESPONSE' | 'OTHER';
export type QueueToken = {
  id: string;
  sessionId: string;
  number: number;
  displayLabel: string;
  source: 'WALK_IN' | 'ONLINE_BOOKING';
  entryChannel: 'QR' | null;
  customerName: string;
  maskedPhone: string | null;
  /** The patient agreed to WhatsApp messages and has not turned them off. */
  whatsapp: boolean;
  providerId: string | null;
  status: QueueTokenStatus;
  checkedInAt: string | null;
  waitingSince: string;
  calledAt: string | null;
  startedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
};
export type QueueTokenEvent = {
  id: string;
  actorUserId: string | null;
  actorType: 'STAFF' | 'CUSTOMER' | 'SYSTEM';
  action:
    | 'ISSUED'
    | 'CHECKED_IN'
    | 'ASSIGNED'
    | 'CALLED'
    | 'RECALLED'
    | 'STARTED'
    | 'COMPLETED'
    | 'SKIPPED'
    | 'REQUEUED'
    | 'CANCELLED'
    | 'NO_SHOW';
  previousStatus: QueueTokenStatus | null;
  nextStatus: QueueTokenStatus | null;
  reason: string | null;
  revision: number;
  createdAt: string;
};
export type QueueTokenDetail = QueueToken & { events: QueueTokenEvent[] };
export type QueueCallNextResult = {
  token: QueueToken | null;
  revision: number;
};
export type QueueSessionSnapshot = QueueSession & {
  eligibleProviders: Pick<Provider, 'id' | 'displayName'>[];
  /** Reception can ask patients whether they want WhatsApp messages. */
  whatsapp: boolean;
  /** Eligible providers serving a token in another session right now. */
  /** Details are null when the other session is at a branch the viewer can't see. */
  busyElsewhere: {
    providerId: string;
    displayLabel: string | null;
    queueName: string | null;
    branchName: string | null;
  }[];
  counts: Record<QueueTokenStatus, number>;
  currentTokens: Pick<
    QueueToken,
    | 'id'
    | 'number'
    | 'displayLabel'
    | 'customerName'
    | 'providerId'
    | 'status'
    | 'checkedInAt'
    | 'calledAt'
    | 'startedAt'
  >[];
};
/** A service provider's own view of the sessions they can serve. */
export type MyQueueSession = {
  id: string;
  queueName: string;
  branchName: string;
  serviceName: string;
  status: QueueSessionStatus;
  revision: number;
  requiresCheckIn: boolean;
  /** Waiting tokens this provider may call: assigned to them or to anyone. */
  waiting: number;
  current: QueueToken | null;
  upNext: QueueToken[];
};
export type MyQueue = {
  provider: Pick<Provider, 'id' | 'displayName'> | null;
  /** Token held by this provider in a session not listed here, if any. */
  busyElsewhere: { displayLabel: string; queueName: string } | null;
  sessions: MyQueueSession[];
};
/** A token found by search, with where and when it was issued. */
export type TokenSearchResult = QueueToken & {
  queueName: string;
  branchName: string;
  session: QueueSession;
};
export type RateCard = {
  organization: Pick<
    Organization,
    'name' | 'logoUrl' | 'brandColor' | 'translations'
  >;
  branch: Pick<
    Branch,
    | 'slug'
    | 'name'
    | 'addressLine1'
    | 'addressLine2'
    | 'city'
    | 'state'
    | 'postalCode'
    | 'phone'
    | 'establishmentType'
    | 'registrationNumber'
    | 'registrationAuthority'
    | 'mapsUrl'
    | 'weeklyHours'
    | 'translations'
  > & {
    /** YYYY-MM-DD */
    registrationValidUntil: string | null;
  };
  branches: Pick<Branch, 'slug' | 'name' | 'translations'>[];
  /** False when the booking page has no queue to join. */
  bookingAvailable: boolean;
  providers: (Pick<
    Provider,
    | 'id'
    | 'displayName'
    | 'specialization'
    | 'qualifications'
    | 'registrationCouncil'
    | 'registrationNumber'
    | 'translations'
  > & {
    /** Null unless the clinic shows doctor photos on public pages. */
    photoUrl: string | null;
    /** Timings at this branch; null is not given. */
    weeklyHours: WeeklyHours | null;
  })[];
  services: {
    id: string;
    name: string;
    description: string | null;
    /** Paise; 0 is free and null is not published. */
    feePaise: number | null;
    feeNote: string | null;
    /** Doctors whose fee differs from the branch fee. */
    providerFees: { providerId: string; feePaise: number }[];
    translations: Translations<'name' | 'description' | 'feeNote'>;
  }[];
  updatedAt: string;
};

export type SiteLanguage = 'en' | 'mr' | 'hi';
export type SiteDesign = 'sunrise' | 'pulse' | 'arch';
/** Each design has four of these. Brand is the clinic's own colour. */
export type SitePalette =
  'teal' | 'blue' | 'plum' | 'marigold' | 'indigo' | 'green' | 'brand';
export type SitePictures =
  'general' | 'dental' | 'physiotherapy' | 'ayurveda' | 'laboratory';
/** Plain text. A missing language falls back to English. */
export type SiteText = Partial<Record<SiteLanguage, string>>;
export type SitePhoto = {
  /** A SITE_PHOTO file of the same organization. */
  id: string;
  description?: SiteText;
};
/** A photo that every clinic can use, by its name in the web app. */
export type SiteLibraryPhoto = {
  library:
    | 'blood-pressure'
    | 'stethoscope'
    | 'doctor-typing'
    | 'vegetables'
    | 'toothpaste'
    | 'toothbrush'
    | 'bamboo-toothbrushes'
    | 'stairs'
    | 'stretching'
    | 'running'
    | 'mortar-and-herbs'
    | 'turmeric'
    | 'spices'
    | 'ferns'
    | 'leaves'
    | 'green-leaves'
    | 'maple'
    | 'test-tubes'
    | 'microscope'
    | 'old-microscope';
};
/** Doctors, fees, hours and contact details are never copied into a section. */
export type SiteSection = {
  id: string;
  hidden?: boolean;
  heading?: SiteText;
} & (
  | {
      type: 'intro';
      text?: SiteText;
      photo: SitePhoto | SiteLibraryPhoto | null;
      buttons: ('queue' | 'call' | 'directions')[];
    }
  | {
      type: 'text';
      text?: SiteText;
      photo: SitePhoto | SiteLibraryPhoto | null;
    }
  | { type: 'list'; items: SiteText[] }
  | { type: 'doctors' | 'services' | 'timings' | 'contact' }
  | { type: 'photos'; photos: SitePhoto[] }
  | { type: 'questions'; items: { question: SiteText; answer: SiteText }[] }
  | { type: 'steps'; items: { title: SiteText; text: SiteText }[] }
  | {
      type: 'reasons';
      items: {
        id: string;
        title: SiteText;
        text: SiteText;
        /** Its fee shows while the clinic offers it. */
        serviceId?: string;
      }[];
      /** When to go to a hospital instead. */
      emergency?: SiteText;
    }
);
export type SitePage = {
  /** Fixed pages use their own name; pages the clinic adds use any other id. */
  id: string;
  /** Path after the language. Home is empty. */
  slug: string;
  title: SiteText;
  description?: SiteText;
  hidden?: boolean;
  sections: SiteSection[];
};
export type SiteContent = {
  design: SiteDesign;
  /** The design's first palette when missing. */
  palette?: SitePalette;
  /** General drawings when missing. */
  pictures?: SitePictures;
  /** Always includes English. */
  languages: SiteLanguage[];
  pages: SitePage[];
};
export type PublicSiteDoctor = Omit<
  RateCard['providers'][number],
  'weeklyHours'
> & {
  /** The doctor's page: /doctors/<slug>. */
  slug: string;
  /** Timings by branch slug. A branch without timings is left out. */
  hours: { branch: string; weeklyHours: WeeklyHours }[];
};
export type PublicSiteService = {
  id: string;
  name: string;
  description: string | null;
  translations: Translations<'name' | 'description'>;
  offers: {
    branch: string;
    /** Paise; 0 is free and null is not published. */
    feePaise: number | null;
    feeNote: string | null;
    translations: Translations<'feeNote'>;
    /** Every doctor who offers it here. The fee is null when it is the branch fee. */
    doctors: { id: string; feePaise: number | null }[];
  }[];
};
type SiteClinic = {
  organization: Pick<
    Organization,
    | 'name'
    | 'slug'
    | 'phone'
    | 'timezone'
    | 'logoUrl'
    | 'brandColor'
    | 'translations'
  >;
  branches: RateCard['branch'][];
};
/** A clinic's site, from its published content or, in the editor, its draft. */
export type LiveSite = SiteClinic & {
  state: 'LIVE';
  /** HOME has the home page, Terms and Privacy only. */
  tier: 'HOME' | 'FULL';
  /**
   * The design made for this clinic, by its folder in the web app. Null shows
   * the design in the content, also when the plan has no custom website.
   */
  customSite: string | null;
  content: SiteContent;
  /** Addresses of the photos used in the content, by id. */
  photos: Record<string, string>;
  /** False when the booking page has no queue to join. */
  bookingAvailable: boolean;
  doctors: PublicSiteDoctor[];
  services: PublicSiteService[];
};
/** What a visitor of a clinic's site can see. Draft text is never included. */
export type PublicSite =
  | LiveSite
  | (SiteClinic & {
      /** Only the contact details are shown. */
      state: 'PAUSED';
    });
/** This address leads to the clinic's own domain. */
export type MovedSite = { state: 'MOVED'; domain: string };

/** A DNS record that the clinic adds where it bought its domain. */
export type SiteDomainRecord = {
  type: 'A' | 'CNAME' | 'TXT';
  /** Without the domain, as DNS forms ask for it: @ or www. */
  name: string;
  value: string;
  ok: boolean;
  /** Where the name leads now, when that is wrong. Empty when nowhere. */
  found: string[];
};
export type SiteDomain = {
  name: string;
  /** The domain leads to the site, and the free address leads to the domain. */
  active: boolean;
  checkedAt: string;
  records: SiteDomainRecord[];
};

export type WebsiteVersion = {
  id: string;
  /** 1, 2, 3 for each clinic. */
  number: number;
  publishedAt: string;
  publishedBy: { firstName: string; lastName: string };
};
export type Website = {
  address: string;
  /** The free address. Null when free addresses are not set up. */
  host: string | null;
  /** The clinic's own domain. */
  domain: SiteDomain | null;
  draft: SiteContent;
  /** Send it back when saving or publishing. */
  updatedAt: string;
  /** Terms and Privacy were read and approved. */
  legalApproved: boolean;
  /** What visitors see; null while offline. */
  published: WebsiteVersion | null;
  /** The draft or its custom design differs from what visitors see. */
  changed: boolean;
  /** The design made for this clinic, by its folder in the web app. */
  customSite: string | null;
};
/** What the operator sees of a clinic's website. */
export type OrganizationWebsite = Pick<
  Website,
  'address' | 'host' | 'domain' | 'published' | 'customSite'
>;
/** What a clinic sees of its request for a website designed only for it. */
export type WebsiteRequest = {
  /** Asked, price agreed, or ready for the clinic to look at and publish. */
  state: 'ASKED' | 'MAKING' | 'READY';
  /** Websites the clinic likes. */
  links: string[];
  wishes: string;
  phone: string;
  /** The one-time price, once agreed. */
  pricePaise: number | null;
  createdAt: string;
};
/** The clinic's open request, and invented clinics that show what we can make. */
export type CustomWebsiteOffer = {
  request: WebsiteRequest | null;
  demos: { name: string; host: string }[];
};
/** An open request as the operator sees it. */
export type PlatformWebsiteRequest = WebsiteRequest & {
  id: string;
  organization: { id: string; name: string };
  createdBy: { firstName: string; lastName: string };
  agreedAt: string | null;
  note: string | null;
};
/** Something to look at before publishing. It never blocks publishing. */
export type SiteFinding = {
  kind: 'WORDS' | 'REGISTRATION' | 'TRANSLATION' | 'PHOTO';
  message: string;
  /** Left out when the text comes from the clinic's own records. */
  pageId?: string;
  sectionId?: string;
};
