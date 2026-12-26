import type { SiteLanguage } from '@qms/types';

export const words: Record<
  SiteLanguage,
  { choose: string; sameFee: string; ask: string }
> = {
  en: {
    choose: 'Choose the closest one to see the treatment and its fee.',
    sameFee: 'The fee is the same at every branch.',
    ask: 'Something else on your mind? Reception will answer it.',
  },
  mr: {
    choose: 'सर्वात जवळचा त्रास निवडा. उपचार आणि त्याचे शुल्क दिसेल.',
    sameFee: 'सर्व शाखांमध्ये शुल्क सारखेच आहे.',
    ask: 'आणखी काही विचारायचे आहे? स्वागत कक्षात विचारा.',
  },
  hi: {
    choose: 'सबसे मिलती-जुलती परेशानी चुनें। इलाज और उसका शुल्क दिखेगा।',
    sameFee: 'सभी शाखाओं में शुल्क एक जैसा है।',
    ask: 'कुछ और पूछना है? रिसेप्शन पर पूछें।',
  },
};
