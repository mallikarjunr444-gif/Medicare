'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import dynamic from 'next/dynamic'
import { Activity, Brain, ExternalLink, FileText, Pill, ShieldAlert } from 'lucide-react'
import { MotionButton } from '@/components/ui/motion-button'
import { TextWordCarousel } from '@/components/ui/text-word-carousel'
import { TiltSpotlightCard } from '@/components/ui/tilt-spotlight-card'
import { Reveal, TextReveal } from '@/components/ui/reveal'
import { DOCTORS } from '@/lib/doctorTypes'
import type { DoctorId } from '@/lib/doctorTypes'
import { lineText, type LandingLang } from '@/lib/landingVoice'

// The animated portrait (blinking, head movement, lip-sync) is canvas code, so it loads on the client only.
const PhotorealisticDigitalHuman = dynamic(
  () => import('@/components/doctor/PhotorealisticDigitalHuman').then((m) => m.PhotorealisticDigitalHuman),
  { ssr: false },
)

/**
 * The living portrait is a continuous canvas animation, so it must not compete with the first load.
 * It starts only after the visitor's first real interaction, only on devices that can afford it, and only while on screen;
 * everyone else (and every page-speed test) gets the instant still photo.
 */
function useLiveHero(target: React.RefObject<HTMLElement | null>, reduce: boolean | null) {
  const [interacted, setInteracted] = useState(false)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    if (reduce) return
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
    const weak = window.innerWidth < 768 || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || !!nav.connection?.saveData
    if (weak) return
    const events = ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    const go = () => { setInteracted(true); events.forEach((e) => window.removeEventListener(e, go)) }
    events.forEach((e) => window.addEventListener(e, go, { passive: true }))
    return () => events.forEach((e) => window.removeEventListener(e, go))
  }, [reduce])
  useEffect(() => {
    const el = target.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.05 })
    io.observe(el)
    return () => io.disconnect()
  }, [target])
  return interacted && onScreen && !reduce
}

/* ───────────────────────── shared pieces ───────────────────────── */

const H2 = 'text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#1d1d1f] sm:text-[48px] lg:text-[56px]'
const LEAD = 'text-[19px] leading-[1.4] text-[#6e6e73] sm:text-[21px]'

function PillButton({ children, onClick, large = false }: { children: React.ReactNode; onClick: () => void; large?: boolean }) {
  return (
    <MotionButton onClick={onClick} large={large}>
      {children}
    </MotionButton>
  )
}

function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className="rounded text-[19px] text-[#0071e3] hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
    >
      {children} <span aria-hidden="true">›</span>
    </a>
  )
}

/* ───────────────────────── hero ───────────────────────── */

// The same greeting, as the doctor would say it in each language.
const GREETINGS: { lang: string; code: LandingLang }[] = [
  { lang: 'ಕನ್ನಡ', code: 'kn' },
  { lang: 'हिन्दी', code: 'hi' },
  { lang: 'English', code: 'en' },
]

