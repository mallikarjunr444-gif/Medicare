import { apiClient } from '@/lib/api'

export interface SelfCheckInstrument { id: string; name: string; full_name: string; version: string; intro: string; options: string[]; items: string[]; notice: string; attribution?: string | null }
const SC = '/api/v1/self-check'
/** In-call screening questionnaires (PHQ-9, GAD-7, ASRS-6). Scored on the server; the patient is not shown a score. */
export const selfCheckApi = {
  instruments: async () => (await apiClient.get<SelfCheckInstrument[]>(SC + '/instruments')).data,
  submit: async (instrument: string, answers: Record<string, number>, language: string, sessionId?: string | null) =>
    (await apiClient.post<{ status: string; instrument: string; support_message: string | null }>(SC, { instrument, answers, language, session_id: sessionId || undefined })).data,
}

export function errorMessage(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d) && d[0]?.msg) return String(d[0].msg)
  return 'Something went wrong. Please try again.'
}

