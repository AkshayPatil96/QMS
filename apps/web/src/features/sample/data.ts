// Example data for screens whose APIs don't exist yet (queues, tokens,
// notifications, analytics, displays, customer portal, platform metrics).
// Replace each consumer with a real query when its endpoint ships.
import {
  Activity,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleSlash,
  CircleX,
  Clock,
  Eye,
  Globe,
  Hourglass,
  LoaderCircle,
  Megaphone,
  MessageCircle,
  QrCode,
  Send,
  SkipForward,
  TriangleAlert,
  UserRound,
  UserX,
  CheckCheck,
  type LucideIcon,
} from 'lucide-react';
import type { BusinessCategory } from '@qms/types';

export type TokenStatus =
  | 'waiting'
  | 'called'
  | 'in_service'
  | 'completed'
  | 'skipped'
  | 'cancelled'
  | 'no_show';
export type SessionStatus = 'open' | 'paused' | 'closed';
export type Source = 'online' | 'qr' | 'reception' | 'whatsapp';
export type NotificationStatus =
  'pending' | 'processing' | 'sent' | 'delivered' | 'read' | 'failed';

type Tone = [label: string, className: string, icon: LucideIcon];
export const tokenStatus: Record<TokenStatus, Tone> = {
  waiting: ['Waiting', 'badge-info', Clock],
  called: ['Called', 'badge-primary', Megaphone],
  in_service: ['In service', 'badge-purple', Activity],
  completed: ['Completed', 'badge-success', CircleCheck],
  skipped: ['Skipped', 'badge-warning', SkipForward],
  cancelled: ['Cancelled', 'badge-danger', CircleX],
  no_show: ['No-show', 'badge-orange', UserX],
};
export const sessionStatus: Record<SessionStatus, Tone> = {
  open: ['Open', 'badge-success', CirclePlay],
  paused: ['Paused', 'badge-warning', CirclePause],
  closed: ['Closed', 'badge-neutral', CircleSlash],
};
export const notificationStatus: Record<NotificationStatus, Tone> = {
  pending: ['Pending', 'badge-neutral', Hourglass],
  processing: ['Processing', 'badge-info', LoaderCircle],
  sent: ['Sent', 'badge-info', Send],
  delivered: ['Delivered', 'badge-success', CheckCheck],
  read: ['Read', 'badge-primary', Eye],
  failed: ['Failed', 'badge-danger', TriangleAlert],
};
export const sources: Record<Source, [string, LucideIcon]> = {
  online: ['Online', Globe],
  qr: ['QR code', QrCode],
  reception: ['Reception', UserRound],
  whatsapp: ['WhatsApp', MessageCircle],
};

export type SampleProvider = {
  id: string;
  name: string;
  short: string;
  spec: string;
  room: string;
  onBreak: boolean;
  services: number[];
};
export type SampleService = {
  name: string;
  minutes: number;
  description: string;
  active: boolean;
};
export type SampleOrg = {
  prefix: string;
  brand: string;
  branch: string;
  city: string;
  address: string;
  phone: string;
  hours: string;
  room: string;
  providers: [SampleProvider, ...SampleProvider[]];
  services: [SampleService, ...SampleService[]];
};

