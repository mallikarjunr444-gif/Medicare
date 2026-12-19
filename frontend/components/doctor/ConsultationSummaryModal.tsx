'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Languages,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  User,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { ConsultationSummaryData } from '@/lib/doctorTypes'
import { psychReportText, type PsychReport } from '@/lib/psychReport'

interface ConsultationSummaryModalProps {
  summary: ConsultationSummaryData | null
  isOpen: boolean
  onClose: () => void
}

/* ── plain-text / print builders ───────────────────────────── */

/** The AI assistant is shown by name only. It holds no medical degree, so "M.D." is never printed. */
function assistantName(s: ConsultationSummaryData): string {
  return s.doctorName.replace(/,\s*M\.?D\.?\s*$/i, '').trim()
}

function buildSummaryText(s: ConsultationSummaryData): string {
  if (s.psychReport) {
    return `MEDICUS CARE — ${assistantName(s).toUpperCase()}
Record ID: #${s.id.slice(0, 8).toUpperCase()} | Date: ${s.consultationDate} | Language: ${s.languageLabel} | Duration: ${s.durationFormatted}

${psychReportText(s.psychReport)}
`
  }
  return `MEDICUS CARE — CLINICAL CONSULTATION SUMMARY
=====================================================
Record ID: #${s.id.slice(0, 8).toUpperCase()}
Date: ${s.consultationDate}
AI assistant: ${assistantName(s)} (AI-generated, not a licensed clinician)
Language: ${s.languageLabel}
Duration: ${s.durationFormatted}
Clinical Assessment: Level ${s.triageLevel} — ${s.triageTitle}

PATIENT-REPORTED SYMPTOMS:
${s.patientReportedSymptoms.map((x) => `• ${x}`).join('\n')}
Reported Duration: ${s.symptomDuration}
Relevant Medical History: ${s.relevantHistory}

CLINICAL TOPICS DISCUSSED:
${s.informationDiscussed.map((x) => `• ${x}`).join('\n')}

WARNING SIGNS IDENTIFIED:
${s.warningSignsIdentified.length ? s.warningSignsIdentified.map((x) => `! ${x}`).join('\n') : '• None reported'}

RECOMMENDED NEXT STEPS:
${s.recommendedNextSteps.map((x) => `[ ] ${x}`).join('\n')}

HUMAN DOCTOR REFERRAL:
${s.referralRecommendation}

CLINICIAN REVIEW:
Reviewed by: ______________________   Qualification / Reg. no.: ______________   Date: __________

DISCLAIMER:
${s.disclaimer}
`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildPsychPrintBody(r: PsychReport): string {
  const e = escapeHtml
  const list = (items: string[]) => `<ul>${items.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`
  return `
  <h2>Presenting concern</h2><p>${e(r.presentingConcern)}</p>
  <h2>Client’s own words</h2>${list(r.clientWords.map((w) => `“${w}”`))}
  <h2>Onset and duration</h2><p>${e(r.onsetAndDuration)}</p>
  <h2>Areas reviewed</h2>
  <table><tr><th>Area</th><th>Status</th><th>Client’s words</th></tr>${r.domains
    .map((d) => `<tr><td>${e(d.label)}</td><td>${d.reported ? 'Reported' : 'Not discussed'}</td><td>${e(d.evidence.map((x) => `“${x}”`).join(' · '))}</td></tr>`)
    .join('')}</table>
  <h2>Strengths and coping</h2>${list(r.strengths.length ? r.strengths : ['None mentioned'])}
  <h2>Risk screening</h2><p class="${r.risk.level === 'concern_stated' ? 'alert' : ''}">${e(r.risk.note)}</p>
  <h2>Impression (not a diagnosis)</h2><p>${e(r.impression)}</p>
  <h2>Recommendations</h2><ol>${r.plan.map((x) => `<li>${e(x)}</li>`).join('')}</ol>
  <h2>Not yet explored</h2>${list(r.notExplored)}
  <h2>Limitations</h2><p>${e(r.limitations)}</p>
  <div class="sign">Reviewed by: ______________________ &nbsp; Qualification / Reg. no.: ______________ &nbsp; Date: __________</div>`
}

function buildPrintHtml(s: ConsultationSummaryData): string {
  const e = escapeHtml
  const symptoms = s.patientReportedSymptoms
    .map((x) => `<span class="chip">${e(x)}</span>`)
    .join('')
  const warnings = s.warningSignsIdentified.length
    ? `<h2>Warning signs identified</h2><ul>${s.warningSignsIdentified
        .map((x) => `<li>${e(x)}</li>`)
        .join('')}</ul>`
    : ''

  return `<!doctype html>
<html><head><meta charset="utf-8" /><title>Consultation Summary — ${e(s.id.slice(0, 8).toUpperCase())}</title>
<style>
  @page { margin: 18mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #183331; margin: 0; font-size: 13px; line-height: 1.5; }
  .head { border-bottom: 2.5px solid #0071e3; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { font-size: 20px; margin: 0 0 4px; letter-spacing: -0.01em; }
  .meta { color: #5c716b; font-size: 11.5px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 28px; margin: 16px 0 6px; }
  .grid b { display: block; color: #0071e3; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; margin-bottom: 1px; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .09em; color: #0071e3; margin: 20px 0 7px; border-bottom: 1px solid #e1e9e4; padding-bottom: 4px; }
  .chip { display: inline-block; border: 1px solid #cfe3da; background: #f1f8f4; border-radius: 999px; padding: 2px 9px; margin: 2px 5px 2px 0; font-size: 11.5px; }
  ul { margin: 4px 0; padding-left: 18px; }
  li { margin: 3px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; } th, td { border: 1px solid #e1e9e4; padding: 5px 8px; text-align: left; vertical-align: top; } th { background: #f1f8f4; }
  .alert { border: 1.5px solid #b42318; background: #fef3f2; padding: 8px 10px; border-radius: 6px; }
  .sign { margin-top: 26px; font-size: 11.5px; color: #405650; }
  .disclaimer { margin-top: 22px; padding-top: 10px; border-top: 1px solid #e1e9e4; font-size: 10.5px; color: #687b74; }
</style></head>
<body>
  <div class="head">
    <h1>${s.psychReport ? 'Psychological Consultation Report' : 'Clinical Consultation Summary'}</h1>
    <div class="meta">MediCare · Record #${e(s.id.slice(0, 8).toUpperCase())} · ${e(s.consultationDate)}</div>
  </div>
  <div class="grid">
    <div><b>AI assistant</b>${e(assistantName(s))}</div>
    <div><b>Language</b>${e(s.languageLabel)}</div>
    <div><b>Duration</b>${e(s.durationFormatted)}</div>
    <div><b>Clinical assessment</b>Level ${s.triageLevel} — ${e(s.triageTitle)}</div>
  </div>
  ${s.psychReport ? buildPsychPrintBody(s.psychReport) : `  <h2>Patient-reported symptoms</h2>
  <div>${symptoms || '<span class="chip">None reported</span>'}</div>
  <p><b>Duration:</b> ${e(s.symptomDuration)} &nbsp;·&nbsp; <b>Relevant history:</b> ${e(s.relevantHistory)}</p>
  ${warnings}
  <h2>Recommended next steps</h2>
  <ul>${s.recommendedNextSteps.map((x) => `<li>${e(x)}</li>`).join('')}</ul>
  <h2>Human doctor referral</h2>
  <p>${e(s.referralRecommendation)}</p>
  <div class="sign">Clinician review: ______________________ &nbsp; Qualification / Reg. no.: ______________ &nbsp; Date: __________</div>
  `}
  <div class="disclaimer"><b>Medical AI disclaimer:</b> ${e(s.disclaimer)}</div>
</body></html>`
}

function triageTheme(level: number) {
  if (level >= 4) {
    return {
      card: 'border-red-200 bg-red-50/70',
      accent: 'text-red-700',
      soft: 'text-red-600',
      track: 'bg-red-100',
      fill: 'bg-red-500',
    }
  }
  if (level === 3) {
    return {
      card: 'border-amber-200 bg-amber-50/70',
      accent: 'text-amber-700',
      soft: 'text-amber-600',
      track: 'bg-amber-100',
      fill: 'bg-amber-500',
    }
  }
  return {
    card: 'border-clinic-hairline bg-clinic-mist/60/70',
    accent: 'text-clinic-teal',
    soft: 'text-clinic-teal',
    track: 'bg-emerald-100',
    fill: 'bg-emerald-500',
  }
}

/* ── component ────────────────────────────────────────────── */

export function ConsultationSummaryModal({
  summary,
  isOpen,
  onClose,
}: ConsultationSummaryModalProps) {
  const [copied, setCopied] = useState(false)
  const onCloseRef = useRef(onClose)
  const recordId = summary ? summary.id.slice(0, 8).toUpperCase() : ''

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Escape to close + lock background scroll while the record is open.
  useEffect(() => {
    if (!isOpen) return

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }

    document.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  if (!isOpen || !summary) return null

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=880,height=1000')
    if (!printWindow) {
      window.print()
      return
    }
    printWindow.document.open()
    printWindow.document.write(buildPrintHtml(summary))
    printWindow.document.close()
    printWindow.focus()
    window.setTimeout(() => printWindow.print(), 200)
  }

  const handleDownload = () => {
    const blob = new Blob([buildSummaryText(summary)], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `MedicusCare_Summary_${summary.id.slice(0, 8)}.txt`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText(summary))
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const theme = triageTheme(summary.triageLevel)

  const metaItems: { icon: LucideIcon; label: string; value: string; accent?: boolean }[] = [
    { icon: Calendar, label: 'Date', value: summary.consultationDate },
    { icon: Stethoscope, label: 'AI assistant', value: assistantName(summary), accent: true },
    { icon: Languages, label: 'Language', value: summary.languageLabel },
    { icon: Clock, label: 'Duration', value: summary.durationFormatted },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/50 p-3 backdrop-blur-sm animate-fade-in sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consultation-summary-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-[0_30px_80px_-24px_rgba(6,25,20,.55)] ring-1 ring-black/5 animate-fade-up"
      >
        {/* Letterhead header */}
        <header className="relative shrink-0 border-b border-clinic-hairline bg-white px-5 py-4 text-clinic-ink sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-clinic-mist/60 ring-1 ring-clinic-hairline">
                <FileText size={20} className="text-clinic-teal" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="consultation-summary-title"
                  className="truncate text-base font-semibold tracking-tight sm:text-lg"
                >
                  {summary.psychReport ? 'Psychological Consultation Report' : 'Clinical Consultation Summary'}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-clinic-muted">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={12} aria-hidden="true" /> AI-assisted record
                  </span>
                  <span className="inline-flex items-center rounded-full bg-clinic-porcelain px-2 py-0.5 font-mono text-[10px] tracking-wide text-clinic-ink">
                    #{recordId}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <HeaderAction onClick={handlePrint} label="Print summary">
                <Printer size={17} />
              </HeaderAction>
              <HeaderAction onClick={handleDownload} label="Download text file">
                <Download size={17} />
              </HeaderAction>
              <HeaderAction onClick={handleCopy} label={copied ? 'Copied to clipboard' : 'Copy summary'}>
                {copied ? <CheckCircle2 size={17} /> : <Copy size={17} />}
              </HeaderAction>
              <HeaderAction onClick={onClose} label="Close summary">
                <X size={18} />
              </HeaderAction>
            </div>
          </div>
        </header>

        {/* Scrollable body */}
        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {/* Metadata strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {metaItems.map(({ icon: Icon, label, value, accent }) => (
              <div key={label} className="rounded-xl border border-clinic-hairline bg-clinic-porcelain px-3 py-2.5">
                <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-clinic-muted">
                  <Icon size={11} aria-hidden="true" /> {label}
                </span>
                <span
                  className={`mt-1 block truncate text-sm font-semibold ${
                    accent ? 'text-clinic-teal' : 'text-clinic-ink'
                  }`}
                >
                  {value}
                </span>
              </div>
            ))}
          </div>

          {/* Triage assessment */}
          <div className={`rounded-xl border ${theme.card} px-4 py-3.5`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/70 ${theme.accent}`}
                >
                  <ShieldAlert size={18} aria-hidden="true" />
                </span>
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-[0.12em] ${theme.soft}`}>
                    Clinical assessment · Level {summary.triageLevel}
                  </span>
                  <p className={`mt-0.5 text-sm font-semibold ${theme.accent}`}>{summary.triageTitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 pt-1" aria-hidden="true">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`h-1.5 w-5 rounded-full ${
                      step <= summary.triageLevel ? theme.fill : theme.track
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {summary.psychReport ? (
            <PsychBody report={summary.psychReport} />
          ) : (
            <>
          {/* Patient-reported information */}
          <Section icon={User} title="Patient-reported information">
            <div className="rounded-xl border border-clinic-hairline bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-clinic-muted">Reported symptoms</span>
                <span className="rounded-full bg-clinic-mist/60 px-2 py-0.5 text-[10px] font-semibold text-clinic-teal">
                  {summary.patientReportedSymptoms.length} recorded
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {summary.patientReportedSymptoms.map((symptom, index) => (
                  <span
                    key={index}
                    className="rounded-full border border-clinic-hairline bg-clinic-porcelain px-2.5 py-1 text-xs font-medium text-clinic-ink"
                  >
                    {symptom}
                  </span>
                ))}
              </div>
              <div className="mt-3 grid gap-2 border-t border-clinic-porcelain pt-3 sm:grid-cols-2">
                <Fact label="Duration" value={summary.symptomDuration} />
                <Fact label="Relevant history" value={summary.relevantHistory} />
              </div>
            </div>
          </Section>

          {/* Warning signs */}
          {summary.warningSignsIdentified.length > 0 && (
            <Section icon={AlertTriangle} title="Warning signs identified" tone="amber">
              <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
                {summary.warningSignsIdentified.map((sign, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                    <span>{sign}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Recommended next steps */}
          <Section icon={CheckCircle2} title="Recommended next steps">
            <ol className="space-y-2.5 rounded-xl border border-clinic-hairline bg-clinic-porcelain p-3.5">
              {summary.recommendedNextSteps.map((step, index) => (
                <li key={index} className="flex items-start gap-2.5 text-xs text-clinic-ink">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-clinic-teal text-[10px] font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 leading-5">{step}</span>
                </li>
              ))}
            </ol>
          </Section>

          {/* Human doctor referral */}
          <div className="flex items-start gap-2.5 rounded-xl border border-clinic-hairline bg-clinic-mist/60 p-3.5">
            <ArrowRight size={16} className="mt-0.5 shrink-0 text-clinic-teal" aria-hidden="true" />
            <div className="text-xs text-clinic-ink">
              <span className="block text-[10px] font-bold uppercase tracking-[0.1em] text-clinic-teal">
                Human doctor referral
              </span>
              <p className="mt-0.5 leading-5">{summary.referralRecommendation}</p>
            </div>
          </div>
            </>
          )}

          {/* Clinician review sign-off */}
          <div className="rounded-xl border border-dashed border-clinic-hairline bg-white p-3.5 text-[11px] text-clinic-muted">
            <span className="font-semibold text-clinic-ink">Clinician review: </span>
            Reviewed by __________________ &nbsp; Qualification / Reg. no. __________________ &nbsp; Date ________
          </div>

          {/* Regulatory disclaimer */}
          <div className="flex items-start gap-2.5 rounded-xl border border-clinic-hairline bg-clinic-porcelain p-3.5 text-[11px] leading-5 text-clinic-muted">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-clinic-muted" aria-hidden="true" />
            <p>
              <span className="font-semibold text-clinic-ink">Medical AI disclaimer: </span>
              {summary.disclaimer}
            </p>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-clinic-hairline bg-clinic-porcelain px-4 py-3.5 sm:px-6">
          <span className="hidden text-[11px] text-clinic-muted sm:block">
            AI-generated report · not a diagnosis · not reviewed by a clinician
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-clinic-hairline bg-white px-3.5 text-xs font-semibold text-clinic-ink transition-colors hover:bg-clinic-porcelain"
            >
              {copied ? <CheckCircle2 size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-clinic-teal px-5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0058b0]"
            >
              Done &amp; save summary
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

/* ── presentational helpers ───────────────────────────────── */

function HeaderAction({
  onClick,
  label,
  children,
}: {
  onClick: () => void
  label: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-clinic-muted transition-colors hover:bg-clinic-porcelain hover:text-clinic-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinic-teal/40"
    >
      {children}
    </button>
  )
}

function Section({
  icon: Icon,
  title,
  tone = 'teal',
  children,
}: {
  icon: LucideIcon
  title: string
  tone?: 'teal' | 'amber'
  children: ReactNode
}) {
  return (
    <div className="space-y-2">
      <h3
        className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] ${
          tone === 'amber' ? 'text-amber-700' : 'text-clinic-teal'
        }`}
      >
        <Icon size={13} aria-hidden="true" /> {title}
      </h3>
      {children}
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5 text-xs">
      <span className="shrink-0 text-clinic-muted">{label}:</span>
      <span className="font-medium text-clinic-ink">{value || 'Not recorded'}</span>
    </div>
  )
}

function PsychBody({ report: r }: { report: PsychReport }) {
  const alert = r.risk.level === 'concern_stated'
  const card = 'rounded-xl border border-clinic-hairline bg-white p-3.5 text-xs leading-5 text-clinic-ink'
  return (
    <>
      <Section icon={User} title="Presenting concern">
        <p className={card}>{r.presentingConcern}</p>
        {r.clientWords.length > 1 && (
          <ul className={`${card} space-y-1.5`}>
            {r.clientWords.map((w, i) => (
              <li key={i} className="border-l-2 border-clinic-teal/40 pl-2.5 italic text-clinic-muted">“{w}”</li>
            ))}
          </ul>
        )}
        <Fact label="Onset and duration" value={r.onsetAndDuration} />
      </Section>

      <Section icon={FileText} title="Areas reviewed">
        <div className="overflow-hidden rounded-xl border border-clinic-hairline">
          {r.domains.map((d) => (
            <div key={d.key} className="flex items-start gap-3 border-b border-clinic-porcelain px-3.5 py-2.5 text-xs last:border-b-0">
              <span className="w-40 shrink-0 font-semibold text-clinic-ink">{d.label}</span>
              <span className={`w-24 shrink-0 font-semibold ${d.reported ? 'text-clinic-teal' : 'text-clinic-muted'}`}>
                {d.reported ? 'Reported' : 'Not discussed'}
              </span>
              <span className="italic text-clinic-muted">{d.evidence.map((x) => `“${x}”`).join(' · ')}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section icon={CheckCircle2} title="Strengths and coping">
        <p className={card}>{r.strengths.length ? r.strengths.join(' · ') : 'None mentioned in this session.'}</p>
      </Section>

      <Section icon={ShieldAlert} title="Risk screening" tone={alert ? 'amber' : 'teal'}>
        <p className={`rounded-xl border p-3.5 text-xs leading-5 ${alert ? 'border-red-300 bg-red-50 font-semibold text-red-800' : 'border-clinic-hairline bg-white text-clinic-ink'}`}>{r.risk.note}</p>
      </Section>

      <Section icon={Stethoscope} title="Impression (not a diagnosis)">
        <p className={card}>{r.impression}</p>
      </Section>

      <Section icon={ArrowRight} title="Recommendations">
        <ol className="space-y-2.5 rounded-xl border border-clinic-hairline bg-clinic-porcelain p-3.5">
          {r.plan.map((step, i) => (
            <li key={i} className="flex items-start gap-2.5 text-xs text-clinic-ink">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-clinic-teal text-[10px] font-bold text-white">{i + 1}</span>
              <span className="pt-0.5 leading-5">{step}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section icon={AlertTriangle} title="Not yet explored">
        <ul className={`${card} grid gap-x-4 gap-y-1 sm:grid-cols-2`}>
          {r.notExplored.map((n, i) => <li key={i} className="text-clinic-muted">• {n}</li>)}
        </ul>
      </Section>

      <p className="rounded-xl border border-clinic-hairline bg-clinic-porcelain p-3.5 text-[11px] leading-5 text-clinic-muted">
        <span className="font-semibold text-clinic-ink">Limitations: </span>{r.limitations}
      </p>
    </>
  )
}
