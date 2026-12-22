'use client'

import { useEffect, useState } from 'react'
import { CreditCard, ShieldCheck, X } from 'lucide-react'
import { useAuth } from '@/lib/auth/AuthProvider'
import { GoogleSignInButton } from './GoogleSignInButton'
import { EmailAuthForm } from './EmailAuthForm'
import { PasskeyButton } from './PasskeyButton'
import { deviceHasUsedPasskey } from '@/lib/passkeyHint'

/** One screen for both sign-in and sign-up, with Escape/close dismissal so visitors can browse or open ABHA. */
export function SignInDialog({ onClose, onOpenAbha }: Readonly<{ onClose: () => void; onOpenAbha?: () => void }>) {
  const { status, busy, error, signInWithGoogle, clearError } = useAuth()
  const [useEmail, setUseEmail] = useState(false)
  const [creating, setCreating] = useState(!deviceHasUsedPasskey()) // fresh device: start on Create account; dialog only renders in the browser

  // Auto-close only when the user has successfully signed in
  useEffect(() => {
    if (status === 'signed-in') onClose()
  }, [status, onClose])

  // Lock scroll while dialog is open; support Escape dismissal so visitors aren't trapped.
  useEffect(() => {
    clearError()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [clearError, onClose])

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="signin-title" className="relative w-full max-w-md rounded-t-[28px] bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-[#1d1d1f] shadow-2xl sm:rounded-[28px] sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#6e6e73] transition hover:bg-[#f5f5f7] hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
        >
          <X size={18} aria-hidden="true" />
        </button>
        <div className="text-center">
          <span className="block text-[26px] font-semibold leading-none tracking-[-0.045em]">MediCare</span>
          <h2 id="signin-title" className="mt-5 text-[22px] font-semibold tracking-tight">{creating ? 'Create your account' : 'Welcome back'}</h2>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-[#6e6e73]">
            {creating
              ? 'Sign up with your email, then add a passkey so next time you can sign in with just your fingerprint, face or screen lock.'
              : 'Sign in with your passkey or Google. Your consultations, reports and health records are waiting for you.'}
          </p>
        </div>

        <div className="mt-6">
          {creating ? (
            <EmailAuthForm initialMode="signup" />
          ) : (<>
            <PasskeyButton />
            <div className="my-4 flex items-center gap-3 text-xs text-[#86868b]" aria-hidden="true"><span className="h-px flex-1 bg-[#e8e8ed]" />or<span className="h-px flex-1 bg-[#e8e8ed]" /></div>
            <GoogleSignInButton onClick={signInWithGoogle} loading={busy || status === 'loading'} />
            {error && !useEmail && (
              <p role="alert" className="mt-3 rounded-xl bg-[#fff2f0] px-3.5 py-2.5 text-[13px] leading-5 text-[#b3261e]">
                {error}
              </p>
            )}
            {useEmail ? (
              <div className="mt-4"><EmailAuthForm /></div>
            ) : (
              <button type="button" onClick={() => setUseEmail(true)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#d2d2d7] px-6 text-sm font-medium text-[#1d1d1f] transition hover:bg-[#f5f5f7] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30">
                Continue with email
              </button>
            )}
          </>)}
          <p className="mt-4 text-center text-sm text-[#6e6e73]">
            {creating ? 'Already have an account? ' : 'New to MediCare? '}
            <button type="button" onClick={() => { clearError(); setCreating(!creating) }} className="font-medium text-[#0071e3] hover:underline">
              {creating ? 'Sign in' : 'Create account'}
            </button>
          </p>
        </div>

        <div className="mt-6 flex items-start gap-2.5 rounded-2xl bg-[#f5f5f7] p-3.5 text-xs leading-5 text-[#6e6e73]">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#0071e3]" aria-hidden="true" />
          <span>We only receive your name, email and photo from Google. We never see your Google password, and your records are visible only to you.</span>
        </div>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#6e6e73]">
          By continuing you agree to the <a href="/terms" target="_blank" rel="noreferrer" className="text-[#0071e3] hover:underline">Terms</a> and <a href="/privacy" target="_blank" rel="noreferrer" className="text-[#0071e3] hover:underline">Privacy Policy</a>.
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs">
          {onOpenAbha && (
            <button
              type="button"
              onClick={onOpenAbha}
              className="inline-flex items-center gap-1.5 font-medium text-[#0058b0] hover:underline"
            >
              <CreditCard size={13} aria-hidden="true" /> Open ABHA Health ID
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
          >
            Browse first
          </button>
        </div>
      </div>
    </div>
  )
}