const clinic: SampleOrg = {
  prefix: 'A',
  brand: '#0f766e',
  branch: 'Main Branch',
  city: 'Pune',
  address: '2nd floor, Lotus Plaza, FC Road, Pune 411004',
  phone: '+91 20 4012 3344',
  hours: 'Mon–Sat, 9:00–13:00 and 17:00–21:00',
  room: 'Room',
  providers: [
    {
      id: 'p1',
      name: 'Dr. Amit Sharma',
      short: 'Dr. Sharma',
      spec: 'General Physician',
      room: 'Room 1',
      onBreak: false,
      services: [0, 2],
    },
    {
      id: 'p2',
      name: 'Dr. Neha Patil',
      short: 'Dr. Patil',
      spec: 'Dentist',
      room: 'Room 2',
      onBreak: false,
      services: [1],
    },
    {
      id: 'p3',
      name: 'Dr. Rohan Mehta',
      short: 'Dr. Mehta',
      spec: 'Consultant',
      room: 'Room 3',
      onBreak: true,
      services: [0, 2],
    },
  ],
  services: [
    {
      name: 'General Consultation',
      minutes: 10,
      description: 'First visit or new complaint',
      active: true,
    },
    {
      name: 'Dental Consultation',
      minutes: 20,
      description: 'Check-up, cleaning advice and dental review',
      active: true,
    },
    {
      name: 'Follow-up Consultation',
      minutes: 5,
      description: 'Review of reports or ongoing treatment',
      active: true,
    },
  ],
};
const salon: SampleOrg = {
  prefix: 'S',
  brand: '#be185d',
  branch: 'Main Branch',
  city: 'Mumbai',
  address: 'Shop 4, Palm Grove, Linking Road, Mumbai 400050',
  phone: '+91 22 6611 2200',
  hours: 'Daily, 10:00–20:30',
  room: 'Chair',
  providers: [
    {
      id: 'p1',
      name: 'Alex',
      short: 'Alex',
      spec: 'Senior Stylist',
      room: 'Chair 1',
      onBreak: false,
      services: [0, 2],
    },
    {
      id: 'p2',
      name: 'Priya',
      short: 'Priya',
      spec: 'Hair Stylist',
      room: 'Chair 2',
      onBreak: false,
      services: [0, 2, 3],
    },
    {
      id: 'p3',
      name: 'Sam',
      short: 'Sam',
      spec: 'Grooming Specialist',
      room: 'Chair 3',
      onBreak: false,
      services: [1, 3],
    },
  ],
  services: [
    {
      name: 'Haircut',
      minutes: 30,
      description: 'Wash, cut and blow-dry',
      active: true,
    },
    {
      name: 'Beard Grooming',
      minutes: 15,
      description: 'Trim, shape and hot towel',
      active: true,
    },
    {
      name: 'Hair Styling',
      minutes: 45,
      description: 'Occasion styling and finishing',
      active: true,
    },
    {
      name: 'Facial',
      minutes: 40,
      description: 'Cleanse, exfoliate and mask',
      active: false,
    },
  ],
};
const general: SampleOrg = {
  prefix: 'T',
  brand: '#4f46e5',
  branch: 'Main Branch',
  city: 'Pune',
  address: 'Ground floor, Sai Complex, Baner Road, Pune 411045',
  phone: '+91 20 4012 7788',
  hours: 'Mon–Sat, 9:30–18:30',
  room: 'Counter',
  providers: [
    {
      id: 'p1',
      name: 'Kavya Reddy',
      short: 'Kavya',
      spec: 'Senior Associate',
      room: 'Counter 1',
      onBreak: false,
      services: [0, 1],
    },
    {
      id: 'p2',
      name: 'Imran Khan',
      short: 'Imran',
      spec: 'Associate',
      room: 'Counter 2',
      onBreak: false,
      services: [0, 2],
    },
    {
      id: 'p3',
      name: 'Meera Pillai',
      short: 'Meera',
      spec: 'Specialist',
      room: 'Counter 3',
      onBreak: true,
      services: [1, 2],
    },
  ],
  services: [
    {
      name: 'General Enquiry',
      minutes: 10,
      description: 'Questions and quick requests',
      active: true,
    },
    {
      name: 'New Application',
      minutes: 20,
      description: 'Forms, documents and verification',
      active: true,
    },
    {
      name: 'Collection',
      minutes: 5,
      description: 'Pick up a completed order',
      active: true,
    },
  ],
};

export function sampleOrg(category?: BusinessCategory): SampleOrg {
  if (category === 'HEALTHCARE' || category === 'DIAGNOSTICS') return clinic;
  if (category === 'BEAUTY_AND_WELLNESS') return salon;
  return general;
}

