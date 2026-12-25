'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth/AuthProvider'

type Mode = 'signin' | 'signup' | 'forgot' | 'otp'

const input = 'mt-1.5 block w-full min-h-11 rounded-xl border border-[#d2d2d7] bg-white px-3.5 text-[15px] text-[#1d1d1f] placeholder:text-[#86868b] focus-visible:border-[#0071e3] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/25'
const btn = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0071e3] px-6 text-sm font-medium text-white transition hover:bg-[#0077ed] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 disabled:cursor-not-allowed disabled:bg-[#0071e3]/40'
const link = 'font-medium text-[#0071e3] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]/40 rounded'

const USERNAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Email + password sign-in / sign-up / forgot-password / authenticator-code step. Passwords never touch storage or URLs. */
export function EmailAuthForm({ initialMode = 'signin' }: Readonly<{ initialMode?: Mode }>) {
  const { signInWithPassword, signUpWithPassword, busy, error, clearError } = useAuth()
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [agreeTerms, setAgreeTerms] = useState(false)
  const [agreePrivacy, setAgreePrivacy] = useState(false)
  const [agreeAge, setAgreeAge] = useState(false)
  const allAgreed = agreeTerms && agreePrivacy && agreeAge
  const [otp, setOtp] = useState('')
  const [sentReset, setSentReset] = useState(false)
  const [sending, setSending] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const go = (m: Mode) => { clearError(); setLocalError(null); setMode(m); setSentReset(false) }

  const validate = (): string | null => {
    if (mode !== 'signup') return null
    const u = username.trim()
    const e = email.trim()
    const p = password
    if (!allAgreed) return 'Please tick all three boxes: 18 or older, Terms of Use, and Privacy Policy.'
    if (!EMAIL_RE.test(e)) return 'Enter a valid email address.'
    if (u.length < 3 || u.length > 39 || !USERNAME_RE.test(u)) {
      return u.includes('@')
        ? 'Usernames cannot contain @. Use only letters, numbers, underscores (_) or hyphens (-).'
        : 'Username must be 3–39 characters: letters, numbers, _ or - only (no spaces or @).'
    }
    if (p.length < 8 || p.length > 128) return 'Password must be 8–128 characters.'
    return null
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const validErr = validate()
    if (validErr) { setLocalError(validErr); return }
    setLocalError(null)
    try {
      if (mode === 'signup') {
        await signUpWithPassword({ email: email.trim(), username: username.trim(), password, full_name: fullName.trim() || undefined })
        toast.success('Account created. Check your email to verify your address.')
      } else if (mode === 'signin') {
        const r = await signInWithPassword(email, password)
        if (r.mfaRequired) setMode('otp')
      } else if (mode === 'otp') {
        await signInWithPassword(email, password, otp.trim())
      } else if (mode === 'forgot') {
        setSending(true)
        await api.forgotPassword(email.trim()).catch(() => undefined) // same message either way
        setSentReset(true)
      }
    } catch {
      /* the provider has put a readable message in `error` */
    } finally {
      setSending(false)
    }
  }

  if (mode === 'forgot' && sentReset) {
    return (
      <div className="mt-4 space-y-3 text-sm text-[#1d1d1f]" role="status">
        <p>If that address has an account, we have sent a link to reset the password. It expires in 1 hour.</p>
        <button type="button" className={link} onClick={() => go('signin')}>Back to sign in</button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
      {mode === 'signup' && (
        <>
          <div>
            <label htmlFor="ea-name" className="text-sm font-medium text-[#1d1d1f]">Full name <span className="font-normal text-[#6e6e73]">(optional)</span></label>
            <input id="ea-name" className={input} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} />
          </div>
          <div>
            <label htmlFor="ea-user" className="text-sm font-medium text-[#1d1d1f]">Username <span className="text-[#d70015]" aria-hidden="true">*</span></label>
            <input id="ea-user" className={input} autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={39} required />
            <p className="mt-1.5 text-xs text-[#6e6e73]">3–39 characters. Letters, numbers, underscores and hyphens only (no spaces or @).</p>
          </div>
        </>
      )}
      {mode !== 'otp' && (
        <div>
          <label htmlFor="ea-email" className="text-sm font-medium text-[#1d1d1f]">Email{mode === 'signup' && <span className="text-[#d70015]" aria-hidden="true"> *</span>}</label>
          <input id="ea-email" type="email" className={input} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
      )}
      {(mode === 'signin' || mode === 'signup') && (
        <div>
          <label htmlFor="ea-pass" className="text-sm font-medium text-[#1d1d1f]">Password{mode === 'signup' && <span className="text-[#d70015]" aria-hidden="true"> *</span>}</label>
          <input id="ea-pass" type="password" className={input} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} maxLength={128} required />
          {mode === 'signup' && <p className="mt-1.5 text-xs text-[#6e6e73]">8-128 characters.</p>}
        </div>
      )}
      {mode === 'signup' && (
        <fieldset className="space-y-2.5 pt-1">
          <legend className="sr-only">Agreements (required)</legend>
          <div className="rounded-xl bg-[#f5f5f7] px-3.5 py-3 text-[13px] leading-5 text-[#1d1d1f]">
            <p className="font-medium">Please read carefully before creating your account.</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>MediCare is an experimental project for education purposes. It is not a full medical service.</li>
              <li>AI doctors can make mistakes. You are responsible for your own health decisions, so confirm answers with a real doctor.</li>
              <li>We do not store your camera photos or videos. See the Privacy Policy for what we do keep.</li>
            </ul>
          </div>
          <label className="flex items-start gap-2.5 text-[13px] leading-5 text-[#1d1d1f]">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#0071e3]" checked={agreeAge} onChange={(e) => { setAgreeAge(e.target.checked); setLocalError(null) }} required />
            <span>I am 18 years or older and understand MediCare is an AI assistant, not a real doctor <span className="text-[#d70015]" aria-hidden="true">*</span></span>
          </label>
          <label className="flex items-start gap-2.5 text-[13px] leading-5 text-[#1d1d1f]">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#0071e3]" checked={agreeTerms} onChange={(e) => { setAgreeTerms(e.target.checked); setLocalError(null) }} required />
            <span>I have read and agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className={link}>Terms of Use</a> <span className="text-[#d70015]" aria-hidden="true">*</span></span>
          </label>
          <label className="flex items-start gap-2.5 text-[13px] leading-5 text-[#1d1d1f]">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#0071e3]" checked={agreePrivacy} onChange={(e) => { setAgreePrivacy(e.target.checked); setLocalError(null) }} required />
            <span>I have read and agree to the <a href="/privacy" target="_blank" rel="noopener noreferrer" className={link}>Privacy Policy</a> <span className="text-[#d70015]" aria-hidden="true">*</span></span>
          </label>
          <p className="text-xs text-[#6e6e73]"><span className="text-[#d70015]" aria-hidden="true">*</span> Required</p>
        </fieldset>
      )}
      {mode === 'otp' && (
        <div>
          <label htmlFor="ea-otp" className="text-sm font-medium text-[#1d1d1f]">Authenticator or recovery code</label>
          <input id="ea-otp" className={input} inputMode="text" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={16} required autoFocus />
          <p className="mt-1.5 text-xs text-[#6e6e73]">Enter the 6-digit code from your authenticator app, or one of your recovery codes.</p>
        </div>
      )}
      {(error || localError) && <p role="alert" className="rounded-xl bg-[#fff2f0] px-3.5 py-2.5 text-[13px] leading-5 text-[#b3261e]">{localError ?? error}</p>}
      <button type="submit" className={`${btn}${mode === 'signup' && !allAgreed ? ' opacity-40' : ''}`} disabled={busy || sending} aria-disabled={mode === 'signup' && !allAgreed}>
        {(busy || sending) && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
        {mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : mode === 'otp' ? 'Verify and sign in' : 'Sign in'}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#6e6e73]">
        {mode === 'signin' && (<><button type="button" className={link} onClick={() => go('forgot')}>Forgot password?</button><button type="button" className={link} onClick={() => go('signup')}>Create an account</button></>)}
        {mode === 'signup' && <button type="button" className={link} onClick={() => go('signin')}>Already have an account? Sign in</button>}
        {(mode === 'forgot' || mode === 'otp') && <button type="button" className={link} onClick={() => go('signin')}>Back to sign in</button>}
      </div>
    </form>
  )
}
