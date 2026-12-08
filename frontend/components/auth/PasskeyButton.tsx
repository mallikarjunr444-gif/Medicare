'use client'

import { useState } from 'react'
import { Fingerprint, Loader2 } from 'lucide-react'
import { useAuth } from '@/lib/auth/AuthProvider'

export function PasskeyButton() {
  const { signInWithPasskey } = useAuth()
  const [pending, setPending] = useState(false)
  return (
    <button type="button" disabled={pending} aria-busy={pending} onClick={async () => { setPending(true); await signInWithPasskey(); setPending(false) }}
      className="mt-3 first:mt-0 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-[#d2d2d7] bg-white px-6 text-[15px] font-medium text-[#1d1d1f] transition hover:bg-[#f5f5f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 disabled:cursor-wait disabled:opacity-70">
      {pending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Fingerprint size={18} aria-hidden="true" />}Continue with Passkey
    </button>
  )
}
