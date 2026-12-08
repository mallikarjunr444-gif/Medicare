'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Fingerprint } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth/AuthProvider'
import { AddPasskeyForm } from './AddPasskeyForm'

const later = (id: string) => `medicare-passkey-later:${id}`
const wasDismissed = (id: string) => { try { return localStorage.getItem(later(id)) === '1' } catch { return false } }

/** Offered after sign-in to anyone (new or existing) who has no passkey for this website yet. */
export function PasskeyPrompt() {
  const { status, profile } = useAuth()
  const [closed, setClosed] = useState<string | null>(null)
  const eligible = status === 'signed-in' && !!profile && !profile.is_guest && typeof window !== 'undefined' && !!window.PublicKeyCredential
  const list = useQuery({ queryKey: ['passkeys', profile?.id], queryFn: api.listPasskeys, enabled: eligible })

  if (!eligible || !list.data || closed === profile.id || wasDismissed(profile.id)) return null
  if (list.data.some((p) => p.site === window.location.hostname)) return null

  const notNow = () => {
    try { localStorage.setItem(later(profile.id), '1') } catch { /* asked again next visit */ }
    setClosed(profile.id)
  }

  return (
    <div role="dialog" aria-labelledby="passkey-prompt-title" className="fixed inset-x-3 bottom-3 z-[65] mx-auto max-w-md rounded-[28px] border border-[#d2d2d7] bg-white p-5 text-[#1d1d1f] shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5">
      <h2 id="passkey-prompt-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Fingerprint size={18} aria-hidden="true" />Add your passkey</h2>
      <p className="mt-1 text-sm leading-6 text-[#6e6e73]">Next time, sign in with your fingerprint, face or screen lock.</p>
      <AddPasskeyForm onAdded={() => list.refetch()} />
      <button type="button" onClick={notNow} className="mt-2 min-h-11 text-sm font-medium text-[#6e6e73] hover:text-[#1d1d1f]">Not now</button>
    </div>
  )
}
