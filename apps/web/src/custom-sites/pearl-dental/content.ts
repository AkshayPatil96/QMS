import type { SiteContent, SitePage, SiteText } from '@qms/types';

const say = (en: string, mr: string, hi: string): SiteText => ({ en, mr, hi });

const questions: SitePage['sections'][number] = {
  id: 'questions',
  type: 'questions',
  heading: say('Common questions', 'नेहमीचे प्रश्न', 'आम सवाल'),
  items: [
    {
      question: say(
        'Can I come without a token?',
        'टोकन न घेता येता येईल का?',
        'क्या बिना टोकन के आ सकते हैं?',
      ),
      answer: say(
        'Yes. Reception gives you one when you arrive.',
        'हो. तुम्ही आल्यावर स्वागत कक्षात टोकन मिळेल.',
        'हाँ। आने पर रिसेप्शन से टोकन मिल जाएगा।',
      ),
    },
    {
      question: say(
        'Can I see how long the queue is?',
        'रांग किती मोठी आहे हे पाहता येईल का?',
        'क्या कतार कितनी लंबी है, यह देख सकते हैं?',
      ),
      answer: say(
        'Yes. After you take a token, your phone shows how many people are before you and updates by itself.',
        'हो. टोकन घेतल्यावर तुमच्या आधी किती जण आहेत ते फोनवर दिसते आणि आपोआप बदलत राहते.',
        'हाँ। टोकन लेने के बाद आपके फ़ोन पर दिखता है कि आपसे पहले कितने लोग हैं, और यह अपने आप बदलता रहता है।',
      ),
    },
    {
      question: say(
        'Is the fee the same at both branches?',
        'दोन्ही शाखांमध्ये शुल्क सारखेच आहे का?',
        'क्या दोनों शाखाओं में शुल्क एक जैसा है?',
      ),
      answer: say(
        'Yes. The fees on this website are for both branches.',
        'हो. या वेबसाइटवरील शुल्क दोन्ही शाखांसाठी आहे.',
        'हाँ। इस वेबसाइट पर लिखा शुल्क दोनों शाखाओं के लिए है।',
      ),
    },
    {
      question: say('What should I bring?', 'सोबत काय आणावे?', 'साथ में क्या लाएँ?'),
      answer: say(
        'Old X-rays or prescriptions if you have them, and the names of any medicines you take.',
        'जुने एक्स-रे किंवा औषधचिठ्ठ्या असल्यास त्या, आणि तुम्ही घेत असलेल्या औषधांची नावे.',
        'पुराने एक्स-रे या पर्चे हों तो वे, और जो दवाएँ आप लेते हैं उनके नाम।',
      ),
    },
  ],
};

/**
 * The pages and text this design was made with. Terms, Privacy and languages
 * stay the clinic's, and so do pages it added itself.
 */
