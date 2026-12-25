'use client'

import dynamic from 'next/dynamic'
import { useCallback, useState } from 'react'
import { useDoctorSpeech } from '@/components/doctor/useDoctorSpeech'
import type { DoctorExpression } from '@/lib/doctorExpression'
import type { DoctorState } from '@/lib/doctorTypes'

const PhotorealisticDigitalHuman = dynamic(
  () => import('@/components/doctor/PhotorealisticDigitalHuman').then((module) => module.PhotorealisticDigitalHuman),
  { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-slate-500">Loading Dr. Ananya…</div> },
)

const SAMPLE = "Hello, I'm Dr. Ananya. I'm here to listen and help you think through your health questions. What would you like to talk about today?"

export default function DrAnanyaAvatarPreviewPage() {
  const [doctorState, setDoctorState] = useState<DoctorState>('listening')
  const [expression, setExpression] = useState<DoctorExpression>('warm')
  const onStateChange = useCallback((state: DoctorState) => setDoctorState(state), [])
  const speech = useDoctorSpeech({ doctorId: 'dr_ananya', language: 'en', onStateChange })

  return (
    <main className="min-h-screen bg-[#f4f7f8] px-4 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">MediCare · avatar preview</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Dr. Ananya</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Her original portrait drives the face. Blinks, eye movement, gentle hair motion, and speech-timed lip movement follow the same renderer used in consultations.
            </p>
          </div>
          <a href="/" className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Back to MediCare
          </a>
        </header>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-[0_24px_70px_-35px_rgba(15,47,54,.38)]">
          <div className="h-[min(68vh,680px)] min-h-[420px]">
            <PhotorealisticDigitalHuman
              doctorId="dr_ananya"
              doctorState={doctorState}
              isMuted={speech.isMuted}
              hasSeparateTtsAudio={false}
              subtitles={speech.subtitles}
              fallbackSpeechLevel={speech.audioLevel}
              expression={expression}
              lifelike
            />
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-800">Voice and expressions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {([
              ['warm', 'Warm'],
              ['neutral', 'Neutral'],
              ['concerned', 'Concerned'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={expression === value}
                onClick={() => setExpression(value)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${expression === value ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => speech.speak(SAMPLE)}
              className="rounded-full bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Play lip-sync sample
            </button>
            <button
              type="button"
              onClick={speech.interrupt}
              disabled={!speech.isSpeaking}
              className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Stop
            </button>
            <button
              type="button"
              onClick={speech.toggleMute}
              aria-pressed={speech.isMuted}
              className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
            >
              {speech.isMuted ? 'Unmute voice' : 'Mute voice'}
            </button>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Her expression shifts gently even while she listens. Choose an expression above, or play the sample to see word-timed lip sync with the device voice. Hair, eye gaze, blinks, and listening posture keep moving between speech.
          </p>
        </section>
      </div>
    </main>
  )
}