const names = [
  'Rahul Verma',
  'Sneha Kulkarni',
  'Arjun Desai',
  'Pooja Nair',
  'Imran Khan',
  'Kavya Reddy',
  'Vivek Joshi',
  'Ananya Iyer',
  'Sameer Gupta',
  'Meera Pillai',
  'Rohit Bhosale',
  'Fatima Shaikh',
  'Nikhil Rao',
  'Divya Menon',
  'Karan Malhotra',
  'Aisha Siddiqui',
  'Tejas Patwardhan',
  'Ritu Agarwal',
  'Harsh Jain',
];

export type Token = {
  no: string;
  n: number;
  name: string;
  phone: string;
  service: string;
  providerId: string;
  source: Source;
  checkedIn: boolean;
  status: TokenStatus;
  created: string;
  calledAt: string | null;
  startAt: string | null;
  doneAt: string | null;
  startedMs: number | null;
  priority: string | null;
  reason: string | null;
};

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
export const maskPhone = (i: number) =>
  `+91 9${8 + (i % 2)}•••••${String(210 + i * 37).slice(-3)}`;

export function makeQueue(org: SampleOrg, now: number): Token[] {
  const plan: Record<number, TokenStatus> = {
    12: 'completed',
    13: 'completed',
    14: 'completed',
    15: 'cancelled',
    16: 'completed',
    17: 'no_show',
    18: 'skipped',
    19: 'in_service',
  };
  const list: Token[] = [];
  for (let n = 12; n <= 31; n++) {
    const i = n - 12;
    const status = plan[n] ?? 'waiting';
    const available = org.providers.filter((p) => !p.onBreak);
    const provider = available[i % available.length] ?? org.providers[0];
    const service =
      org.services[provider.services[i % provider.services.length] ?? 0] ??
      org.services[0];
    const start = 9 * 60 + 2 + i * 6;
    const handled = ['completed', 'in_service', 'no_show', 'skipped'].includes(
      status,
    );
    list.push({
      no: `${org.prefix}-${String(n).padStart(3, '0')}`,
      n,
      name: names[i % names.length] ?? 'Guest',
      phone: maskPhone(i),
      service: service.name,
      providerId: provider.id,
      source:
        (['online', 'qr', 'reception', 'online', 'qr', 'whatsapp'] as const)[
          i % 6
        ] ?? 'online',
      checkedIn: status !== 'waiting' || n <= 23 || n === 26,
      status,
      created: hhmm(start),
      calledAt: handled ? hhmm(start + 40) : null,
      startAt:
        status === 'completed' || status === 'in_service'
          ? hhmm(start + 42)
          : null,
      doneAt: status === 'completed' ? hhmm(start + 52) : null,
      startedMs: status === 'in_service' ? now - (6 * 60 + 12) * 1000 : null,
      priority: n === 22 ? 'Senior citizen' : null,
      reason:
        status === 'cancelled' ? 'Cancelled from the tracking link' : null,
    });
  }
  return list;
}

export const days14 = [
  '23 Nov',
  '24',
  '25',
  '26',
  '27',
  '28',
  '29',
  '30',
  '1 Dec',
  '2',
  '3',
  '4',
  '5',
  '6',
];
export const hours = [
  '9',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
].map((h) => `${h}:00`);
export const dailyTokens = [
  38, 41, 35, 44, 47, 52, 22, 40, 43, 39, 48, 51, 55, 20,
];
export const peakHours = [6, 9, 11, 7, 2, 0, 0, 1, 8, 10, 9, 5];

