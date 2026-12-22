'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Loader2, QrCode, RefreshCw, UserCheck, UserPlus, XCircle } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { abdmApi, extractAbdmError, type ShareQueueEvent } from '@/lib/abdmApi'
import { generateQrSvg } from '@/lib/qr'

const STATUS_LABEL: Record<ShareQueueEvent['match_status'], string> = {
  new_registered: 'Auto-registered (New Patient)',
  matched_existing: 'Returning Patient Reused',
  updated_address: 'Returning Patient · ABHA Address Updated',
  reused_queue: 'Same Counter · Active Queue Reused',
  needs_confirmation: 'Needs 1-Click Operator Confirmation',
}

export function ScanAndSharePanel() {
  const [counterId, setCounterId] = useState('OPD1')
  const [qrUrl, setQrUrl] = useState<string>('')
  const [hipConfigured, setHipConfigured] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)
  const [events, setEvents] = useState<ShareQueueEvent[]>([])
  const [loadingEvents, setLoadingEvents] = useState(false)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null)

  const loadQr = useCallback(async (cid: string) => {
    setQrError(null)
    try {
      const res = await abdmApi.getCounterQr(cid)
      setQrUrl(res.url)
      setHipConfigured(res.hipIdConfigured)
    } catch (e) {
      setQrError(extractAbdmError(e).message)
      setQrUrl('')
    }
  }, [])

  const loadEvents = useCallback(async () => {
    setLoadingEvents(true)
    try {
      const res = await abdmApi.listShareEvents()
      setEvents(res.events)
    } catch {
      /* ignore transient refresh failures */
    } finally {
      setLoadingEvents(false)
    }
  }, [])

  useEffect(() => {
    void loadQr(counterId)
    void loadEvents()
  }, [loadQr, loadEvents])

  const qrSvg = useMemo(() => (qrUrl ? generateQrSvg(qrUrl) : ''), [qrUrl])

  const handleCloseQueue = async (id: string) => {
    setActionBusyId(id)
    try {
      await abdmApi.closeShareEvent(id)
      toast.success('Counter queue entry closed.')
      await loadEvents()
    } catch (e) {
      toast.error(extractAbdmError(e).message)
    } finally {
      setActionBusyId(null)
    }
  }

  const handleConfirm = async (id: string, decision: 'link_existing' | 'create_new') => {
    setActionBusyId(id)
    try {
      await abdmApi.confirmShareEvent(id, decision)
      toast.success(decision === 'link_existing' ? 'Linked to existing MediCare patient.' : 'Registered as new patient.')
      await loadEvents()
    } catch (e) {
      toast.error(extractAbdmError(e).message)
    } finally {
      setActionBusyId(null)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.9fr_1.3fr]">
      <div className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#1d1d1f]">Counter Scan & Share QR</h3>
            <p className="mt-1 text-xs text-[#6e6e73]">
              Patients scan this counter QR using the ABHA PHR app to share their demographic profile automatically without typing.
            </p>
          </div>
          <QrCode size={20} className="shrink-0 text-[#0058b0]" aria-hidden="true" />
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="abha-counter-id" className="block text-xs font-medium text-[#1d1d1f]">
              Counter ID (1–20 alphanumeric chars)
            </label>
            <input
              id="abha-counter-id"
              type="text"
              maxLength={20}
              value={counterId}
              onChange={(e) => setCounterId(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 20))}
              className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadQr(counterId || 'OPD1')}
            className="min-h-10 rounded-xl bg-[#1d1d1f] px-4 text-xs font-medium text-white hover:bg-black"
          >
            Update QR
          </button>
        </div>

        {!hipConfigured && (
          <p className="rounded-xl border border-[#e08b00]/30 bg-[#fffaf0] px-3 py-2 text-xs text-[#6b3c00]">
            Note: <code className="font-mono">ABDM_HIP_ID</code> is not yet set in Worker configuration; using placeholder HIP ID in preview URL.
          </p>
        )}
        {qrError && <p role="alert" className="text-xs text-[#b3261e]">{qrError}</p>}

        {qrSvg && (
          <div className="flex flex-col items-center rounded-2xl border border-[#f0f0f3] bg-[#f9f9fb] p-4">
            <div
              className="h-52 w-52 rounded-xl border border-[#d2d2d7] bg-white p-2"
              aria-label={`QR code for counter ${counterId}`}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="mt-3 break-all text-center font-mono text-[11px] text-[#6e6e73]">{qrUrl}</p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#1d1d1f]">Incoming Shared Profiles & Counter Queues</h3>
            <p className="mt-0.5 text-xs text-[#6e6e73]">
              Webhook endpoint: <code className="font-mono">/api/v3/hip/patient/share</code> (issues token via ABDM <code className="font-mono">on-share</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadEvents()}
            disabled={loadingEvents}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d2d2d7] px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
          >
            {loadingEvents ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            Refresh
          </button>
        </div>

        {events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d2d2d7] bg-[#f9f9fb] p-6 text-center text-sm text-[#6e6e73]">
            No counter QR shares received yet. When a patient scans the counter QR and agrees in the ABHA app, their registration & token appear here automatically.
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((ev: ShareQueueEvent) => (
              <div key={ev.id} className="rounded-xl border border-[#d2d2d7] p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#1d1d1f] px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                        Token {ev.token_number}
                      </span>
                      <span className="rounded-full bg-[#f5f5f7] px-2.5 py-0.5 font-mono text-xs text-[#1d1d1f]">
                        Counter {ev.counter_id}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ev.queue_status === 'active' ? 'bg-[#e8f5e9] text-[#1b5e20]' : 'bg-[#f5f5f7] text-[#6e6e73]'}`}>
                        {ev.queue_status === 'active' ? 'Active Queue' : 'Closed'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-[#1d1d1f]">
                      {ev.patient_name || 'Patient'} · <span className="font-mono text-xs text-[#0058b0]">{ev.abha_address}</span>
                    </p>
                    <p className="text-xs text-[#6e6e73]">
                      {STATUS_LABEL[ev.match_status] ?? ev.match_status} {ev.matched_uhid ? `· UHID ${ev.matched_uhid}` : ''} · Scans: {ev.scan_count} · ABDM on-share: {ev.on_share_status}
                    </p>
                  </div>

                  {ev.queue_status === 'active' && (
                    <button
                      type="button"
                      disabled={actionBusyId === ev.id}
                      onClick={() => void handleCloseQueue(ev.id)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#d2d2d7] px-3 text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
                    >
                      <XCircle size={13} /> Close queue
                    </button>
                  )}
                </div>

                {ev.match_status === 'needs_confirmation' && (
                  <div className="rounded-xl border border-[#e08b00]/30 bg-[#fffaf0] p-3 text-xs space-y-2">
                    <p className="font-semibold text-[#6b3c00]">
                      Possible returning patient match: {ev.candidate_name || 'Existing record'} ({ev.candidate_uhid || 'UHID pending'})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={actionBusyId === ev.id}
                        onClick={() => void handleConfirm(ev.id, 'link_existing')}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0071e3] px-3 py-1 font-medium text-white"
                      >
                        <UserCheck size={13} /> Reuse Existing Record
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === ev.id}
                        onClick={() => void handleConfirm(ev.id, 'create_new')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] bg-white px-3 py-1 font-medium text-[#1d1d1f]"
                      >
                        <UserPlus size={13} /> Create New Patient
                      </button>
                    </div>
                  </div>
                )}

                {ev.on_share_status === 'sent' && (
                  <p className="inline-flex items-center gap-1 text-[11px] text-[#1b5e20]">
                    <CheckCircle2 size={12} /> Token delivered to PHR app ({ev.on_share_http_status ?? 202})
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
