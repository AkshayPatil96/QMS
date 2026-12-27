import type { SiteContent, SitePage, SiteText } from '@qms/types';

const say = (en: string, mr: string, hi: string): SiteText => ({ en, mr, hi });

const questions: SitePage['sections'][number] = {
  id: 'questions',
  type: 'questions',
  heading: say('Before you come', 'येण्यापूर्वी', 'आने से पहले'),
  items: [
    {
      question: say(
        "Do I need a doctor's letter?",
        'डॉक्टरांची चिठ्ठी लागते का?',
        'क्या डॉक्टर की पर्ची ज़रूरी है?',
      ),
      answer: say(
        'No. If you have one, or any scans and reports, bring them along.',
        'नाही. चिठ्ठी, स्कॅन किंवा अहवाल असल्यास सोबत आणा.',
        'नहीं। पर्ची, स्कैन या रिपोर्ट हो तो साथ लाएँ।',
      ),
    },
    {
      question: say('What should I wear?', 'कोणते कपडे घालावेत?', 'कैसे कपड़े पहनें?'),
      answer: say(
        'Loose clothes you can move in. For a knee or an ankle, shorts help.',
        'हालचाल करता येईल असे सैल कपडे. गुडघा किंवा घोट्यासाठी शॉर्ट्स सोयीचे असतात.',
        'ढीले कपड़े, जिनमें आसानी से हिल सकें। घुटने या टखने के लिए शॉर्ट्स ठीक रहते हैं।',
      ),
    },
    {
      question: say(
        'How many sessions will I need?',
        'किती सत्रे लागतील?',
        'कितने सेशन लगेंगे?',
      ),
      answer: say(
        'It depends on the problem. You get an estimate after the first assessment, and we look at it again as you go.',
        'ते त्रासावर अवलंबून आहे. पहिल्या तपासणीनंतर अंदाज सांगितला जातो आणि पुढे तो पुन्हा पाहिला जातो.',
        'यह परेशानी पर निर्भर है। पहली जाँच के बाद अंदाज़ा बताया जाता है और आगे उसे फिर देखा जाता है।',
      ),
    },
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
  ],
};

/**
 * The pages and text this design was made with. Terms, Privacy and languages
 * stay the clinic's, and so do pages it added itself.
 */
