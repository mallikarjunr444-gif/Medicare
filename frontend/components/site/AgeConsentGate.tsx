'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ShieldAlert } from 'lucide-react'

/**
 * 18+ confirmation for consultations.
 *
 * Consultations (doctor video call, psychology, wellness and chat) are for
 * adults aged 18 or older only. Before one starts, the visitor must tick
 * two boxes: (1) "I am 18 or older" and (2) that they understand the AI /
 * not-a-doctor / not-for-emergencies disclaimer.
 *
 * The confirmation is remembered only for this browser session
 * (sessionStorage), so a visitor is asked once per visit — not on every
 * tap — and is asked again next time they come back. Nothing is sent to
 * a server and no birth date is collected.
 */
export const AGE_CONSENT_STORAGE_KEY = 'medicare-age-confirmed-v1'
const AGE_CONSENT_VALUE = '18-plus-confirmed'

export function hasAgeConsent(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(AGE_CONSENT_STORAGE_KEY) === AGE_CONSENT_VALUE
  } catch {
    return false
  }
}

export function rememberAgeConsent(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(AGE_CONSENT_STORAGE_KEY, AGE_CONSENT_VALUE)
  } catch {
    // Private mode may block storage; the gate will simply ask again next time.
  }
}

/** Small "18+" pill shown in the nav, hero, doctor cards and during a consultation. */
export function AgeBadge({ className = '' }: Readonly<{ className?: string }>) {
  return (
    <span
      title="For adults aged 18 and over only"
      aria-label="Adults only, aged 18 and over"
      className={`inline-flex h-6 shrink-0 items-center rounded-md border-2 border-red-600 px-1.5 text-[12px] font-extrabold leading-none tracking-tight text-red-600 ${className}`}
    >
      18+
    </span>
  )
}

interface AgeConsentGateProps {
  /** Called when both boxes are ticked and the visitor presses Continue. */
  onConfirm: () => void
  /** Called when the visitor exits (under-18 option, Back, or Escape). Never bypasses the gate. */
  onCancel: () => void
}

