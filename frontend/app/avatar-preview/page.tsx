'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import type { DoctorState } from '@/lib/doctorTypes'

const DoctorCanvas3D = dynamic(
  () => import('@/components/doctor/DoctorCanvas3D').then((module) => module.DoctorCanvas3D),
  { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-slate-500">Loading Dr. Ananya…</div> },
)

const POSES: { state: DoctorState; label: string }[] = [
  { state: 'idle', label: 'Warm idle' },
  { state: 'listening', label: 'Listening' },
  { state: 'thinking', label: 'Thinking' },
  { state: 'speaking', label: 'Speaking' },
  { state: 'interrupted', label: 'Attentive' },
]

export default function DrAnanyaAvatarPreviewPage() {
  const [doctorState, setDoctorState] = useState<DoctorState>('listening')
  const [audioLevel, setAudioLevel] = useState(0.48)

  return (
    <main className="min-h-screen bg-[#f4f7f8] px-4 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">MediCare · avatar preview</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Dr. Ananya</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Blender photo-relief character with a warm resting smile, natural blinks, gentle gaze shifts, hair sway, and speaking shape keys.
            </p>
          </div>
          <a href="/" className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Back to MediCare
          </a>
        </header>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-[0_24px_70px_-35px_rgba(15,47,54,.38)]">
          <div className="h-[min(68vh,680px)] min-h-[420px]">
            <DoctorCanvas3D doctorId="dr_ananya" doctorState={doctorState} audioLevel={audioLevel} />
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-800">Expression and motion</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {POSES.map(({ state, label }) => (
              <button
                key={state}
                type="button"
                aria-pressed={doctorState === state}
                onClick={() => setDoctorState(state)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${doctorState === state ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {doctorState === 'speaking' && (
            <label className="mt-5 flex max-w-xl items-center gap-4 text-sm text-slate-700">
              <span className="shrink-0 font-medium">Speech energy</span>
              <input
                aria-label="Speech energy"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={audioLevel}
                onChange={(event) => setAudioLevel(Number(event.target.value))}
                className="w-full accent-teal-700"
              />
            </label>
          )}
          <p className="mt-4 text-xs leading-5 text-slate-500">
            The GLB keeps the existing portrait as its identity texture and adds shallow depth plus expression morphs. It is a front-facing photo-relief asset, not a full 360° face scan.
          </p>
        </section>
      </div>
    </main>
  )
}
