'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth/AuthProvider'

/** Password confirmation (password accounts only) plus the "Add Passkey" button. */
export function AddPasskeyForm({ onAdded }: Readonly<{ onAdded: () => unknown }>) {
  const { isPasswordAccount } = useAuth()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      await api.addPasskey(isPasswordAccount ? password : undefined)
      setPassword('')
      toast.success('Passkey added')
      await onAdded()
    } catch (err) {
      const name = (err as Error)?.name
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
      if (name === 'InvalidStateError') setError('This device already has a passkey for your account.')
      else if (name === 'SecurityError') setError('Passkeys require a secure HTTPS page or localhost.')
      else if (name === 'NotSupportedError') setError('This browser or device does not support passkeys.')
      else if (name !== 'NotAllowedError') setError(typeof detail === 'string' ? detail : 'That did not work. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="mt-4 max-w-sm" onSubmit={submit}>
      {isPasswordAccount && (
        <label className="mb-3 block text-sm font-medium">
          Confirm your password
          <input type="password" name="passkey-password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5 block min-h-11 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 text-[15px] font-normal text-[#1d1d1f] focus-visible:border-[#0071e3] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/25" />
        </label>
      )}
      <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#0071e3] px-6 text-sm font-medium text-white transition hover:bg-[#0077ed] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 disabled:cursor-not-allowed disabled:bg-[#0071e3]/40">
        {busy && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}Add Passkey
      </button>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fff2f0] px-3.5 py-2.5 text-[13px] text-[#b3261e]">{error}</p>}
    </form>
  )
}
