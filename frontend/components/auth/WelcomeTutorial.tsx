'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, FileText, Mic, ShieldCheck, Stethoscope, X } from 'lucide-react'

const steps = [
  {
    icon: Stethoscope,
    title: 'Start a consultation',
    description: 'Open Patient or choose Consultation, then select a doctor. You’ll be guided through the checks before the session begins.',
    label: 'Step 1 · Choose a doctor',
  },
  {
    icon: ShieldCheck,
    title: 'Get ready for your session',
    description: 'Confirm you’re 18 or older and accept the consultation consent, choose a language, then allow camera access. The camera must stay on during the consultation.',
    label: 'Step 2 · Consent, language & camera',
  },
  {
    icon: Mic,
    title: 'Talk with the doctor',
    description: 'Tap the microphone to speak, or type in the chat. When you’re finished, choose “End call & summary” to end the session and review its summary.',
    label: 'Step 3 · Speak or type, then end the call',
  },
  {
    icon: FileText,
    title: 'Save and revisit sessions',
    description: 'From the summary, choose “Done & save summary.” While signed in, find past consultations and saved reports in Patient or History. Report saving depends on your connection.',
    label: 'Step 4 · Summary & history',
  },
  {
    icon: CalendarDays,
    title: 'Your dashboard has more',
    description: 'Use Notes for reminders and explore specialist appointment requests. ABHA Health ID setup is optional and available from the ABHA section.',
    label: 'Step 5 · Patient dashboard',
  },
]

export function WelcomeTutorial({ onClose, onComplete }: Readonly<{ onClose: () => void; onComplete: () => void }>) {
  const [stepIndex, setStepIndex] = useState(0)
  const step = steps[stepIndex]
  const Icon = step.icon
  const isLastStep = stepIndex === steps.length - 1

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#1d1d1f]/45 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tutorial-title"
        aria-describedby="welcome-tutorial-description"
        className="relative w-full max-w-lg rounded-t-[28px] bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-[#1d1d1f] shadow-2xl sm:rounded-[28px] sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tutorial"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#6e6e73] transition hover:bg-[#f5f5f7] hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="pr-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0058b0]">New to MediCare · {stepIndex + 1} of {steps.length}</p>
          <div className="mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5f5f7] text-[#0058b0]">
            <Icon size={23} aria-hidden="true" />
          </div>
          <h2 id="welcome-tutorial-title" className="mt-5 text-2xl font-semibold tracking-tight">{step.title}</h2>
          <p id="welcome-tutorial-description" className="mt-2 text-sm leading-6 text-[#6e6e73]">{step.description}</p>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#86868b]">{step.label}</p>
        </div>

        <div className="mt-7 flex items-center justify-between gap-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-3 text-sm font-medium text-[#6e6e73] hover:bg-[#f5f5f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30">
            Skip tutorial
          </button>
          <button
            type="button"
            onClick={() => isLastStep ? onComplete() : setStepIndex((current) => current + 1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0058b0] px-4 text-sm font-semibold text-white transition hover:bg-[#00458a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
          >
            {isLastStep ? 'Open patient dashboard' : 'Next'}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  )
}
