import type { Metadata } from 'next'
import { LANGUAGE_ALTERNATES, LanguageLanding, type LandingCopy } from '@/components/site/LanguageLanding'

export const metadata: Metadata = {
  title: 'ಕನ್ನಡದಲ್ಲಿ AI ಆರೋಗ್ಯ ಮಾರ್ಗದರ್ಶನ',
  description: 'ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ, ನಿಮ್ಮ ಲಕ್ಷಣಗಳನ್ನು ತಿಳಿಸಿ ಮತ್ತು ಪ್ರಾಥಮಿಕ ಆರೋಗ್ಯ ಮಾರ್ಗದರ್ಶನ ಪಡೆಯಿರಿ. ಇದು ರೋಗನಿರ್ಣಯವಲ್ಲ.',
  alternates: { canonical: '/kn/', languages: LANGUAGE_ALTERNATES },
}

const copy: LandingCopy = {
  lang: 'kn',
  title: 'ಕನ್ನಡದಲ್ಲಿ AI ಆರೋಗ್ಯ ಸಹಾಯಕ',
  intro: 'MediCare ನಲ್ಲಿ ನೀವು ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ ನಿಮ್ಮ ಆರೋಗ್ಯದ ಕಾಳಜಿಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಬಹುದು.',
  cta: 'ಸಮಾಲೋಚನೆ ಪ್ರಾರಂಭಿಸಿ',
  emergency: 'MediCare ತುರ್ತು ಸೇವೆಯಲ್ಲ. ಎದೆ ನೋವು, ಉಸಿರಾಟದ ತೊಂದರೆ, ಹೆಚ್ಚು ರಕ್ತಸ್ರಾವ ಅಥವಾ ಆತ್ಮಹಾನಿಯ ಯೋಚನೆಗಳಿದ್ದರೆ ತಕ್ಷಣ ಕರೆ ಮಾಡಿ:',
  sections: [
    { heading: 'ಇದು ಹೇಗೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ', body: 'ನಿಮ್ಮ ಲಕ್ಷಣಗಳನ್ನು ತಿಳಿಸಿ, ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ ಮಾಹಿತಿ ಮತ್ತು ಪ್ರಾಥಮಿಕ ಮಾರ್ಗದರ್ಶನ ಪಡೆಯಿರಿ. ನೀವು ಹಂಚಿಕೊಳ್ಳುವ ವರದಿಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಸಹ ಇದು ನೆರವಾಗಬಹುದು.' },
    { heading: 'ತಿಳಿದಿರಬೇಕಾದದ್ದು', body: 'ಡಾ. ಅನನ್ಯಾ ಮತ್ತು ಡಾ. ಸ್ಮಿತ್ AI ಪಾತ್ರಗಳು, ಪರವಾನಗಿ ಪಡೆದ ವೈದ್ಯರಲ್ಲ. ಉತ್ತರಗಳು ತಪ್ಪಾಗಿರಬಹುದು. ಮುಖ್ಯ ವಿಷಯಗಳನ್ನು ಅರ್ಹ ವೈದ್ಯರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.' },
  ],
}

export default function KannadaPage() {
  return <LanguageLanding copy={copy} />
}
