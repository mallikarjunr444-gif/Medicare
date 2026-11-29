'use client'

import { useEffect, useState } from 'react'
import { ClipboardList, X } from 'lucide-react'
import { errorMessage, selfCheckApi, type SelfCheckInstrument } from '@/lib/psychApi'

interface Props {
  language: 'en' | 'hi' | 'kn' | string
  sessionId?: string | null
  onClose: () => void
  onCompleted: (name: string) => void
}

const T = {
  en: { title: 'Quick self-check', pick: 'Choose a short questionnaire. You can stop at any time. It is a screening tool, not a diagnosis.', start: 'Start', back: 'Back', next: 'Next', submit: 'Submit', close: 'Close', done: 'Thank you for completing it.', reviewed: 'Your answers are saved for a psychologist to review with you. Scores are not shown here because a number on its own can mislead.', q: 'Question', of: 'of', wording: 'Official English wording. Validated Hindi and Kannada versions are not available yet.', loading: 'Loading…' },
  hi: { title: 'त्वरित स्व-जाँच', pick: 'एक छोटी प्रश्नावली चुनें। आप कभी भी रुक सकते हैं। यह एक स्क्रीनिंग उपकरण है, निदान नहीं।', start: 'शुरू करें', back: 'पीछे', next: 'आगे', submit: 'जमा करें', close: 'बंद करें', done: 'इसे पूरा करने के लिए धन्यवाद।', reviewed: 'आपके उत्तर मनोवैज्ञानिक द्वारा आपके साथ समीक्षा के लिए सहेजे गए हैं। अकेला अंक भ्रामक हो सकता है, इसलिए स्कोर यहाँ नहीं दिखाए जाते।', q: 'प्रश्न', of: 'में से', wording: 'आधिकारिक अंग्रेज़ी शब्दावली। मान्य हिंदी और कन्नड़ संस्करण अभी उपलब्ध नहीं हैं।', loading: 'लोड हो रहा है…' },
  kn: { title: 'ತ್ವರಿತ ಸ್ವಯಂ ಪರಿಶೀಲನೆ', pick: 'ಒಂದು ಸಣ್ಣ ಪ್ರಶ್ನಾವಳಿಯನ್ನು ಆರಿಸಿ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ನಿಲ್ಲಿಸಬಹುದು. ಇದು ಪರೀಕ್ಷಾ ಸಾಧನ, ರೋಗನಿರ್ಣಯವಲ್ಲ.', start: 'ಪ್ರಾರಂಭಿಸಿ', back: 'ಹಿಂದೆ', next: 'ಮುಂದೆ', submit: 'ಸಲ್ಲಿಸಿ', close: 'ಮುಚ್ಚಿ', done: 'ಇದನ್ನು ಪೂರ್ಣಗೊಳಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.', reviewed: 'ನಿಮ್ಮ ಉತ್ತರಗಳನ್ನು ಮನೋವಿಜ್ಞಾನಿ ನಿಮ್ಮೊಂದಿಗೆ ಪರಿಶೀಲಿಸಲು ಉಳಿಸಲಾಗಿದೆ. ಒಂದೇ ಸಂಖ್ಯೆ ದಾರಿ ತಪ್ಪಿಸಬಹುದು, ಆದ್ದರಿಂದ ಅಂಕಗಳನ್ನು ಇಲ್ಲಿ ತೋರಿಸುವುದಿಲ್ಲ.', q: 'ಪ್ರಶ್ನೆ', of: 'ರಲ್ಲಿ', wording: 'ಅಧಿಕೃತ ಇಂಗ್ಲಿಷ್ ಪದಗಳು. ಮಾನ್ಯ ಹಿಂದಿ ಮತ್ತು ಕನ್ನಡ ಆವೃತ್ತಿಗಳು ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.', loading: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…' },
} as const

export function SelfCheckPanel({ language, sessionId, onClose, onCompleted }: Props) {
  const t = T[language === 'hi' || language === 'kn' ? language : 'en']
  const [list, setList] = useState<SelfCheckInstrument[] | null>(null)
  const [ins, setIns] = useState<SelfCheckInstrument | null>(null)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [support, setSupport] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let live = true
    selfCheckApi.instruments().then((r) => live && setList(r)).catch((e) => live && setError(errorMessage(e)))
    return () => { live = false }
  }, [])

  const submit = async () => {
    if (!ins) return
    setBusy(true); setError(null)
    try {
      const r = await selfCheckApi.submit(ins.id, answers, language, sessionId)
      setSupport(r.support_message); setDone(true); onCompleted(ins.name)
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const btn = 'inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-clinic-teal/30 disabled:opacity-50'
  const total = ins?.items.length ?? 0

  return (
    <div role="dialog" aria-modal="true" aria-label={t.title} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2"><ClipboardList size={18} className="text-clinic-teal" aria-hidden="true" /><h2 className="text-base font-semibold">{t.title}</h2></div>
          <button onClick={onClose} aria-label={t.close} className="rounded-lg p-2 hover:bg-slate-100"><X size={18} /></button>
        </div>

        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {done ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm font-medium">{t.done}</p>
            {support && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{support}</p>}
            <p className="text-sm text-slate-600">{t.reviewed}</p>
            <button onClick={onClose} className={`${btn} bg-clinic-teal text-white`}>{t.close}</button>
          </div>
        ) : !ins ? (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-slate-600">{t.pick}</p>
            {!list && !error && <p className="text-sm text-slate-500">{t.loading}</p>}
            {list?.map((i) => (
              <button key={i.id} onClick={() => { setIns(i); setStep(0); setAnswers({}) }} className="w-full rounded-2xl border border-slate-200 p-3 text-left hover:border-clinic-teal">
                <span className="block text-sm font-semibold">{i.name}</span>
                <span className="block text-xs text-slate-500">{i.full_name} · {i.items.length} {t.q.toLowerCase()}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true"><div className="h-full bg-clinic-teal transition-all" style={{ width: `${((step + 1) / total) * 100}%` }} /></div>
            <p className="text-xs text-slate-500" aria-live="polite">{ins.name} · {t.q} {step + 1} {t.of} {total}</p>
            {step === 0 && <p className="text-xs text-slate-500">{ins.intro}</p>}
            <fieldset>
              <legend className="text-sm font-medium">{ins.items[step]}</legend>
              <div className="mt-2 space-y-2">
                {ins.options.map((o, v) => (
                  <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm ${answers[String(step)] === v ? 'border-clinic-teal bg-teal-50' : 'border-slate-200'}`}>
                    <input type="radio" name={`q${step}`} checked={answers[String(step)] === v} onChange={() => setAnswers((a) => ({ ...a, [String(step)]: v }))} />{o}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="text-[11px] text-slate-500">{t.wording}{ins.attribution ? ` ${ins.attribution}` : ''}</p>
            <div className="flex justify-between gap-2">
              <button disabled={step === 0 || busy} onClick={() => setStep((s) => s - 1)} className={`${btn} border border-slate-200`}>{t.back}</button>
              {step < total - 1
                ? <button disabled={answers[String(step)] === undefined} onClick={() => setStep((s) => s + 1)} className={`${btn} bg-clinic-teal text-white`}>{t.next}</button>
                : <button disabled={answers[String(step)] === undefined || busy} onClick={submit} className={`${btn} bg-clinic-teal text-white`}>{t.submit}</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
