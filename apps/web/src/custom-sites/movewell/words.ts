import type { SiteLanguage } from '@qms/types';

export const words: Record<SiteLanguage, { choose: string; ask: string }> = {
  en: {
    choose: 'Choose the closest one to see how we start and what it costs.',
    ask: 'Something else you want to know? Reception will answer it.',
  },
  mr: {
    choose: 'सर्वात जवळची जागा निवडा. सुरुवात कशी होते आणि शुल्क किती ते दिसेल.',
    ask: 'आणखी काही विचारायचे आहे? स्वागत कक्षात विचारा.',
  },
  hi: {
    choose: 'सबसे पास की जगह चुनें। शुरुआत कैसे होती है और शुल्क कितना है, दिखेगा।',
    ask: 'कुछ और पूछना है? रिसेप्शन पर पूछें।',
  },
};