export function movewellContent(
  content: SiteContent,
  services: { id: string; name: string }[],
): SiteContent {
  const service = (name: string) => {
    const found = services.find((item) => item.name === name);
    return found && { serviceId: found.id };
  };
  const assessment = service('First Assessment');
  const pages: Record<string, Partial<SitePage>> = {
    home: {
      title: say('Home', 'मुख्यपृष्ठ', 'होम'),
      description: say(
        'Physiotherapy in Dadar, Mumbai, for sports injuries, back and neck pain, and stiff joints. See the fees and timings, and join the queue on your phone.',
        'दादर, मुंबई येथे खेळातील दुखापत, पाठ व मान दुखणे आणि आखडलेल्या सांध्यांसाठी फिजिओथेरपी. शुल्क आणि वेळा पहा आणि फोनवरून रांगेत सामील व्हा.',
        'दादर, मुंबई में खेल की चोट, पीठ और गर्दन के दर्द और जकड़े जोड़ों के लिए फिजियोथेरेपी। शुल्क और समय देखें और फ़ोन से कतार में शामिल हों।',
      ),
      sections: [
        {
          id: 'intro',
          type: 'intro',
          heading: say(
            "Let's get you moving",
            'चला, पुन्हा हालचाल सुरू करूया',
            'चलिए, फिर से चलना शुरू करें',
          ),
          text: say(
            'Physiotherapy in Dadar for sports injuries, back and neck pain, and stiff joints. See the fee and join the queue before you leave home.',
            'खेळातील दुखापत, पाठ व मान दुखणे आणि आखडलेल्या सांध्यांसाठी दादरमध्ये फिजिओथेरपी. घरातून निघण्यापूर्वी शुल्क पहा आणि रांगेत सामील व्हा.',
            'खेल की चोट, पीठ और गर्दन के दर्द और जकड़े जोड़ों के लिए दादर में फिजियोथेरेपी। घर से निकलने से पहले शुल्क देखें और कतार में शामिल हों।',
          ),
          photo: null,
          buttons: ['queue', 'call'],
        },
        {
          id: 'reasons',
          type: 'reasons',
          heading: say('Where does it hurt?', 'कुठे दुखते?', 'दर्द कहाँ है?'),
          // Each id is also where the design puts its tape on the photo.
          items: [
            {
              id: 'back',
              title: say('Lower back', 'कंबर', 'कमर'),
              text: say(
                'After lifting, sitting or a long ride. We look at how you bend, sit and stand before any treatment.',
                'वजन उचलल्यावर, बसून किंवा लांबच्या प्रवासानंतर. उपचारापूर्वी तुम्ही कसे वाकता, बसता आणि उभे राहता ते पाहिले जाते.',
                'वज़न उठाने, बैठने या लंबे सफ़र के बाद। इलाज से पहले देखा जाता है कि आप कैसे झुकते, बैठते और खड़े होते हैं।',
              ),
              ...assessment,
            },
            {
              id: 'knee',
              title: say('Knee', 'गुडघा', 'घुटना'),
              text: say(
                'On stairs, after a run or after surgery. We watch you walk and squat, then build up the leg step by step.',
                'जिन्यावर, धावल्यावर किंवा शस्त्रक्रियेनंतर. चालणे आणि बसणे पाहून पायाची ताकद हळूहळू वाढवली जाते.',
                'सीढ़ियों पर, दौड़ने के बाद या ऑपरेशन के बाद। चलना और बैठना देखकर पैर की ताक़त धीरे-धीरे बढ़ाई जाती है।',
              ),
              ...(service('Rehab After Surgery') ?? assessment),
            },
            {
              id: 'neck',
              title: say('Neck', 'मान', 'गर्दन'),
              text: say(
                'Stiff after long hours at a desk or a bad night. We check how far it turns and start with gentle movement.',
                'तासन्‌तास बसून किंवा झोप नीट न झाल्याने आखडलेली. मान किती वळते ते पाहून हलक्या हालचालींनी सुरुवात होते.',
                'घंटों बैठने या ठीक से न सोने पर जकड़ी हुई। गर्दन कितनी घूमती है, यह देखकर हल्की हरकत से शुरुआत होती है।',
              ),
              ...assessment,
            },
            {
              id: 'shoulder',
              title: say('Shoulder', 'खांदा', 'कंधा'),
              text: say(
                'Hard to lift your arm or sleep on one side. We test its range and strength, then plan exercises for both.',
                'हात वर करणे किंवा एका कुशीवर झोपणे अवघड. खांद्याची हालचाल आणि ताकद तपासून व्यायाम ठरवले जातात.',
                'हाथ उठाने या एक करवट सोने में मुश्किल। कंधे की हरकत और ताक़त जाँचकर कसरत तय होती है।',
              ),
              ...assessment,
            },
            {
              id: 'hip',
              title: say('Hip', 'खुबा', 'कूल्हा'),
              text: say(
                'Pain when you get up or climb stairs. We find out whether it comes from the hip or from the back.',
                'उठताना किंवा जिने चढताना दुखणे. त्रास खुब्याचा आहे की पाठीचा ते तपासले जाते.',
                'उठते या सीढ़ियाँ चढ़ते समय दर्द। जाँच में देखा जाता है कि दर्द कूल्हे से है या पीठ से।',
              ),
              ...assessment,
            },
            {
              id: 'ankle',
              title: say('Ankle', 'घोटा', 'टखना'),
              text: say(
                'A fresh twist, or an old sprain that keeps coming back. Tape supports it while you train your balance.',
                'नुकताच मुरगळलेला किंवा वारंवार मुरगळणारा. तोल सांभाळण्याचा सराव करताना टेपचा आधार मिळतो.',
                'अभी मुड़ा हुआ या बार-बार मुड़ने वाला। संतुलन की कसरत करते समय टेप का सहारा मिलता है।',
              ),
              ...(service('Sports Taping') ?? assessment),
            },
          ],
          emergency: say(
            'Cannot put weight on it, feeling numb, or a joint that looks out of place? Do not wait for a token. Go to the nearest hospital.',
            'वजन टाकता येत नाही, बधीरपणा आहे किंवा सांधा जागेवरून सरकल्यासारखा दिसतो? टोकनसाठी थांबू नका. जवळच्या रुग्णालयात जा.',
            'वज़न नहीं डाल पा रहे, सुन्नपन है या जोड़ खिसका हुआ दिखता है? टोकन का इंतज़ार न करें। सबसे पास के अस्पताल जाएँ।',
          ),
        },
        {
          id: 'fees',
          type: 'services',
          heading: say('What it costs', 'शुल्क किती', 'शुल्क कितना है'),
        },
        {
          id: 'steps',
          type: 'steps',
          heading: say('Your first session', 'तुमचे पहिले सत्र', 'आपका पहला सेशन'),
          items: [
            {
              title: say(
                'Take a token at home',
                'घरूनच टोकन घ्या',
                'घर से ही टोकन लें',
              ),
              text: say(
                'Your phone shows your number and how many people are before you.',
                'तुमचा क्रमांक आणि तुमच्या आधी किती जण आहेत ते फोनवर दिसते.',
                'आपका नंबर और आपसे पहले कितने लोग हैं, फ़ोन पर दिखता है।',
              ),
            },
            {
              title: say(
                'Show us the movement',
                'हालचाल करून दाखवा',
                'हरकत करके दिखाएँ',
              ),
              text: say(
                'We ask when it hurts, then test strength and range.',
                'कधी दुखते ते विचारून ताकद आणि हालचाल तपासली जाते.',
                'दर्द कब होता है, यह पूछकर ताक़त और हरकत जाँची जाती है।',
              ),
            },
            {
              title: say('Agree on the plan', 'उपचार ठरवा', 'इलाज तय करें'),
              text: say(
                'You hear what we suggest and what it costs. Then you decide.',
                'काय करायचे आणि खर्च किती ते सांगितले जाते. मग तुम्ही ठरवा.',
                'क्या करना है और ख़र्च कितना है, यह बताया जाता है। फिर आप तय करें।',
              ),
            },
            {
              title: say(
                'Go home with exercises',
                'व्यायाम शिकून घरी जा',
                'कसरत सीखकर घर जाएँ',
              ),
              text: say(
                'Two or three, shown to you first. None needs equipment.',
                'दोन-तीन व्यायाम, आधी करून दाखवलेले. साधनांची गरज नाही.',
                'दो-तीन कसरतें, पहले करके दिखाई हुई। किसी सामान की ज़रूरत नहीं।',
              ),
            },
          ],
        },
        { id: 'physio', type: 'doctors' },
        questions,
        {
          id: 'clinic',
          type: 'contact',
          heading: say(
            'Find us in Dadar',
            'दादरमध्ये आम्हाला भेटा',
            'दादर में हमसे मिलें',
          ),
        },
        {
          // The design ends the page with the text section that has this id.
          id: 'ending',
          type: 'text',
          heading: say('Your next move', 'तुमचे पुढचे पाऊल', 'आपका अगला क़दम'),
          text: say(
            'Take a token now and wait at home. Your phone shows when your turn is near.',
            'आत्ताच टोकन घ्या आणि घरीच थांबा. तुमची वेळ जवळ आली की फोनवर दिसेल.',
            'अभी टोकन लें और घर पर रुकें। बारी पास आने पर फ़ोन पर दिखेगा।',
          ),
          photo: null,
        },
      ],
    },
    services: {
      title: say('Fees', 'शुल्क', 'शुल्क'),
      sections: [{ id: 'fees', type: 'services' }],
    },
    doctors: {
      title: say('Physiotherapist', 'फिजिओथेरपिस्ट', 'फिजियोथेरेपिस्ट'),
      sections: [{ id: 'physio', type: 'doctors' }],
    },
    faq: {
      title: say('Questions', 'प्रश्न', 'सवाल'),
      hidden: false,
      sections: [questions],
    },
    contact: {
      title: say('Find us', 'पत्ता', 'पता'),
      sections: [{ id: 'clinic', type: 'contact' }],
    },
    about: { hidden: true },
    gallery: { hidden: true },
  };
  return {
    ...content,
    pictures: 'physiotherapy',
    pages: content.pages.map((page) => ({ ...page, ...pages[page.id] })),
  };
}
