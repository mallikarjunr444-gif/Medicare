'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Check, CreditCard, Download, Loader2, QrCode, Smartphone, X } from 'lucide-react'
import { toast } from 'react-hot-toast'
import {
  abdmApi,
  extractAbdmError,
  isValidMobile10,
  type NormalizedAbhaProfile,
  type PatientMatchResult,
} from '@/lib/abdmApi'
import { AbhaOtpBox } from './AbhaOtpBox'
import type { Gender, UserProfile } from '@/lib/types'

interface AbhaConfirmationCardProps {
  profile: NormalizedAbhaProfile
  abdmSession: string | null
  localUser: UserProfile | null
  existingMatch: PatientMatchResult | null
  source: string
  onProfileUpdated: (next: NormalizedAbhaProfile) => void
  onLinked: (updatedUser: UserProfile) => void
  onSkip: () => void
}

const inputCls =
  'mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2.5 text-sm text-[#1d1d1f] outline-none transition focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15 disabled:bg-[#f5f5f7] disabled:text-[#6e6e73]'

function tail4(v: string | null | undefined): string {
  const digits = String(v ?? '').replace(/\D/g, '')
  return digits.length >= 4 ? digits.slice(-4) : ''
}

export function AbhaConfirmationCard({
  profile,
  abdmSession,
  localUser,
  existingMatch,
  source,
  onProfileUpdated,
  onLinked,
  onSkip,
}: Readonly<AbhaConfirmationCardProps>) {
  // Read-only verified identity fields from ABHA
  const hasVerifiedName = Boolean(profile.name)
  const hasVerifiedDob = Boolean(profile.dob)
  const hasVerifiedGender = Boolean(profile.gender)

  // Editable facility-level confirmation fields
  const [fullName, setFullName] = useState(profile.name ?? localUser?.full_name ?? '')
  const [dob, setDob] = useState(profile.dob ?? localUser?.date_of_birth ?? '')
  const [gender, setGender] = useState<string>(profile.gender ?? localUser?.gender ?? '')
  const [phone, setPhone] = useState(profile.mobile ?? localUser?.phone ?? '')
  const [email, setEmail] = useState(profile.email ?? localUser?.email ?? '')
  const [addressText, setAddressText] = useState(profile.address ?? localUser?.abha_address_text ?? '')
  const [stateName, setStateName] = useState(profile.stateName ?? localUser?.abha_state ?? '')
  const [districtName, setDistrictName] = useState(profile.districtName ?? localUser?.abha_district ?? '')
  const [cityName, setCityName] = useState(profile.cityName ?? localUser?.abha_city ?? '')
  const [pincode, setPincode] = useState(profile.pincode ?? localUser?.abha_pincode ?? '')

  // Card / QR preview state
  const [cardPreview, setCardPreview] = useState<{ src: string; contentType: string } | null>(null)
  const [cardLoading, setCardLoading] = useState(false)
  const [cardError, setCardError] = useState<string | null>(null)
  const [qrPreview, setQrPreview] = useState<string | null>(null)

  // Mobile update state (PROF_ABHA_601)
  const [showMobilePrompt, setShowMobilePrompt] = useState(false)
  const [mobileStep, setMobileStep] = useState<'idle' | 'input' | 'otp'>('idle')
  const [newMobile, setNewMobile] = useState('')
  const [mobileTxnId, setMobileTxnId] = useState('')
  const [mobileHandle, setMobileHandle] = useState('')
  const [mobileDeliveryMsg, setMobileDeliveryMsg] = useState('')
  const [mobileBusy, setMobileBusy] = useState(false)
  const [mobileErr, setMobileErr] = useState<string | null>(null)

  // Final save state
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  useEffect(() => {
    setFullName(profile.name ?? localUser?.full_name ?? '')
    setDob(profile.dob ?? localUser?.date_of_birth ?? '')
    setGender(profile.gender ?? localUser?.gender ?? '')
    setPhone(profile.mobile ?? localUser?.phone ?? '')
    setEmail(profile.email ?? localUser?.email ?? '')
    setAddressText(profile.address ?? localUser?.abha_address_text ?? '')
    setStateName(profile.stateName ?? localUser?.abha_state ?? '')
    setDistrictName(profile.districtName ?? localUser?.abha_district ?? '')
    setCityName(profile.cityName ?? localUser?.abha_city ?? '')
    setPincode(profile.pincode ?? localUser?.abha_pincode ?? '')

    const localTail = tail4(localUser?.phone)
    const abhaTail = tail4(profile.mobile)
    setShowMobilePrompt(Boolean(abdmSession && localTail && abhaTail && localTail !== abhaTail))
  }, [profile, localUser, abdmSession])

  const loadCard = async (download = false) => {
    if (!abdmSession) return
    setCardLoading(true)
    setCardError(null)
    try {
      const res = await abdmApi.getCard(abdmSession, download)
      if (res.base64) {
        const src = `data:${res.contentType};base64,${res.base64}`
        setCardPreview({ src, contentType: res.contentType })
        if (download) {
          const a = document.createElement('a')
          a.href = src
          a.download = `abha-card-${(profile.abhaNumber || 'profile').replace(/[^A-Za-z0-9-]/g, '')}.png`
          a.click()
        }
      } else {
        setCardError('ABHA card image was not returned as binary PNG by the server.')
      }
    } catch (e) {
      const info = extractAbdmError(e)
      setCardError(info.message)
    } finally {
      setCardLoading(false)
    }
  }

  const loadQr = async () => {
    if (!abdmSession) return
    setCardError(null)
    try {
      const res = await abdmApi.getQr(abdmSession)
      if (res.base64) {
        setQrPreview(`data:${res.contentType};base64,${res.base64}`)
      } else if (res.json) {
        toast.success('ABHA QR payload loaded.')
      }
    } catch (e) {
      setCardError(extractAbdmError(e).message)
    }
  }

  const handleSendMobileOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!abdmSession) return
    if (!isValidMobile10(newMobile)) {
      setMobileErr('Please enter a valid mobile number.')
      return
    }
    setMobileErr(null)
    setMobileBusy(true)
    try {
      const res = await abdmApi.sendUpdateMobileOtp({ abdmSession, mobile: newMobile.trim() })
      setMobileTxnId(res.txnId)
      setMobileHandle(res.idHandle)
      setMobileDeliveryMsg(res.message)
      setMobileStep('otp')
    } catch (err) {
      setMobileErr(extractAbdmError(err).message)
    } finally {
      setMobileBusy(false)
    }
  }

  const handleVerifyMobileOtp = async (otp: string) => {
    if (!abdmSession) return
    setMobileErr(null)
    setMobileBusy(true)
    try {
      const res = await abdmApi.verifyUpdateMobileOtp({ abdmSession, txnId: mobileTxnId, otp })
      if (res.profile) onProfileUpdated(res.profile)
      toast.success(res.message || 'Mobile Number linked successfully')
      setMobileStep('idle')
      setShowMobilePrompt(false)
    } catch (err) {
      setMobileErr(extractAbdmError(err).message)
    } finally {
      setMobileBusy(false)
    }
  }

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile.abhaNumber) {
      setSaveErr('A verified 14-digit ABHA number is required before linking.')
      return
    }
    setSaveErr(null)
    setSaving(true)
    try {
      const provenance: Record<string, 'abdm' | 'user'> = {
        fullName: fullName === (profile.name ?? '') ? 'abdm' : 'user',
        phone: phone === (profile.mobile ?? '') ? 'abdm' : 'user',
        addressText: addressText === (profile.address ?? '') ? 'abdm' : 'user',
        state: stateName === (profile.stateName ?? '') ? 'abdm' : 'user',
        district: districtName === (profile.districtName ?? '') ? 'abdm' : 'user',
        city: cityName === (profile.cityName ?? '') ? 'abdm' : 'user',
      }
      const res = await abdmApi.linkPatient({
        abhaNumber: profile.abhaNumber,
        abhaAddress: profile.abhaAddress,
        kycVerified: profile.kycVerified,
        fullName: fullName.trim() || null,
        phone: phone.trim() || null,
        dob: dob || null,
        gender: (gender || null) as Gender | null,
        addressText: addressText.trim() || null,
        state: stateName.trim() || null,
        district: districtName.trim() || null,
        city: cityName.trim() || null,
        pincode: pincode.trim() || null,
        source,
        provenance,
      })
      toast.success(`ABHA linked to MediCare UHID ${res.patient_uhid}`)
      onLinked(res.profile)
    } catch (err) {
      setSaveErr(extractAbdmError(err).message)
    } finally {
      setSaving(false)
    }
  }

  const isConflictOther = existingMatch?.status === 'conflict_other_patient'
  const showComparison =
    existingMatch?.status === 'conflict_other_patient' || existingMatch?.status === 'already_linked_to_current'

  return (
    <div className="space-y-5">
      {/* CRT_ABHA_113 & 115: ABHA identity & MediCare programme card summary */}
      <div className="rounded-2xl border border-[#d2d2d7] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {profile.profilePhoto ? (
              <img
                src={`data:image/jpeg;base64,${profile.profilePhoto}`}
                alt={profile.name || 'ABHA portrait'}
                className="h-16 w-16 rounded-2xl border border-[#d2d2d7] object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f5f5f7] text-[#0058b0]">
                <CreditCard size={28} aria-hidden="true" />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#e8f2fd] px-2.5 py-0.5 text-xs font-semibold text-[#0058b0]">
                  {profile.kycVerified ? 'KYC Verified ABHA' : 'Non-KYC ABHA'}
                </span>
                {localUser?.patient_uhid && (
                  <span className="rounded-full bg-[#f5f5f7] px-2.5 py-0.5 font-mono text-xs text-[#1d1d1f]">
                    MediCare UHID: {localUser.patient_uhid}
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 text-lg font-semibold text-[#1d1d1f]">{profile.name || 'ABHA Holder'}</h3>
              <dl className="mt-1 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div>
                  <dt className="inline text-[#6e6e73]">ABHA Number: </dt>
                  <dd className="inline font-mono font-semibold text-[#1d1d1f]">{profile.abhaNumber || 'Pending'}</dd>
                </div>
                <div>
                  <dt className="inline text-[#6e6e73]">ABHA Address: </dt>
                  <dd className="inline font-mono font-semibold text-[#0058b0]">{profile.abhaAddress || 'Pending'}</dd>
                </div>
              </dl>
            </div>
          </div>

          {abdmSession && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={cardLoading}
                onClick={() => loadCard(false)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d2d2d7] px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                {cardLoading ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                View ABHA Card
              </button>
              <button
                type="button"
                disabled={cardLoading}
                onClick={() => loadCard(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 text-xs font-medium text-white hover:bg-black"
              >
                <Download size={13} /> Download Card
              </button>
              <button
                type="button"
                onClick={loadQr}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d2d2d7] px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                <QrCode size={13} /> ABHA QR
              </button>
            </div>
          )}
        </div>

        {cardError && (
          <p role="alert" className="mt-3 rounded-xl bg-[#fff8f7] px-3.5 py-2.5 text-xs text-[#b3261e]">
            {cardError}
          </p>
        )}
        {(cardPreview || qrPreview) && (
          <div className="mt-4 grid gap-4 border-t border-[#f0f0f3] pt-4 sm:grid-cols-2">
            {cardPreview && (
              <div>
                <p className="mb-2 text-xs font-medium text-[#6e6e73]">Official ABHA Card</p>
                <img src={cardPreview.src} alt="Official ABHA Card" className="max-h-72 rounded-xl border border-[#d2d2d7]" />
              </div>
            )}
            {qrPreview && (
              <div>
                <p className="mb-2 text-xs font-medium text-[#6e6e73]">ABHA QR Code</p>
                <img src={qrPreview} alt="ABHA QR Code" className="max-h-56 rounded-xl border border-[#d2d2d7] bg-white p-2" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* VRFY_ABHA_308 / TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER comparison */}
      {showComparison && existingMatch?.existingRecord && (
        <div role="alert" className="rounded-2xl border border-[#e08b00]/40 bg-[#fffaf0] p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#9c5a00]" aria-hidden="true" />
            <div className="w-full">
              <p className="text-sm font-semibold text-[#6b3c00]">{existingMatch.message}</p>
              <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-[#e08b00]/25 bg-white p-3">
                  <p className="font-semibold text-[#1d1d1f]">Verified ABHA Details</p>
                  <p className="mt-1 text-[#6e6e73]">Name: <span className="text-[#1d1d1f]">{profile.name || '—'}</span></p>
                  <p>ABHA No: <span className="font-mono text-[#1d1d1f]">{profile.abhaNumber || '—'}</span></p>
                  <p>Address: <span className="font-mono text-[#1d1d1f]">{profile.abhaAddress || '—'}</span></p>
                  <p>Mobile: <span className="text-[#1d1d1f]">{profile.mobile || '—'}</span></p>
                </div>
                <div className="rounded-xl border border-[#e08b00]/25 bg-white p-3">
                  <p className="font-semibold text-[#1d1d1f]">Existing MediCare Record ({existingMatch.existingRecord.patient_uhid || existingMatch.existingRecord.id.slice(-8)})</p>
                  <p className="mt-1 text-[#6e6e73]">Name: <span className="text-[#1d1d1f]">{existingMatch.existingRecord.full_name || '—'}</span></p>
                  <p>ABHA No: <span className="font-mono text-[#1d1d1f]">{existingMatch.existingRecord.abha_number || '—'}</span></p>
                  <p>Address: <span className="font-mono text-[#1d1d1f]">{existingMatch.existingRecord.abha_address || '—'}</span></p>
                  <p>Mobile: <span className="text-[#1d1d1f]">{existingMatch.existingRecord.phone || '—'}</span></p>
                </div>
              </div>
              {isConflictOther && (
                <p className="mt-2.5 text-xs font-medium text-[#b3261e]">
                  One ABHA number can only be linked to one MediCare patient record. Duplicate linking is blocked.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PROF_ABHA_601: Optional offer to update mobile when local differs from ABHA */}
      {showMobilePrompt && mobileStep === 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0071e3]/30 bg-[#f4f8fe] p-4">
          <div className="flex items-center gap-2.5 text-sm text-[#1d1d1f]">
            <Smartphone size={17} className="text-[#0058b0]" aria-hidden="true" />
            <span>Your MediCare mobile differs from your ABHA profile mobile ({profile.mobile}). Update your ABHA mobile now?</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMobileStep('input')}
              className="rounded-full bg-[#0071e3] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0077ed]"
            >
              Yes, update ABHA mobile
            </button>
            <button
              type="button"
              onClick={() => setShowMobilePrompt(false)}
              className="rounded-full border border-[#d2d2d7] bg-white px-4 py-1.5 text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
            >
              No
            </button>
          </div>
        </div>
      )}

      {abdmSession && mobileStep === 'idle' && !showMobilePrompt && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setMobileStep('input')}
            className="text-xs font-medium text-[#0058b0] hover:underline"
          >
            Update communication mobile on ABHA
          </button>
        </div>
      )}

      {mobileStep === 'input' && (
        <form onSubmit={handleSendMobileOtp} className="rounded-2xl border border-[#d2d2d7] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[#1d1d1f]">Update Mobile Number on ABHA</h4>
            <button type="button" onClick={() => setMobileStep('idle')} aria-label="Cancel mobile update" className="text-[#6e6e73] hover:text-[#1d1d1f]">
              <X size={16} />
            </button>
          </div>
          <div>
            <label htmlFor="abha-new-mobile" className="block text-xs font-medium text-[#1d1d1f]">New 10-digit mobile number</label>
            <input
              id="abha-new-mobile"
              type="tel"
              maxLength={10}
              value={newMobile}
              onChange={(e) => { setMobileErr(null); setNewMobile(e.target.value.replace(/\D/g, '').slice(0, 10)) }}
              placeholder="9876543210"
              className={inputCls}
            />
          </div>
          {mobileErr && <p role="alert" className="text-xs text-[#b3261e]">{mobileErr}</p>}
          <button type="submit" disabled={mobileBusy} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#0071e3] px-4 text-xs font-medium text-white">
            {mobileBusy && <Loader2 size={13} className="animate-spin" />} Send OTP
          </button>
        </form>
      )}

      {mobileStep === 'otp' && (
        <AbhaOtpBox
          title="Verify New ABHA Mobile"
          deliveryMessage={mobileDeliveryMsg}
          txnId={mobileTxnId}
          busy={mobileBusy}
          error={mobileErr}
          onSubmitOtp={handleVerifyMobileOtp}
          onResendOtp={async (count) => {
            if (!abdmSession) return
            const r = await abdmApi.sendUpdateMobileOtp({
              abdmSession,
              txnId: mobileTxnId,
              idHandle: mobileHandle,
              isResend: true,
              resendCount: count,
            })
            setMobileDeliveryMsg(r.message)
          }}
          onBack={() => setMobileStep('input')}
        />
      )}

      {/* Confirm Pre-filled Registration Form (VRFY_ABHA_101, 201, 306, 404) */}
      <form onSubmit={handleLinkSubmit} className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-4">
        <div>
          <h4 className="text-base font-semibold text-[#1d1d1f]">Confirm Patient Registration Details</h4>
          <p className="mt-1 text-xs text-[#6e6e73]">
            Name, date of birth and gender come from ABHA and cannot be edited here. Corrections to other fields update MediCare only and do not alter your ABHA record.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="flex items-center justify-between text-xs font-medium text-[#1d1d1f]">
              <span>Full name</span>
              <span className="text-[#6e6e73]">{hasVerifiedName ? 'Verified from ABHA (read-only)' : 'Patient input'}</span>
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              readOnly={hasVerifiedName}
              disabled={hasVerifiedName}
              className={inputCls}
            />
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-[#1d1d1f]">
              <span>Date of birth</span>
              <span className="text-[#6e6e73]">{hasVerifiedDob ? 'From ABHA (read-only)' : 'Editable'}</span>
            </label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              readOnly={hasVerifiedDob}
              disabled={hasVerifiedDob}
              className={inputCls}
            />
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-[#1d1d1f]">
              <span>Gender</span>
              <span className="text-[#6e6e73]">{hasVerifiedGender ? 'From ABHA (read-only)' : 'Editable'}</span>
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              disabled={hasVerifiedGender}
              className={inputCls}
            >
              <option value="">Not specified</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
              <option value="non_binary">Non-binary</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1d1d1f]">Mobile (editable)</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1d1d1f]">Email (editable)</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#1d1d1f]">Street / Residential Address (editable)</label>
            <input type="text" value={addressText} onChange={(e) => setAddressText(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1d1d1f]">City / Town (editable)</label>
            <input type="text" value={cityName} onChange={(e) => setCityName(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1d1d1f]">District (editable)</label>
            <input type="text" value={districtName} onChange={(e) => setDistrictName(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1d1d1f]">State (editable)</label>
            <input type="text" value={stateName} onChange={(e) => setStateName(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1d1d1f]">PIN Code (editable)</label>
            <input type="text" value={pincode} onChange={(e) => setPincode(e.target.value)} className={inputCls} />
          </div>
        </div>

        {saveErr && (
          <p role="alert" className="rounded-xl border border-[#b3261e]/30 bg-[#fff8f7] px-3.5 py-2.5 text-sm text-[#b3261e]">
            {saveErr}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onSkip}
            className="min-h-10 rounded-full border border-[#d2d2d7] px-4 text-sm font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
          >
            Not now — continue without linking
          </button>
          <button
            type="submit"
            disabled={saving || isConflictOther}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0071e3] px-6 text-sm font-medium text-white transition hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:bg-[#0071e3]/40"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            Confirm & Link ABHA to MediCare
          </button>
        </div>
      </form>
    </div>
  )
}
