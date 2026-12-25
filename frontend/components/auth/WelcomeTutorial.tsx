'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, CreditCard, History, Stethoscope, X } from 'lucide-react'

const steps = [
  {
    icon: Stethoscope,
    title: 'Start with a doctor',
    description: 'Choose a doctor to begin a private health conversation. MediCare can offer preliminary guidance, but it does not replace a qualified clinician or emergency care.',
    label: 'Consultations',
  },
  {
    icon: CreditCard,
    title: 'Connect an ABHA Health ID',
    description: 'You can verify or create an ABHA Health ID from the ABHA section. This step is optional; you can explore MediCare without one.',
    label: 'ABHA',
  },
  {
    icon: History,
    title: 'Keep track of your care',
    description: 'Find past conversations in History, save reminders in Notes, and explore the specialist appointment request process.',
    label: 'History, notes & appointments',
  },
  {
    icon: CalendarDays,
    title: 'You’re ready to begin',
    description: 'Your patient dashboard is a handy starting point for these tools. You can return to it anytime from the Patient tab.',
    label: 'Your patient dashboard',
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
