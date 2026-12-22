'use client'

import {
  ArrowRight,
  History,
  CalendarDays,
  FileText,
  CreditCard,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react'
import { UserAvatar } from '@/components/auth/UserAvatar'
import { ConsultationHistory } from '@/components/profile/ConsultationHistory'

type PatientDestination = 'consultation' | 'abha' | 'history' | 'notes' | 'appointments' | 'profile'

interface PatientDashboardProps {
  displayName: string
  isGuest: boolean
  email?: string | null
  photoUrl?: string | null
  onNavigate: (destination: PatientDestination) => void
}

const careActions: {
  destination: PatientDestination
  icon: typeof Stethoscope
  title: string
  description: string
  action: string
}[] = [
  {
    destination: 'abha',
    icon: CreditCard,
    title: 'ABHA Health ID (ABDM)',
    description: 'Verify, create, find, or scan your Ayushman Bharat Health Account before starting care.',
    action: 'Verify or create ABHA',
  },
  {
    destination: 'consultation',
    icon: Stethoscope,
    title: 'Talk with a doctor',
    description: 'Choose Dr. Smit or Dr. Ananya and start a private health conversation.',
    action: 'Start a consultation',
  },
  {
    destination: 'history',
    icon: History,
    title: 'Conversation history',
    description: 'Return to a previous care conversation or review its summary.',
    action: 'View history',
  },
  {
    destination: 'notes',
    icon: FileText,
    title: 'Personal health notes',
    description: 'Keep questions and reminders in this browser for your next clinician conversation.',
    action: 'Open notes',
  },
  {
    destination: 'appointments',
    icon: CalendarDays,
    title: 'Specialist appointments',
    description: 'Review the request process and contact a specialist from the available directory.',
    action: 'Explore appointments',
  },
]

export function PatientDashboard({ displayName, isGuest, email, photoUrl, onNavigate }: PatientDashboardProps) {
  const firstName = displayName.trim().split(/\s+/)[0] || 'Patient'

  return (
    <section className="mx-auto min-h-[calc(100dvh-4.25rem)] max-w-7xl px-4 py-7 sm:px-6 sm:py-10">
      <div className="grid gap-4 lg:grid-cols-[1.45fr_.75fr]">
        <div className="rounded-[1.75rem] bg-[#1d1d1f] p-6 text-white sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#cfe3fb]">Medicus Labs · Patient portal</p>
          <h1 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-4xl">
            Your care, in one place.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#cfe3fb] sm:text-base">
            Start a conversation or pick up where you left off.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('consultation')}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[#0058b0] transition hover:bg-[#f5f5f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
          >
            Talk to a doctor <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-[1.75rem] border border-[#d2d2d7] bg-white p-6 shadow-[0_4px_20px_rgba(34,71,56,.04)] sm:p-7">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6e6e73]">Your profile</p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#1d1d1f]">Welcome, {firstName}</h2>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f5f5f7] text-[#0058b0]">
                <ShieldCheck size={21} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#f5f5f7] p-3.5">
              <UserAvatar name={displayName} email={email} photoUrl={photoUrl} size={40} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1d1d1f]">{displayName}</p>
                <p className="mt-0.5 truncate text-xs text-[#6e6e73]">{isGuest ? 'Guest patient' : email || 'Patient account'}</p>
              </div>
              <span className="ml-auto h-2 w-2 rounded-full bg-[#0071e3]" aria-label="Profile active" />
            </div>
          </div>
          <p className="mt-5 text-xs leading-5 text-[#6e6e73]">
            Your conversations are associated with this profile.{' '}
            {!isGuest && (
              <button type="button" onClick={() => onNavigate('profile')} className="font-semibold text-[#0058b0] hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30">
                Edit your profile
              </button>
            )}
          </p>
        </div>
      </div>

      <div className="mt-9 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0058b0]">Your care</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1d1d1f]">What would you like to do?</h2>
        </div>
        <p className="mt-1 text-sm text-[#6e6e73]">Choose a next step whenever you’re ready.</p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {careActions.map(({ destination, icon: Icon, title, description, action }) => (
          <button
            key={destination}
            type="button"
            onClick={() => onNavigate(destination)}
            className="group flex min-h-56 flex-col rounded-2xl border border-[#d2d2d7] bg-white p-5 text-left shadow-[0_2px_8px_rgba(34,71,56,.03)] transition hover:-translate-y-0.5 hover:border-[#c7c7cc] hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#c7c7cc]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f5f5f7] text-[#0058b0] transition group-hover:bg-[#0058b0] group-hover:text-[#1d1d1f]">
              <Icon size={20} aria-hidden="true" />
            </span>
            <span className="mt-4 text-base font-semibold text-[#1d1d1f]">{title}</span>
            <span className="mt-1.5 text-sm leading-6 text-[#6e6e73]">{description}</span>
            <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-semibold text-[#0058b0]">
              {action}<ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        ))}
      </div>

      {!isGuest && (
        <div className="mt-9">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0058b0]">Saved to your account</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1d1d1f]">Recent consultations</h2>
          <div className="mt-5">
            <ConsultationHistory limit={5} onViewAll={() => onNavigate('history')} onStart={() => onNavigate('consultation')} />
          </div>
        </div>
      )}

      <div className="mt-9 flex flex-col gap-4 rounded-2xl border border-[#d2d2d7] bg-[#f5f5f7] p-5 sm:flex-row sm:items-center sm:p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#0058b0]">
          <ShieldCheck size={20} aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-[#1d1d1f]">A thoughtful place to start</h3>
          <p className="mt-1 text-sm leading-6 text-[#6e6e73]">
            MediCare offers AI health information and preliminary guidance. It does not replace a qualified clinician or emergency care.
          </p>
        </div>
      </div>
    </section>
  )
}
