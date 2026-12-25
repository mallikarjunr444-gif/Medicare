import Link from 'next/link'
import { AgeBadge } from '@/components/site/AgeConsentGate'
import { SetDocumentLang } from '@/components/site/SetDocumentLang'

export interface LandingCopy {
  lang: 'kn' | 'hi'
  title: string
  intro: string
  cta: string
  sections: { heading: string; body?: string; items?: string[]; ordered?: boolean }[]
  emergency: string
}

export const LANGUAGE_ALTERNATES = { en: '/', kn: '/kn/', hi: '/hi/', 'x-default': '/' }

export function LanguageLanding({ copy }: { copy: LandingCopy }) {
  return (
    <>
    <SetDocumentLang lang={copy.lang} />
    <main id="main-content" lang={copy.lang} className="mx-auto min-h-[100dvh] max-w-[720px] px-5 py-14 text-[#1d1d1f]">
      <h1 className="text-[34px] font-semibold leading-[1.3] sm:text-[44px]">{copy.title}</h1>
      <p className="mt-5 text-[19px] leading-[1.7] text-[#6e6e73]">{copy.intro}</p>
      <p role="note" className="mt-6 rounded-2xl bg-red-50 p-5 text-[17px] leading-[1.7] text-red-900">
        {copy.emergency} <a href="tel:112" className="font-semibold underline">112</a> · <a href="tel:14416" className="font-semibold underline">14416</a>
      </p>
      <Link href="/" className="mt-8 inline-flex min-h-11 items-center rounded-full bg-[#0071e3] px-6 text-white">{copy.cta}</Link>
      <p className="mt-4 flex items-center gap-2 text-[15px] text-[#6e6e73]">
        <AgeBadge />
        {copy.lang === 'kn' ? 'ಸಮಾಲೋಚನೆಗಳು 18 ವರ್ಷಕ್ಕಿಂತ ಮೇಲ್ಪಟ್ಟವರಿಗೆ ಮಾತ್ರ.' : 'परामर्श केवल 18 वर्ष या उससे अधिक उम्र के लोगों के लिए है।'}
      </p>
      {copy.sections.map((s) => (
        <section key={s.heading} className="mt-10">
          <h2 className="text-[24px] font-semibold leading-[1.4]">{s.heading}</h2>
          {s.body && <p className="mt-3 text-[17px] leading-[1.8]">{s.body}</p>}
          {s.items && (s.ordered ? (
            <ol className="mt-3 list-decimal space-y-2 pl-6 text-[17px] leading-[1.8]">
              {s.items.map((item) => <li key={item}>{item}</li>)}
            </ol>
          ) : (
            <ul className="mt-3 list-disc space-y-2 pl-6 text-[17px] leading-[1.8]">
              {s.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ))}
        </section>
      ))}
      <nav aria-label="Languages" className="mt-12 flex gap-5 border-t pt-5 text-[14px]">
        <a href="/" lang="en">English</a><a href="/kn/" lang="kn">ಕನ್ನಡ</a><a href="/hi/" lang="hi">हिन्दी</a>
        <a href="/privacy/" lang="en">Privacy</a><a href="/terms/" lang="en">Terms</a>
      </nav>
    </main>
    </>
  )
}