export const categoryTerms: Record<BusinessCategory, [string, string, string]> =
  {
    HEALTHCARE: ['Patient', 'Doctor', 'Consultation'],
    BEAUTY_AND_WELLNESS: ['Client', 'Stylist', 'Treatment'],
    DIAGNOSTICS: ['Patient', 'Technician', 'Test'],
    AUTOMOTIVE: ['Customer', 'Technician', 'Service'],
    RESTAURANT: ['Guest', 'Host', 'Table'],
    RETAIL: ['Customer', 'Associate', 'Service'],
    OTHER: ['Customer', 'Provider', 'Service'],
  };

export const notificationRules: [
  name: string,
  trigger: string,
  template: string,
  on: boolean,
][] = [
  ['Token confirmation', 'When a token is created', 'token_confirmation', true],
  ['First reminder', 'When 5 customers are ahead', 'turn_approaching', true],
  ['Second reminder', 'When 3 customers are ahead', 'turn_approaching', true],
  [
    'Turn approaching',
    'When estimated wait is under 15 min',
    'turn_approaching',
    false,
  ],
  ["You're next", 'When 1 customer is ahead', 'you_are_next', true],
  ['Token called', 'When staff call the token', 'token_called', true],
  ['Queue paused', 'When the queue is paused', 'queue_paused', true],
  ['Queue resumed', 'When the queue resumes', 'queue_resumed', true],
  [
    'Significant delay',
    'When estimates grow by 20 min or more',
    'queue_delayed',
    true,
  ],
  ['Token skipped', 'When the token is skipped', 'token_skipped', true],
  ['Token cancelled', 'When the token is cancelled', 'token_cancelled', true],
  [
    'Service completed',
    'When service is completed',
    'service_completed',
    false,
  ],
];

export const platformOrgs = [
  [
    'City Care Clinic',
    'HEALTHCARE',
    'Kiran Deshpande',
    2,
    6,
    'ACTIVE',
    '2026-12-05',
  ],
  [
    'Urban Style Salon',
    'BEAUTY_AND_WELLNESS',
    'Kiran Deshpande',
    1,
    4,
    'ACTIVE',
    '2026-12-04',
  ],
  [
    'Meridian Diagnostics',
    'DIAGNOSTICS',
    'Kabir Mehta',
    3,
    11,
    'ACTIVE',
    '2026-12-02',
  ],
  [
    'Junction Auto',
    'AUTOMOTIVE',
    'Vikram Joshi',
    1,
    3,
    'INACTIVE',
    '2026-11-24',
  ],
  [
    'Juniper Kitchen',
    'RESTAURANT',
    'Sana Qureshi',
    1,
    5,
    'ACTIVE',
    '2026-11-20',
  ],
  ['Form & Finch', 'RETAIL', 'Arjun Nair', 2, 7, 'ACTIVE', '2026-11-12'],
  [
    'Smile Dental Studio',
    'HEALTHCARE',
    'Meera Iyer',
    1,
    3,
    'ACTIVE',
    '2026-10-11',
  ],
] as const;

export const auditEntries = [
  [
    'Platform Admin',
    'City Care Clinic',
    'organization.create',
    'Organization',
    '5 Dec 2026, 16:20',
    'success',
  ],
  [
    'Platform Admin',
    'Meridian Diagnostics',
    'owner.setup_code.reissue',
    'Membership',
    '4 Dec 2026, 11:02',
    'success',
  ],
  [
    'Kiran Deshpande',
    'City Care Clinic',
    'membership.role.update',
    'Membership',
    '4 Dec 2026, 10:40',
    'success',
  ],
  [
    'Sana Mirza',
    'City Care Clinic',
    'membership.deactivate',
    'Membership',
    '3 Dec 2026, 18:05',
    'denied',
  ],
  [
    'Platform Admin',
    'Junction Auto',
    'organization.deactivate',
    'Organization',
    '24 Nov 2026, 09:15',
    'success',
  ],
  [
    'System',
    'Juniper Kitchen',
    'whatsapp.template.sync',
    'Integration',
    '20 Nov 2026, 18:44',
    'failed',
  ],
] as const;