export function AgeConsentGate({ onConfirm, onCancel }: AgeConsentGateProps) {
  const [isEighteenPlus, setIsEighteenPlus] = useState(false)
  const [understandsAi, setUnderstandsAi] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const ageBoxRef = useRef<HTMLInputElement>(null)
  const canContinue = isEighteenPlus && understandsAi

  // Focus the first tick box on open, lock body scroll, and treat Escape as Exit (not as a bypass).
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ageBoxRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onCancel])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
      aria-describedby="age-gate-desc"
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-[0_24px_70px_rgba(0,0,0,0.4)] sm:p-8">
        {blocked ? (
          <>
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-600">
              <ShieldAlert size={30} aria-hidden="true" />
            </div>
            <h2 id="age-gate-title" className="text-center text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[#1d1d1f]">
              You can&rsquo;t continue yet
            </h2>
            <p id="age-gate-desc" className="mt-3 text-center text-[15px] leading-relaxed text-[#6e6e73]">
              MediCare consultations are for adults aged 18 and over. If you are under 18, please talk to a
              parent, guardian, teacher or a doctor about your health questions instead. If you feel unwell or
              unsafe, call <a href="tel:112" className="font-semibold text-red-600 underline">112</a>.
            </p>
            <button
              type="button"
              autoFocus
              onClick={onCancel}
              className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0071e3] px-6 text-[15px] font-medium text-white transition-colors hover:bg-[#0077ed] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
            >
              Go back
            </button>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <h2 id="age-gate-title" className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[#1d1d1f]">
                Adults only
              </h2>
              <span
                aria-hidden="true"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[3px] border-red-600 text-[20px] font-extrabold text-red-600"
              >
                18+
              </span>
            </div>
            <p id="age-gate-desc" className="mt-2 text-[15px] leading-relaxed text-[#6e6e73]">
              Consultations on MediCare are only for people aged <strong className="text-[#1d1d1f]">18 years or older</strong>.
              Please tick both boxes to continue — you&rsquo;ll be asked once per visit on this device.
            </p>
            <p lang="kn" className="mt-1 text-[13px] leading-relaxed text-[#86868b]">
              ಸಮಾಲೋಚನೆಗಳು 18 ವರ್ಷಕ್ಕಿಂತ ಮೇಲ್ಪಟ್ಟವರಿಗೆ ಮಾತ್ರ.
            </p>
            <p lang="hi" className="text-[13px] leading-relaxed text-[#86868b]">
              परामर्श केवल 18 वर्ष या उससे अधिक उम्र के लोगों के लिए है।
            </p>

            <div className="mt-5 space-y-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                  isEighteenPlus
                    ? 'border-[#0071e3] bg-[#0071e3]/[0.06]'
                    : 'border-[#d2d2d7] hover:border-[#0071e3]/60 hover:bg-[#f5f5f7]'
                }`}
              >
                <input
                  ref={ageBoxRef}
                  type="checkbox"
                  checked={isEighteenPlus}
                  onChange={(event) => setIsEighteenPlus(event.target.checked)}
                  aria-required="true"
                  className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-[#0071e3] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
                />
                <span className="text-[15px] leading-snug text-[#1d1d1f]">
                  <strong>I confirm I am 18 years of age or older.</strong>
                  <span lang="kn" className="mt-1 block text-[13px] text-[#6e6e73]">
                    ನನ್ನ ವಯಸ್ಸು 18 ವರ್ಷ ಅಥವಾ ಅದಕ್ಕಿಂತ ಹೆಚ್ಚು ಎಂದು ನಾನು ದೃಢೀಕರಿಸುತ್ತೇನೆ.
                  </span>
                  <span lang="hi" className="block text-[13px] text-[#6e6e73]">
                    मैं पुष्टि करता/करती हूँ कि मेरी उम्र 18 वर्ष या उससे अधिक है।
                  </span>
                </span>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                  understandsAi
                    ? 'border-[#0071e3] bg-[#0071e3]/[0.06]'
                    : 'border-[#d2d2d7] hover:border-[#0071e3]/60 hover:bg-[#f5f5f7]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={understandsAi}
                  onChange={(event) => setUnderstandsAi(event.target.checked)}
                  aria-required="true"
                  className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-[#0071e3] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
                />
                <span className="text-[15px] leading-snug text-[#1d1d1f]">
                  <strong>I understand the doctors are AI assistants — not real doctors.</strong> This is not
                  medical advice, a diagnosis or a treatment, and not for emergencies (call 112).
                  <span lang="kn" className="mt-1 block text-[13px] text-[#6e6e73]">
                    ವೈದ್ಯರು AI ಸಹಾಯಕರು — ನೈಜ ವೈದ್ಯರಲ್ಲ. ಇದು ವೈದ್ಯಕೀಯ ಸಲಹೆ, ರೋಗನಿರ್ಣಯ ಅಥವಾ ಚಿಕಿತ್ಸೆಯಲ್ಲ (112 ಗೆ ಕರೆ ಮಾಡಿ).
                  </span>
                  <span lang="hi" className="block text-[13px] text-[#6e6e73]">
                    मैं समझता/समझती हूँ कि डॉक्टर AI सहायक हैं — असली डॉक्टर नहीं। यह चिकित्सा सलाह, निदान या उपचार नहीं है (112 पर कॉल करें)।
                  </span>
                </span>
              </label>
            </div>

            <p aria-live="polite" className="mt-3 min-h-5 text-center text-[13px] text-[#6e6e73]">
              {canContinue ? 'Thank you — you can continue.' : 'Tick both boxes to continue.'}
            </p>

            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setBlocked(true)}
                className="inline-flex h-12 flex-1 items-center justify-center rounded-full border border-[#d2d2d7] px-5 text-[15px] font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
              >
                I am under 18 — Exit
              </button>
              <button
                type="button"
                disabled={!canContinue}
                onClick={onConfirm}
                className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0071e3] px-5 text-[15px] font-medium text-white transition-all hover:bg-[#0077ed] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continue to consultation <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-center text-[12px] leading-relaxed text-[#86868b]">
              By continuing you agree to the{' '}
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#1d1d1f]">Terms of Use</a>{' '}
              and{' '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#1d1d1f]">Privacy Policy</a>.
              Browsing this page does not need age confirmation.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