export function Hero({ onStart }: { onStart: () => void }) {
  const [index, setIndex] = useState(0)
  const reduce = useReducedMotion()

  // The caption greets in a new language every few seconds.
  useEffect(() => {
    if (reduce) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % GREETINGS.length), 4500)
    return () => window.clearInterval(timer)
  }, [reduce])

  const greeting = GREETINGS[index]
  const text = lineText('greet', greeting.code)

  const figureRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: figureRef, offset: ['start end', 'end start'] })
  const figureScale = useTransform(scrollYProgress, [0, 0.35], reduce ? [1, 1] : [0.94, 1])
  const live = useLiveHero(figureRef, reduce)

  return (
    <section id="overview" className="relative scroll-mt-24 overflow-hidden bg-white pt-14 text-center sm:pt-20">
      <div aria-hidden="true" className="hero-ambient pointer-events-none absolute left-1/2 top-10 -ml-[410px] h-[520px] w-[820px] rounded-full bg-[#0071e3]/10 blur-[120px]" />
      <div className="relative mx-auto max-w-[980px] px-5">
        <motion.h1
          initial={reduce ? false : { opacity: 0, y: 24, filter: 'blur(12px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          className="text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] text-[#1d1d1f] sm:text-[72px] lg:text-[88px]"
        >
          Talk to a doctor.
          <br />
          <span className="sr-only">In your language.</span>
          <span aria-hidden="true">
            In{' '}
            <TextWordCarousel
              words={['your language.', 'ಕನ್ನಡ.', 'हिन्दी.', 'English.']}
              interval={2600}
              className="pb-[0.12em] text-[#0066cc]"
            />
          </span>
        </motion.h1>
        <motion.p
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto mt-5 max-w-[640px] text-[19px] leading-[1.3] text-[#6e6e73] sm:text-[24px]"
        >
          Consult about symptoms, understand a report, or talk through what is on your mind — in Kannada, Hindi or English.
        </motion.p>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4"
        >
          <PillButton onClick={onStart} large>
            Start a conversation
          </PillButton>
          <TextLink href="#how-it-works">See how it works</TextLink>
        </motion.div>
        <p className="mt-4 text-[14px] text-[#515154]">18+ only for consultations · No sign-up needed. Not for emergencies: call 112.<sup className="ml-0.5">1</sup></p>
      </div>

      <div className="mx-auto mt-12 max-w-[1240px] px-3 sm:mt-16 sm:px-5">
        <motion.figure
          ref={figureRef}
          style={{ scale: figureScale }}
          initial={reduce ? false : { opacity: 0, y: 48 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.2, delay: 0.5, ease: [0.16, 1, 0.3, 1] }} className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-[#f5f5f7] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.35)] sm:aspect-[16/9] lg:aspect-[2/1]">
          {/* The still photo shows instantly; the living portrait paints over it once it is ready. */}
          <Image
            src="/doctor/dr_ananya.webp"
            alt={reduce ? 'Dr. Ananya, an AI physician, on a video consultation' : ''}
            fill
            priority
            sizes="(max-width: 1240px) 100vw, 1240px"
            className="object-cover object-[48%_20%]"
          />
          {live && (
            <div aria-hidden="true" className="absolute inset-0">
              <PhotorealisticDigitalHuman
                doctorId="dr_ananya"
                doctorState="listening"
                expression="warm"
                lifelike
                className="!bg-transparent"
              />
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/45 to-transparent" aria-hidden="true" />

          <figcaption className="absolute inset-x-4 bottom-5 z-20 flex flex-col items-center gap-2 sm:bottom-8">
            <p
              key={greeting.lang}
              aria-live="off"
              className="max-w-[640px] animate-fade-in rounded-2xl bg-black/70 px-5 py-3 text-center text-[17px] font-semibold leading-[1.6] text-white backdrop-blur-md sm:text-[22px]"
            >
              {text}
            </p>
          </figcaption>
        </motion.figure>
      </div>
    </section>
  )
}

/* ───────────────────────── doctors ───────────────────────── */

const DOCTOR_ORDER: DoctorId[] = ['dr_ananya', 'dr_arjun']
const DOCTOR_IMAGE: Record<DoctorId, { src: string; position: string }> = {
  dr_ananya: { src: '/doctor/dr_ananya.webp', position: '50% 18%' },
  dr_arjun: { src: '/doctor/dr_arjun.webp', position: '50% 12%' },
}

export function DoctorTiles({ onSelectDoctor }: { onSelectDoctor: (id: DoctorId) => void }) {
  return (
    <section id="doctor-selection" className="scroll-mt-24 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-[1240px] px-3 sm:px-5">
        <div className="mx-auto max-w-[760px] px-2 text-center">
          <TextReveal as="h2" className={H2}>Meet your doctors.</TextReveal>
          <p className={`${LEAD} mt-4`}>Two AI physicians who listen, ask the right follow-up questions, and always say what they are.</p>
        </div>

        <div className="mt-12 grid gap-4 sm:mt-16 sm:gap-5 md:grid-cols-2">
          {DOCTOR_ORDER.map((id) => {
            const doctor = DOCTORS[id]
            const image = DOCTOR_IMAGE[id]
            return (
              <Reveal key={id} className="h-full">
                <article className="flex h-full flex-col overflow-hidden rounded-[28px] bg-[#f5f5f7] text-center transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-28px_rgba(29,29,31,.35)]">
                  <div className="px-6 pb-8 pt-10 sm:px-10 sm:pb-10 sm:pt-12">
                    <h3 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.025em] text-[#1d1d1f] sm:text-[40px]">{doctor.name}</h3>
                    <p className="mt-2 text-[19px] leading-[1.35] text-[#1d1d1f]">{doctor.specialty}</p>
                    <p className="mt-2 text-[13px] font-medium text-[#515154]">18+ · AI doctor — not a real person</p>
                    <p className="mx-auto mt-3 max-w-[420px] text-[17px] leading-[1.45] text-[#6e6e73]">{doctor.bio}</p>
                    <div className="mt-6">
                      <PillButton onClick={() => onSelectDoctor(id)}>Talk to {doctor.name}</PillButton>
                    </div>
                  </div>
                  <div className="relative mt-auto aspect-[4/3] w-full">
                    <Image
                      src={image.src}
                      alt={`${doctor.name}, an AI physician`}
                      fill
                      sizes="(max-width: 768px) 100vw, 620px"
                      loading="lazy"
                      className="object-cover"
                      style={{ objectPosition: image.position }}
                    />
                  </div>
                </article>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── languages (dark band) ───────────────────────── */

const LANGUAGES = [
  { script: 'ಕನ್ನಡ', name: 'Kannada' },
  { script: 'हिन्दी', name: 'Hindi' },
  { script: 'English', name: 'English' },
]

export function LanguagesBand() {
  return (
    <section className="bg-black px-5 py-24 text-center sm:py-32">
      <TextReveal as="h2" className="mx-auto max-w-[760px] text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#f5f5f7] sm:text-[48px] lg:text-[56px]">
        Speaks the way you do.
      </TextReveal>
      <p className="mx-auto mt-4 max-w-[560px] text-[19px] leading-[1.4] text-[#a1a1a6] sm:text-[21px]">
        Ask in one language, switch to another halfway through. The doctor keeps up, and so do the subtitles.
      </p>
      <ul className="mt-14 flex flex-col items-center justify-center gap-10 sm:mt-20 sm:flex-row sm:items-end sm:gap-20">
        {LANGUAGES.map((language) => (
          <li key={language.name}>
            <span className="block text-[64px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#f5f5f7] sm:text-[88px]">{language.script}</span>
            <span className="mt-1 block text-[17px] text-[#a1a1a6]">{language.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ───────────────────────── features ───────────────────────── */

const FEATURES = [
  {
    icon: FileText,
    title: 'Understand your reports.',
    body: 'Paste a lab report and get a plain-language reading of what each value means and what to ask next.',
  },
  {
    icon: ShieldAlert,
    title: 'Knows when to say go now.',
    body: 'Warning signs such as chest pain or trouble breathing are routed straight to urgent care, including 112 in India.',
  },
  {
    icon: Brain,
    title: 'Mental Wellness Hub.',
    body: 'Guided breathing, stress tools, sleep tips, depression and anxiety awareness — in Kannada, Hindi and English.',
  },
  {
    icon: Pill,
    title: 'Medicine, explained.',
    body: 'General information about common medicines, and the questions worth asking your pharmacist.',
  },
  {
    icon: Activity,
    title: 'Keep track over time.',
    body: 'Every conversation ends with a summary you can save and take to your own clinician.',
  },
]

export function FeatureTiles() {
  return (
    <section id="how-it-works-features" className="bg-[#f5f5f7] py-20 sm:py-28">
      <div className="mx-auto max-w-[1240px] px-3 sm:px-5">
        <div className="mx-auto max-w-[760px] px-2 text-center">
          <TextReveal as="h2" className={H2}>Everything before you see a clinician.</TextReveal>
        </div>
        <div className="mt-12 grid gap-4 sm:mt-16 sm:gap-5 md:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <Reveal key={title} className="h-full">
              <TiltSpotlightCard className="min-h-[300px] rounded-[28px] bg-white p-8 sm:min-h-[340px] sm:p-12">
                <Icon size={40} strokeWidth={1.5} className="text-[#0071e3]" aria-hidden="true" />
                <article>
                  <h3 className="text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1d1d1f] sm:text-[32px]">{title}</h3>
                  <p className="mt-3 max-w-[420px] text-[17px] leading-[1.5] text-[#6e6e73]">{body}</p>
                </article>
              </TiltSpotlightCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── how it works ───────────────────────── */

const STEPS = [
  { title: 'Choose a language.', body: 'Pick Kannada, Hindi or English, and the doctor you would like to talk to.' },
  { title: 'Say what is wrong.', body: 'Speak or type. The doctor replies out loud, with subtitles, and asks what it needs to know.' },
  { title: 'Leave with a next step.', body: 'Get a short summary and clear guidance on whether to rest, see a clinician, or go to hospital.' },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-[1080px] px-5">
        <TextReveal as="h2" className={`${H2} mx-auto max-w-[760px] text-center`}>Three steps. About five minutes.</TextReveal>
        <ol className="mt-12 grid gap-10 sm:mt-16 md:grid-cols-3 md:gap-8">
          {STEPS.map((step, i) => (
            <Reveal as="li" key={step.title} className="group border-t border-[#d2d2d7] pt-6 transition-colors duration-300 hover:border-[#0071e3]">
              <span className="block text-[56px] font-semibold leading-none tracking-[-0.03em] text-[#d2d2d7]" aria-hidden="true">
                {i + 1}
              </span>
              <h3 className="mt-5 text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#1d1d1f] transition-colors duration-300 group-hover:text-[#0058b0]">{step.title}</h3>
              <p className="mt-2 text-[17px] leading-[1.5] text-[#6e6e73]">{step.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ───────────────────────── safety ───────────────────────── */

const SAFETY = [
  { lead: 'Adults only (18+).', body: 'Consultations are only for people aged 18 or older, who tick a confirmation box before they start. You can browse this page freely.' },
  { lead: 'They are AI.', body: 'The doctors say so, and never claim to be human clinicians.' },
  { lead: 'Not for emergencies.', body: 'If you think it is serious, call 112 first. Warning signs in a conversation point you to urgent care.' },
  { lead: 'No diagnosis.', body: 'You get information and preliminary guidance. A qualified clinician makes the diagnosis and prescribes.' },
  { lead: 'Kept to you.', body: 'Guest consultations are separate from other users, and your summary is saved only to your own session.' },
]

export function Safety() {
  return (
    <section id="trust" className="scroll-mt-24 bg-[#f5f5f7] py-20 sm:py-28">
      <div className="mx-auto grid max-w-[1080px] gap-12 px-5 md:grid-cols-[0.9fr_1.1fr] md:gap-16">
        <div>
          <TextReveal as="h2" className={H2}>Honest about what this is.</TextReveal>
        </div>
        <dl className="space-y-7">
          {SAFETY.map((item) => (
            <Reveal key={item.lead}>
              <dt className="text-[21px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#1d1d1f]">{item.lead}</dt>
              <dd className="mt-1 text-[17px] leading-[1.5] text-[#6e6e73]">{item.body}</dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  )
}

/* ───────────────────────── faq ───────────────────────── */

const FAQ = [
  ['Who can use MediCare?', 'Consultations are for adults aged 18 and over only. Before a consultation you tick a box confirming you are 18 or older and understand the doctors are AI assistants, not real doctors. If you are under 18, the consultation will not start — you can still browse this page.'],
  ['Is this a consultation with a human doctor?', 'No. MediCare uses clearly identified AI care assistants for preliminary health information and guidance. They do not replace a qualified clinician.'],
  ['What can I talk about?', 'Symptoms, reports, questions about your wellbeing, or anything you want to understand before deciding on a next step.'],
  ['What is the Mental Wellness Hub?', 'A self-service section with guided breathing, stress management, sleep tips, mindfulness exercises, and depression and anxiety awareness — available in Kannada, Hindi and English. Find it in the app navigation under "Mental Hub".'],
  ['What does Dr. Ananya do?', 'Dr. Ananya is a warm AI mental wellness companion. She listens, tracks how your feelings shift during the conversation, asks one thoughtful question at a time, and suggests small next steps. She is not a licensed psychologist and cannot diagnose.'],
  ['Is my conversation private?', 'Guest consultations are kept separate from other users, and your summary is saved only to your own session.'],
  ['What should I do in an emergency?', 'Do not use MediCare. Contact local emergency services immediately. In India, call 112. For mental health crisis call Tele-MANAS free on 14416.'],
  ['Which languages are supported?', 'Kannada, Hindi and English, for both doctors and the Mental Wellness Hub. You can switch language during the conversation.'],
  ['Do I need an account?', 'No. You can start as a guest. Guest sessions are temporary and cleared automatically.'],
  ['Can it read my lab report?', 'Yes. Share the values and it explains them in plain language and suggests questions for your clinician. It does not diagnose.'],
]

export function Faq() {
  const [open, setOpen] = useState<Set<number>>(new Set())
  const allOpen = open.size === FAQ.length
  const toggle = (i: number) => setOpen((prev) => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next })

  return (
    <section id="faq" className="scroll-mt-24 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-[820px] px-5">
        <TextReveal as="h2" className={`${H2} text-center`}>Questions, answered.</TextReveal>
        <div className="mt-8 flex justify-end">
          <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(FAQ.map((_, i) => i)))} className="inline-flex min-h-11 items-center rounded px-2 text-[14px] text-[#0071e3] hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30">
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
        <div className="mt-3 border-b border-[#d2d2d7]">
          {FAQ.map(([question, answer], i) => (
            <div key={question} className="border-t border-[#d2d2d7]">
              <h3>
                <button type="button" aria-expanded={open.has(i)} aria-controls={`faq-${i}`} onClick={() => toggle(i)} className="flex min-h-[72px] w-full items-center justify-between gap-6 py-4 text-left text-[19px] font-semibold leading-[1.3] text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#0071e3]/30 sm:text-[21px]">
                  {question}
                  <span className={`text-[28px] font-light leading-none text-[#6e6e73] transition-transform ${open.has(i) ? 'rotate-45' : ''}`} aria-hidden="true">+</span>
                </button>
              </h3>
              <div id={`faq-${i}`} role="region" hidden={!open.has(i)}>
                <p className="max-w-[640px] pb-6 pr-10 text-[17px] leading-[1.55] text-[#6e6e73]">{answer}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── closing call to action ───────────────────────── */

export function ClosingCta({ onStart }: { onStart: () => void }) {
  return (
    <section className="relative overflow-hidden bg-black px-5 py-28 text-center text-white sm:py-40">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-0 h-[420px] w-[900px] -translate-x-1/2 rounded-[100%] bg-[#0071e3]/25 blur-[110px]" />
        <div className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]" />
        <div className="absolute left-1/2 top-1/2 h-[860px] w-[860px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.04]" />
      </div>
      <Reveal className="relative">
        <TextReveal as="h2" className="mx-auto max-w-[820px] bg-gradient-to-b from-white to-[#8e8e93] bg-clip-text text-[44px] font-semibold leading-[1.03] tracking-[-0.04em] text-transparent sm:text-[84px]">
          Start with what is on your mind.
        </TextReveal>
        <p className="mx-auto mt-6 max-w-[520px] text-[19px] leading-[1.4] text-[#a1a1a6] sm:text-[21px]">Free, private, and in the language you think in.</p>
        <div className="mt-10">
          <PillButton onClick={onStart} large>
            Start a conversation
          </PillButton>
        </div>
      </Reveal>
    </section>
  )
}

/* ───────────────────────── footer ───────────────────────── */

const FOOTER_COLUMNS = [
  { title: 'Consult', links: [{ label: 'Dr. Ananya', href: '#doctor-selection' }, { label: 'Dr. Smit', href: '#doctor-selection' }, { label: 'Mental Wellness Hub', href: '#how-it-works-features' }, { label: 'How it works', href: '#how-it-works' }] },
  { title: 'Safety', links: [{ label: 'Honest about what this is', href: '#trust' }, { label: 'Emergency: call 112', href: 'tel:112' }, { label: 'Mental health: 14416', href: 'tel:14416' }, { label: 'FAQ', href: '#faq' }] },
  { title: 'Languages', links: [{ label: 'ಕನ್ನಡ', href: '/kn/' }, { label: 'हिन्दी', href: '/hi/' }, { label: 'English', href: '#doctor-selection' }] },
  { title: 'Legal', links: [{ label: 'Terms of Use', href: '/terms' }, { label: 'Privacy Policy', href: '/privacy' }] },
]

export function SiteFooter() {
  return (
    <footer className="bg-[#f5f5f7] text-[#6e6e73]">
      <div className="mx-auto max-w-[1080px] px-5 pb-10">
        <ol className="list-decimal space-y-2 border-t border-[#d2d2d7] pt-6 pl-4 text-[12px] leading-[1.6]">
          <li>MediCare is an AI health assistant from Medicus Labs. It gives general health information and preliminary guidance. It is not a licensed physician, does not diagnose or prescribe, and is not for emergencies. In an emergency, call 112.</li>
          <li>The doctors are AI characters, not real people. Replies can be incomplete or wrong; confirm anything important with a qualified clinician.</li>
          <li>Kannada, Hindi and English are supported. Voice and subtitle quality depends on your device, browser and connection.</li>
          <li>Guest sessions are temporary and are deleted automatically. See the <a href="/privacy" className="underline">Privacy Policy</a>.</li>
          <li>Consultations are for adults aged 18 years or older only. Before a consultation starts, you tick a box confirming you are 18 or older.</li>
        </ol>
        <div className="mt-8 grid grid-cols-2 gap-8 border-t border-[#d2d2d7] pt-8 sm:grid-cols-4">
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-[12px] font-semibold text-[#1d1d1f]">{column.title}</h3>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} className="inline-flex min-h-11 items-center rounded text-[12px] hover:text-[#1d1d1f] hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-col items-center justify-between gap-5 border-y border-[#d2d2d7] py-6 sm:flex-row">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <span className="text-[12px] font-medium text-[#1d1d1f]">Available on Product Hunt</span>
            <a
              href="https://www.producthunt.com/products/medicus-labs?launch=medicare-2"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img
                src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1372222&theme=dark&t=1797743053084"
                alt="MediCare - AI Health Guidance in Kannada, Hindi & English | Product Hunt"
                width="250"
                height="54"
              />
            </a>
          </div>
          <a
            href="https://www.indiehackers.com/product/medicare"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded text-[14px] font-medium text-[#1d1d1f] hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
          >
            Also on Indie Hackers <ExternalLink aria-hidden="true" className="ml-1 h-3.5 w-3.5" />
          </a>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#d2d2d7] pt-5 text-[12px]">
          <p>Copyright © {new Date().getFullYear()} Medicus Labs. All rights reserved.</p>
          <p className="flex gap-4"><a href="/privacy" className="hover:text-[#1d1d1f] hover:underline">Privacy Policy</a><a href="/terms" className="hover:text-[#1d1d1f] hover:underline">Terms of Use</a></p>
        </div>
      </div>
    </footer>
  )
}
