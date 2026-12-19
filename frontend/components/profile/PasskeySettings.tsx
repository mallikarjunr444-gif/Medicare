'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Fingerprint, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useStore } from '@/store/useStore'
import { AddPasskeyForm } from '@/components/auth/AddPasskeyForm'
import { rememberPasskey } from '@/lib/passkeyHint'

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : 'never')

/** Add and remove passkeys (fingerprint, face or screen lock). */
export function PasskeySettings() {
  const { profile } = useAuth()
  const list = useQuery({ queryKey: ['passkeys', profile?.id], queryFn: api.listPasskeys, enabled: !!profile })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null)
    try {
      await fn()
      const left = (await list.refetch()).data
      if (!left?.some((p) => p.site === window.location.hostname)) rememberPasskey(false)
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'That did not work. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-6 rounded-[1.75rem] border border-[#d2d2d7] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,.04)] sm:p-8">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-[#1d1d1f]"><Fingerprint size={18} aria-hidden="true" />Passkeys</h2>
      <p className="mt-1 text-sm text-[#6e6e73]">Sign in with your fingerprint, face or screen lock. Your biometrics never leave your device.</p>
      {list.data && list.data.length > 0 && (
        <ul className="mt-4 divide-y divide-[#f0f0f3] text-sm">
          {list.data.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 py-3">
              <span className="min-w-0">
                <span className="block font-medium text-[#1d1d1f]">{p.name}</span>
                <span className="block truncate text-xs text-[#6e6e73]">{p.site} · added {day(p.created_at)} · last used {day(p.last_used_at)}</span>
              </span>
              <button type="button" disabled={busy} aria-label={`Remove passkey ${p.name}`} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#b3261e] hover:bg-[#fff8f7] disabled:opacity-60"
                onClick={() => {
                  if (!window.confirm(`Remove the passkey "${p.name}"? Other email and passkey sessions will be signed out.`)) return
                  void run(async () => {
                    const r = await api.removePasskey(p.id)
                    if (r.access_token) useStore.getState().setAuth(r.access_token, { id: '', email: profile?.email ?? '', username: '', is_guest: false })
                    toast.success('Passkey removed')
                  })
                }}>
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddPasskeyForm onAdded={() => list.refetch()} />
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff2f0] px-3.5 py-2.5 text-[13px] text-[#b3261e]">{error}</p>}
    </div>
  )
}