export function pearlDentalContent(
  content: SiteContent,
  services: { id: string; name: string }[],
): SiteContent {
  const service = (name: string) => {
    const found = services.find((item) => item.name === name);
    return found && { serviceId: found.id };
  };
  const checkUp = service('Dental Check-up');
  const cleaning = service('Scaling and Polishing');
  const pages: Record<string, Partial<SitePage>> = {
    home: {
      title: say('Home', 'मुख्यपृष्ठ', 'होम'),
      description: say(
        'Dental check-ups, scaling and polishing in Baner and Wakad, Pune. See the fees and timings, and join the queue on your phone.',
        'बाणेर आणि वाकड, पुणे येथे दंत तपासणी, स्केलिंग आणि पॉलिशिंग. शुल्क आणि वेळा पहा आणि फोनवरून रांगेत सामील व्हा.',
        'बाणेर और वाकड, पुणे में दाँतों की जाँच, स्केलिंग और पॉलिशिंग। शुल्क और समय देखें और फ़ोन से कतार में शामिल हों।',
      ),
      sections: [
        {
          id: 'intro',
          type: 'intro',
          heading: say(
            'Dental care in Baner and Wakad',
            'बाणेर आणि वाकडमध्ये दातांची काळजी',
            'बाणेर और वाकड में दाँतों की देखभाल',
          ),
          text: say(
            'Check-ups, scaling and polishing with Dr. Riya Das. See the fee and join the queue before you leave home.',
            'डॉ. रिया दास यांच्याकडे तपासणी, स्केलिंग आणि पॉलिशिंग. घरातून निघण्यापूर्वी शुल्क पहा आणि रांगेत सामील व्हा.',
            'डॉ. रिया दास के पास जाँच, स्केलिंग और पॉलिशिंग। घर से निकलने से पहले शुल्क देखें और कतार में शामिल हों।',
          ),
          photo: null,
          buttons: ['queue', 'call'],
        },
        {
          id: 'reasons',
          type: 'reasons',
          // Each id is also the name of the sign on its tooth.
          items: [
            {
              id: 'pain',
              title: say('Tooth pain', 'दातदुखी', 'दाँत में दर्द'),
              text: say(
                'The dentist finds out which tooth it is and tells you what can be done.',
                'कोणता दात दुखतो ते डॉक्टर तपासतात आणि काय करता येईल ते सांगतात.',
                'जाँच से पता चलता है कि कौन सा दाँत दुख रहा है और क्या किया जा सकता है।',
              ),
              ...checkUp,
            },
            {
              id: 'gums',
              title: say('Bleeding gums', 'हिरड्यांतून रक्त येणे', 'मसूड़ों से ख़ून आना'),
              text: say(
                'The dentist looks at your gums and tells you whether a cleaning is enough.',
                'डॉक्टर हिरड्या तपासतात आणि फक्त साफसफाई पुरेशी आहे का ते सांगतात.',
                'मसूड़ों की जाँच के बाद आपको बताया जाता है कि सिर्फ़ सफ़ाई काफ़ी है या नहीं।',
              ),
              ...checkUp,
            },
            {
              id: 'stains',
              title: say(
                'Stains or hard deposits',
                'डाग किंवा कडक थर',
                'दाग़ या जमी हुई परत',
              ),
              text: say(
                'Scaling takes off the hard deposits. Polishing then makes the teeth smooth.',
                'स्केलिंगने कडक थर निघतो. त्यानंतर पॉलिशिंगने दात गुळगुळीत होतात.',
                'स्केलिंग से जमी हुई परत निकलती है। फिर पॉलिशिंग से दाँत चिकने हो जाते हैं।',
              ),
              ...cleaning,
            },
            {
              id: 'crack',
              title: say(
                'Chipped or cracked tooth',
                'दाताचा तुकडा पडणे किंवा तडा',
                'दाँत टूटना या दरार',
              ),
              text: say(
                'Bring the broken piece if you have it. The dentist checks how deep the crack goes.',
                'तुटलेला तुकडा असल्यास सोबत आणा. तडा किती खोल आहे ते डॉक्टर तपासतात.',
                'टूटा हुआ टुकड़ा हो तो साथ लाएँ। जाँच में देखा जाता है कि दरार कितनी गहरी है।',
              ),
              ...checkUp,
            },
            {
              id: 'check',
              title: say('A regular check', 'नियमित तपासणी', 'नियमित जाँच'),
              text: say(
                'Nothing hurts? A look once in a while finds small problems early.',
                'काही दुखत नाही? अधूनमधून तपासल्यास लहान त्रास लवकर लक्षात येतात.',
                'कुछ दुख नहीं रहा? बीच-बीच में दिखाने से छोटी परेशानी जल्दी पता चल जाती है।',
              ),
              ...checkUp,
            },
          ],
          emergency: say(
            'Swelling in the face, fever with the pain, or bleeding that will not stop? Do not wait for a token. Go to the nearest hospital.',
            'चेहऱ्यावर सूज, दुखण्यासोबत ताप किंवा न थांबणारा रक्तस्राव? टोकनसाठी थांबू नका. जवळच्या रुग्णालयात जा.',
            'चेहरे पर सूजन, दर्द के साथ बुख़ार या न रुकने वाला ख़ून? टोकन का इंतज़ार न करें। सबसे पास के अस्पताल जाएँ।',
          ),
        },
        {
          id: 'fees',
          type: 'services',
          heading: say('Treatments and fees', 'उपचार आणि शुल्क', 'इलाज और शुल्क'),
        },
        {
          id: 'steps',
          type: 'steps',
          items: [
            {
              title: say(
                'Take a token at home',
                'घरूनच टोकन घ्या',
                'घर से ही टोकन लें',
              ),
              text: say(
                'Choose your branch and treatment. Your number shows on your phone.',
                'शाखा आणि उपचार निवडा. तुमचा क्रमांक फोनवर दिसेल.',
                'अपनी शाखा और इलाज चुनें। आपका नंबर फ़ोन पर दिखेगा।',
              ),
            },
            {
              title: say(
                'Come when your turn is near',
                'तुमची वेळ जवळ आल्यावर या',
                'बारी पास आने पर आएँ',
              ),
              text: say(
                'The same page shows how many people are before you.',
                'तुमच्या आधी किती जण आहेत ते त्याच पानावर दिसते.',
                'उसी पेज पर दिखता है कि आपसे पहले कितने लोग हैं।',
              ),
            },
            {
              title: say(
                'Sit down with the dentist',
                'डॉक्टरांना भेटा',
                'डॉक्टर से मिलें',
              ),
              text: say(
                'Dr. Riya Das checks your teeth and explains what needs doing.',
                'डॉ. रिया दास दात तपासतात आणि काय करावे लागेल ते समजावून सांगतात.',
                'डॉ. रिया दास से समझें कि आपके दाँतों के लिए क्या करना होगा।',
              ),
            },
            {
              title: say(
                'Hear the fee, then decide',
                'शुल्क ऐका, मग ठरवा',
                'शुल्क सुनें, फिर तय करें',
              ),
              text: say(
                'You know the cost before any treatment starts.',
                'उपचार सुरू होण्यापूर्वी खर्च तुम्हाला माहीत असतो.',
                'इलाज शुरू होने से पहले आपको खर्च पता होता है।',
              ),
            },
          ],
        },
        { id: 'dentist', type: 'doctors' },
        questions,
        {
          id: 'branches',
          type: 'contact',
          heading: say(
            'Two branches in Pune',
            'पुण्यात दोन शाखा',
            'पुणे में दो शाखाएँ',
          ),
        },
        {
          // The design gives a text section with this id the dental lamp.
          id: 'ending',
          type: 'text',
          heading: say(
            'Take your token for today',
            'आजचे टोकन घ्या',
            'आज का टोकन लें',
          ),
          text: say(
            'Wait at home, not in the waiting room. Your phone tells you when your turn is near.',
            'प्रतीक्षा कक्षात नाही, घरीच थांबा. तुमची वेळ जवळ आली की फोनवर दिसेल.',
            'वेटिंग रूम में नहीं, घर पर रुकें। बारी पास आने पर फ़ोन पर दिखेगा।',
          ),
          photo: null,
        },
      ],
    },
    services: {
      title: say('Treatments', 'उपचार', 'इलाज'),
      sections: [{ id: 'fees', type: 'services' }],
    },
    doctors: {
      title: say('Dentist', 'डॉक्टर', 'डॉक्टर'),
      sections: [{ id: 'dentist', type: 'doctors' }],
    },
    contact: {
      title: say('Branches', 'शाखा', 'शाखाएँ'),
      sections: [{ id: 'branches', type: 'contact' }],
    },
    faq: {
      title: say('Questions', 'प्रश्न', 'सवाल'),
      hidden: false,
      sections: [questions],
    },
    about: { hidden: true },
    gallery: { hidden: true },
  };
  return {
    ...content,
    pictures: 'dental',
    pages: content.pages.map((page) => ({ ...page, ...pages[page.id] })),
  };
}
