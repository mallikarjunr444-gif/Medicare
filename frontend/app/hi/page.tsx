import type { Metadata } from 'next'
import { LANGUAGE_ALTERNATES, LanguageLanding, type LandingCopy } from '@/components/site/LanguageLanding'

export const metadata: Metadata = {
  title: 'हिन्दी में AI स्वास्थ्य मार्गदर्शन',
  description: 'हिन्दी में बोलें या टाइप करें, अपने लक्षण बताएं और प्रारंभिक स्वास्थ्य मार्गदर्शन पाएं। यह निदान नहीं है।',
  alternates: { canonical: '/hi/', languages: LANGUAGE_ALTERNATES },
}

const copy: LandingCopy = {
  lang: 'hi',
  title: 'हिन्दी में AI स्वास्थ्य सहायक',
  intro: 'MediCare पर आप हिन्दी में बोलकर या टाइप करके अपनी स्वास्थ्य संबंधी चिंताएं साझा कर सकते हैं।',
  cta: 'परामर्श शुरू करें',
  emergency: 'MediCare आपातकालीन सेवा नहीं है। सीने में दर्द, सांस लेने में तकलीफ, तेज़ रक्तस्राव या खुद को नुकसान पहुंचाने के विचार हों तो तुरंत कॉल करें:',
  sections: [
    { heading: 'यह कैसे मदद करता है', body: 'अपने लक्षण बताएं और सामान्य स्वास्थ्य जानकारी व प्रारंभिक मार्गदर्शन पाएं। यह आपकी साझा की गई रिपोर्ट समझने में भी मदद कर सकता है।' },
    { heading: 'ध्यान रखें', body: 'डॉ. अनन्या और डॉ. स्मित AI पात्र हैं, लाइसेंस प्राप्त डॉक्टर नहीं। उत्तर गलत हो सकते हैं। ज़रूरी बातों की पुष्टि योग्य डॉक्टर से करें।' },
  ],
}

export default function HindiPage() {
  return <LanguageLanding copy={copy} />
}
