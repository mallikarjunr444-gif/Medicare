'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, Clock, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'

const RESEND_SECONDS = 60
const MAX_RESENDS = 2
const RESEND_EXHAUSTED_MSG = 'Maximum OTP resend attempts reached. Please try again after 30 mins'

interface AbhaOtpBoxProps {
  title: string
  deliveryMessage: string
  txnId: string
  submitLabel?: string
  busy?: boolean
  error?: string | null
  onSubmitOtp: (otp: string) => Promise<void>
  onResendOtp: (resendCount: number) => Promise<void>
  onBack?: () => void
  extraFields?: React.ReactNode
  canSubmitExtra?: boolean
}

export function AbhaOtpBox({
  title,
  deliveryMessage,
  txnId,
  submitLabel = 'Verify OTP',
  busy = false,
  error = null,
  onSubmitOtp,
  onResendOtp,
  onBack,
  extraFields,
  canSubmitExtra = true,
}: Readonly<AbhaOtpBoxProps>) {
  const [otp, setOtp] = useState('')
  const [cooldown, setCooldown] = useState(RESEND_SECONDS)
  const [resendCount, setResendCount] = useState(0)
  const [resendBusy, setResendBusy] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    setCooldown(RESEND_SECONDS)
  }, [txnId])

  useEffect(() => {
    if (cooldown <= 0) return
    const t = window.setInterval(() => {
      setCooldown((s) => (s <= 1 ? 0 : s - 1))
    }, 1000)
    return () => window.clearInterval(t)
  }, [cooldown])

  const submitDisabled = busy || otp.length !== 6 || !canSubmitExtra

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitDisabled) return
    setLocalError(null)
    await onSubmitOtp(otp)
  }

  const handleResend = async () => {
    if (resendBusy || cooldown > 0) return
    if (resendCount >= MAX_RESENDS) {
      setLocalError(RESEND_EXHAUSTED_MSG)
      return
    }
    setLocalError(null)
    setResendBusy(true)
    try {
      const nextCount = resendCount + 1
      await onResendOtp(resendCount)
      setResendCount(nextCount)
      setCooldown(RESEND_SECONDS)
    } catch {
      /* caller populates error banner */
    } finally {
      setResendBusy(false)
    }
  }

  const visibleError = localError || error

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4 rounded-2xl border border-[#d2d2d7] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1d1d1f]">{title}</h3>
          <p className="mt-1 text-sm text-[#0058b0]" role="status" aria-live="polite">
            {deliveryMessage}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-[#f5f5f7] px-2.5 py-1 text-[11px] font-mono text-[#6e6e73]">
          TXN …{txnId.slice(-6)}
        </span>
      </div>

      {extraFields}

      <div>
        <label htmlFor="abha-otp-input" className="block text-sm font-medium text-[#1d1d1f]">
          6-digit OTP
        </label>
        <input
          id="abha-otp-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="Enter 6 digits"
          value={otp}
          onChange={(e) => {
            setLocalError(null)
            setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
          }}
          className="mt-1.5 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2.5 text-base tracking-[0.25em] text-[#1d1d1f] outline-none transition focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
        />
        <p className="mt-1 text-xs text-[#6e6e73]">
          Verify enables automatically once 6 digits are entered. Incorrect OTPs keep this transaction open for retry.
        </p>
      </div>

      {visibleError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#b3261e]/30 bg-[#fff8f7] p-3 text-sm text-[#b3261e]">
          <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{visibleError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          {cooldown > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f5f7] px-3 py-1.5 text-xs font-medium text-[#6e6e73]" aria-live="polite">
              <Clock size={13} aria-hidden="true" />
              Resend OTP in {cooldown}s
            </span>
          ) : (
            <button
              type="button"
              disabled={resendBusy}
              onClick={handleResend}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d2d2d7] px-3.5 text-xs font-medium text-[#1d1d1f] transition hover:bg-[#f5f5f7] disabled:opacity-50"
            >
              {resendBusy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
              {resendCount >= MAX_RESENDS ? 'Resend limit reached' : 'Resend OTP'}
            </button>
          )}
          <span className="text-xs text-[#6e6e73]">
            ({Math.max(0, MAX_RESENDS - resendCount)} of {MAX_RESENDS} resends left)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-10 rounded-full border border-[#d2d2d7] px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
            >
              Back
            </button>
          )}
          <button
            type="submit"
            disabled={submitDisabled}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0071e3] px-5 text-sm font-medium text-white transition hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:bg-[#0071e3]/40"
          >
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}
