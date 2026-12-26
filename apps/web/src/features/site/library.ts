import type { SiteLibraryPhoto, SitePictures, SiteText } from '@qms/types';
import type { StaticImageData } from 'next/image';
import bambooToothbrushes from './photos/bamboo-toothbrushes.webp';
import bloodPressure from './photos/blood-pressure.webp';
import doctorTyping from './photos/doctor-typing.webp';
import ferns from './photos/ferns.webp';
import greenLeaves from './photos/green-leaves.webp';
import leaves from './photos/leaves.webp';
import maple from './photos/maple.webp';
import microscope from './photos/microscope.webp';
import mortarAndHerbs from './photos/mortar-and-herbs.webp';
import oldMicroscope from './photos/old-microscope.webp';
import running from './photos/running.webp';
import spices from './photos/spices.webp';
import stairs from './photos/stairs.webp';
import stethoscope from './photos/stethoscope.webp';
import stretching from './photos/stretching.webp';
import testTubes from './photos/test-tubes.webp';
import toothbrush from './photos/toothbrush.webp';
import toothpaste from './photos/toothpaste.webp';
import turmeric from './photos/turmeric.webp';
import vegetables from './photos/vegetables.webp';

const photo = (
  image: StaticImageData,
  en: string,
  mr: string,
  hi: string,
): { image: StaticImageData; description: Required<SiteText> } => ({
  image,
  description: { en, mr, hi },
});

/**
 * What Pulse and Arch show at the top of Home until the clinic chooses a photo,
 * and what Arch has behind the address.
 */
export const usualPhotos: Record<
  SitePictures,
  Record<'intro' | 'contact', SiteLibraryPhoto>
> = {
  general: {
    intro: { library: 'stethoscope' },
    contact: { library: 'maple' },
  },
  dental: {
    intro: { library: 'toothbrush' },
    contact: { library: 'maple' },
  },
  physiotherapy: {
    intro: { library: 'stretching' },
    contact: { library: 'stairs' },
  },
  ayurveda: {
    intro: { library: 'mortar-and-herbs' },
    contact: { library: 'spices' },
  },
  laboratory: {
    intro: { library: 'test-tubes' },
    contact: { library: 'microscope' },
  },
};

/** The ready photos, with what they show. Sources are in photos/CREDITS.md. */
export const library: Record<
  SiteLibraryPhoto['library'],
  ReturnType<typeof photo>
> = {
  stethoscope: photo(
    stethoscope,
    'Stethoscope on a paper form',
    'कागदी फॉर्मवर ठेवलेला स्टेथोस्कोप',
    'काग़ज़ के फ़ॉर्म पर रखा स्टेथोस्कोप',
  ),
  'blood-pressure': photo(
    bloodPressure,
    'Blood pressure being measured, seen from above',
    'रक्तदाब मोजताना, वरून दिसणारे दृश्य',
    'रक्तचाप नापते हुए, ऊपर से दृश्य',
  ),
  'doctor-typing': photo(
    doctorTyping,
    'Stethoscope beside hands typing on a laptop',
    'लॅपटॉपवर टाइप करणारे हात आणि शेजारी स्टेथोस्कोप',
    'लैपटॉप पर टाइप करते हाथ और पास में स्टेथोस्कोप',
  ),
  vegetables: photo(
    vegetables,
    'Basket of fresh vegetables',
    'ताज्या भाज्यांची टोपली',
    'ताज़ी सब्ज़ियों की टोकरी',
  ),
  toothbrush: photo(toothbrush, 'Toothbrush', 'टूथब्रश', 'टूथब्रश'),
  toothpaste: photo(
    toothpaste,
    'Toothpaste on a toothbrush',
    'टूथब्रशवर टूथपेस्ट',
    'टूथब्रश पर टूथपेस्ट',
  ),
  'bamboo-toothbrushes': photo(
    bambooToothbrushes,
    'Two bamboo toothbrushes on a mat',
    'चटईवर बांबूचे दोन टूथब्रश',
    'चटाई पर बाँस के दो टूथब्रश',
  ),
  stretching: photo(
    stretching,
    'Person stretching a leg on a low wall',
    'कमी उंचीच्या भिंतीवर पाय ताणणारी व्यक्ती',
    'नीची दीवार पर पैर स्ट्रेच करता व्यक्ति',
  ),
  stairs: photo(
    stairs,
    'Feet walking down stone steps',
    'दगडी पायऱ्या उतरणारी पावले',
    'पत्थर की सीढ़ियाँ उतरते क़दम',
  ),
  running: photo(
    running,
    'Runner’s legs on an open road',
    'मोकळ्या रस्त्यावर धावणाऱ्या व्यक्तीचे पाय',
    'खुली सड़क पर दौड़ते व्यक्ति के पैर',
  ),
  'mortar-and-herbs': photo(
    mortarAndHerbs,
    'Fresh herbs in a mortar beside small oil bottles',
    'खलात ताजी वनस्पती आणि शेजारी तेलाच्या छोट्या बाटल्या',
    'खरल में ताज़ी जड़ी-बूटियाँ और पास में तेल की छोटी शीशियाँ',
  ),
  turmeric: photo(turmeric, 'Turmeric bulbs', 'हळदीचे कंद', 'हल्दी की गाँठें'),
  spices: photo(
    spices,
    'Heaps of spices and dried flowers',
    'मसाले आणि वाळलेल्या फुलांचे ढीग',
    'मसालों और सूखे फूलों के ढेर',
  ),
  'green-leaves': photo(
    greenLeaves,
    'Bright green leaves',
    'हिरवीगार पाने',
    'चमकीली हरी पत्तियाँ',
  ),
  leaves: photo(
    leaves,
    'Leaves in soft light',
    'मंद प्रकाशातील पाने',
    'हल्की रोशनी में पत्तियाँ',
  ),
  ferns: photo(ferns, 'Ferns', 'नेचे', 'फ़र्न के पौधे'),
  maple: photo(
    maple,
    'Leaves on a branch against the sky',
    'आकाशाच्या पार्श्वभूमीवर फांदीवरील पाने',
    'आसमान के आगे डाली पर पत्तियाँ',
  ),
  'test-tubes': photo(
    testTubes,
    'Test tubes in a rack',
    'स्टँडमधील टेस्ट ट्यूब',
    'रैक में रखी टेस्ट ट्यूब',
  ),
  microscope: photo(
    microscope,
    'Microscope on a wooden table',
    'लाकडी टेबलावरील सूक्ष्मदर्शक',
    'लकड़ी की मेज़ पर माइक्रोस्कोप',
  ),
  'old-microscope': photo(
    oldMicroscope,
    'Old brass and steel microscope',
    'जुना धातूचा सूक्ष्मदर्शक',
    'पुराना धातु का माइक्रोस्कोप',
  ),
};
