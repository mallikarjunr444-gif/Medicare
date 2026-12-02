/**
 * The branded Psychological Consultation Report document. One template for print, download and email
 * (the API Worker imports this file), so it uses inline styles and tables, which mail clients support.
 * Keep it dependency free. Every value is escaped here.
 */
import type { PsychReport } from './psychReport'

export interface ReportDocumentInput {
  reference: string
  date: string
  clientName: string
  consultant: string
  language: string
  duration: string
  report: PsychReport
  disclaimer: string
}

export const REPORT_LOGO_URL = 'https://medicare-care.web.app/medicare-logo.png'

const NAVY = '#0f2742'
const BLUE = '#0071e3'
const MUTED = '#5b6675'
const LINE = '#dfe3e8'

const e = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function reportDocumentHtml(d: ReportDocumentInput): string {
  const r = d.report
  const p = (text: string) => `<p style="margin:0 0 6px">${e(text)}</p>`
  const list = (items: string[], tag: 'ul' | 'ol' = 'ul') =>
    `<${tag} style="margin:0;padding-left:20px">${items.map((x) => `<li style="margin:0 0 4px">${e(x)}</li>`).join('')}</${tag}>`
  let n = 0
  const section = (title: string, body: string) =>
    `<h2 style="margin:24px 0 8px;padding-bottom:5px;border-bottom:1px solid ${LINE};font-size:13px;color:${NAVY};text-transform:uppercase;letter-spacing:.06em">${++n}. ${title}</h2>${body}`
  const cell = `border:1px solid ${LINE};padding:7px 9px;text-align:left;vertical-align:top`
  const detail = (label: string, value: string) =>
    `<td style="${cell};width:18%;background:#f5f7fa;color:${MUTED}">${label}</td><td style="${cell};width:32%;font-weight:600">${e(value)}</td>`
  const reported = r.domains.filter((x) => x.reported)
  const others = r.domains.filter((x) => !x.reported)
  const alert = r.risk.level === 'concern_stated'

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Psychological Consultation Report ${e(d.reference)}</title>
<style>@page{size:A4;margin:16mm}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}h2{break-after:avoid}tr{break-inside:avoid}}</style></head>
<body style="margin:0;background:#ffffff;color:#1d1d1f;font:13px/1.55 'Helvetica Neue',Helvetica,Arial,sans-serif">
<div style="max-width:720px;margin:0 auto;padding:24px 16px">
<table role="presentation" style="width:100%;border-collapse:collapse;border-bottom:3px solid ${BLUE}"><tr>
<td style="padding:0 0 12px"><img src="${REPORT_LOGO_URL}" alt="MediCare" height="44" style="vertical-align:middle"></td>
<td style="padding:0 0 12px;text-align:right;font-size:11px;color:${MUTED}">Report no. <b style="color:${NAVY}">${e(d.reference)}</b><br>CONFIDENTIAL</td>
</tr></table>
<h1 style="margin:18px 0 2px;font-size:20px;color:${NAVY}">Psychological Consultation Report</h1>
<p style="margin:0 0 14px;color:${MUTED}">AI-assisted wellness consultation. Not a diagnosis.</p>
<table style="width:100%;border-collapse:collapse;font-size:12px">
<tr>${detail('Client', d.clientName)}${detail('Date', d.date)}</tr>
<tr>${detail('Consultant', d.consultant)}${detail('Duration', d.duration)}</tr>
<tr>${detail('Language', d.language)}${detail('Review status', 'Not clinician reviewed')}</tr>
</table>
${alert ? `<p style="margin:16px 0 0;border:2px solid #b42318;background:#fef3f2;padding:10px 12px"><b>Important:</b> ${e(r.risk.note)}</p>` : ''}
${section('Presenting concern', p(r.presentingConcern) + p(`Onset and duration: ${r.onsetAndDuration}`))}
${r.clientWords.length ? section('In the client’s words', list(r.clientWords.map((w) => `“${w}”`))) : ''}
${section('Areas reviewed',
    (reported.length
      ? `<table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th style="${cell};background:#f5f7fa;width:32%">Area</th><th style="${cell};background:#f5f7fa">What the client said</th></tr>${reported
          .map((x) => `<tr><td style="${cell}">${e(x.label)}</td><td style="${cell}">${e(x.evidence.map((q) => `“${q}”`).join(' · '))}</td></tr>`)
          .join('')}</table>`
      : p('No specific areas of difficulty were reported.')) +
      (others.length ? `<p style="margin:8px 0 0;color:${MUTED}">Not discussed: ${e(others.map((x) => x.label).join(', '))}.</p>` : ''))}
${section('Strengths and coping', r.strengths.length ? list(r.strengths) : p('None mentioned in this session.'))}
${section('Risk screening', p(r.risk.note))}
${section('Impression (not a diagnosis)', p(r.impression))}
${section('Recommendations', list(r.plan, 'ol'))}
${section('Not yet explored', p(r.notExplored.filter((x) => !x.endsWith(': not discussed')).join('; ') + '.'))}
<div style="margin-top:28px;padding-top:12px;border-top:1px solid ${LINE};font-size:11px;color:${MUTED}">
<p style="margin:0 0 6px"><b>Limitations:</b> ${e(r.limitations)}</p>
<p style="margin:0 0 6px">${e(d.disclaimer)}</p>
<p style="margin:0">MediCare · medicare-care.web.app · This report is private to the named client.</p>
</div>
</div></body></html>`
}
