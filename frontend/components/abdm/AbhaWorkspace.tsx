'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import {
  abdmApi,
  checkAbhaAddressRules,
  extractAbdmError,
  formatAbhaDash14,
  isValidAadhaar12,
  isValidMobile10,
  type AbdmM1Config,
  type ConsentPayload,
  type MobileSearchAccount,
  type NormalizedAbhaProfile,
  type PatientMatchResult,
} from '@/lib/abdmApi'
import { useAuth } from '@/lib/auth/AuthProvider'
import type { UserProfile } from '@/lib/types'
import { AbhaConfirmationCard } from './AbhaConfirmationCard'
import { AbhaOtpBox } from './AbhaOtpBox'
import { ScanAndSharePanel } from './ScanAndSharePanel'

type WorkspaceTab = 'verify' | 'create' | 'scan_share' | 'read_qr'
type VerifyIdentifier = 'aadhaar' | 'abha_number' | 'abha_address' | 'mobile'
type CreateStep = 'consent_aadhaar' | 'aadhaar_otp' | 'comms_mobile_otp' | 'abha_address' | 'confirm'

interface AbhaWorkspaceProps {
  onDoneWithoutAbha: () => void
  onProfileLinked?: (profile: UserProfile) => void
}

const DEFAULT_CONSENT_DECLS = {
  shareAadhaar: true,
  otherDocumentOnly: false,
  linkRecords: true,
  shareWithProviders: true,
  anonymizationUse: true,
}

export function AbhaWorkspace({ onDoneWithoutAbha, onProfileLinked }: Readonly<AbhaWorkspaceProps>) {
  const { profile: localProfile, retry: refreshAuthProfile } = useAuth()
  const [config, setConfig] = useState<AbdmM1Config | null>(null)
  const [configErr, setConfigErr] = useState<string | null>(null)
  const [tab, setTab] = useState<WorkspaceTab>('verify')

  // Shared resolved result -> drives AbhaConfirmationCard across every M1 route
  const [confirmedProfile, setConfirmedProfile] = useState<NormalizedAbhaProfile | null>(null)
  const [confirmedSession, setConfirmedSession] = useState<string | null>(null)
  const [confirmedMatch, setConfirmedMatch] = useState<PatientMatchResult | null>(null)
  const [confirmedSource, setConfirmedSource] = useState<string>('verify')

  // ── Verify / Find State ───────────────────────────────────────────────────
  const [verifyIdType, setVerifyIdType] = useState<VerifyIdentifier>('aadhaar')
  const [aadhaarLoginInput, setAadhaarLoginInput] = useState('')
  const [showAadhaarLogin, setShowAadhaarLogin] = useState(false)
  const [abhaNumberInput, setAbhaNumberInput] = useState('')
  const [abhaNumberMethod, setAbhaNumberMethod] = useState<'aadhaar' | 'abdm'>('aadhaar')
  const [abhaAddrInput, setAbhaAddrInput] = useState('')
  const [abhaAddrMethods, setAbhaAddrMethods] = useState<string[] | null>(null)
  const [abhaAddrMethod, setAbhaAddrMethod] = useState<'aadhaar' | 'abdm'>('aadhaar')
  const [findMobileInput, setFindMobileInput] = useState('')
  const [findAccounts, setFindAccounts] = useState<MobileSearchAccount[] | null>(null)
  const [findSearchTxnId, setFindSearchTxnId] = useState('')
  const [selectedFindAccount, setSelectedFindAccount] = useState<MobileSearchAccount | null>(null)

  const [verifyStage, setVerifyStage] = useState<'identify' | 'otp' | 'choose_t_account' | 'confirm'>('identify')
  const [verifyTxnId, setVerifyTxnId] = useState('')
  const [verifyIdHandle, setVerifyIdHandle] = useState('')
  const [verifyEnrolHandoverHandle, setVerifyEnrolHandoverHandle] = useState<string | null>(null)
  const [verifyMaskedAadhaar, setVerifyMaskedAadhaar] = useState<string | null>(null)
  const [verifyMsg, setVerifyMsg] = useState('')
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [verifyErr, setVerifyErr] = useState<string | null>(null)
  const [verifyNotFoundType, setVerifyNotFoundType] = useState<'aadhaar' | 'mobile' | null>(null)
  const [tAccounts, setTAccounts] = useState<NormalizedAbhaProfile[]>([])
  const [tSession, setTSession] = useState<string | null>(null)

  // ── Create ABHA State (CRT_ABHA_101..116) ─────────────────────────────────
  const [createStep, setCreateStep] = useState<CreateStep>('consent_aadhaar')
  const [agreedTerms, setAgreedTerms] = useState(false)
  const [decls, setDecls] = useState(DEFAULT_CONSENT_DECLS)
  const [workerConfirmed, setWorkerConfirmed] = useState(false)
  const [beneficiaryConfirmed, setBeneficiaryConfirmed] = useState(false)
  const [aadhaarCreateInput, setAadhaarCreateInput] = useState('')
  const [showAadhaarCreate, setShowAadhaarCreate] = useState(false)
  const [carriedEnrolHandle, setCarriedEnrolHandle] = useState<string | null>(null)
  const [carriedMaskedAadhaar, setCarriedMaskedAadhaar] = useState<string | null>(null)

  const [createTxnId, setCreateTxnId] = useState('')
  const [createIdHandle, setCreateIdHandle] = useState('')
  const [createDeliveryMsg, setCreateDeliveryMsg] = useState('')
  const [commsMobile, setCommsMobile] = useState('')
  const [commsMobileTxnId, setCommsMobileTxnId] = useState('')
  const [commsMobileHandle, setCommsMobileHandle] = useState('')
  const [commsMobileMsg, setCommsMobileMsg] = useState('')
  const [createNotice, setCreateNotice] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [customAbhaAddr, setCustomAbhaAddr] = useState('')
  const [addrExistsOffer, setAddrExistsOffer] = useState<string | null>(null)
  const [createBusy, setCreateBusy] = useState(false)
  const [createErr, setCreateErr] = useState<string | null>(null)

  // ── Read ABHA QR State (VRFY_ABHA_501) ────────────────────────────────────
  const [qrInputText, setQrInputText] = useState('')
  const [qrBusy, setQrBusy] = useState(false)
  const [qrErr, setQrErr] = useState<string | null>(null)

  const loadConfig = useCallback(async () => {
    try {
      const cfg = await abdmApi.getConfig()
      setConfig(cfg)
      setConfigErr(null)
    } catch {
      setConfigErr('Could not load ABDM M1 configuration from the API Worker.')
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  /** Clears ALL transaction, OTP, identifier, and form state so zero patient data survives between visits. */
  const resetAllPatientState = () => {
    setConfirmedProfile(null)
    setConfirmedSession(null)
    setConfirmedMatch(null)
    setAadhaarLoginInput('')
    setShowAadhaarLogin(false)
    setAbhaNumberInput('')
    setAbhaAddrInput('')
    setAbhaAddrMethods(null)
    setFindMobileInput('')
    setFindAccounts(null)
    setFindSearchTxnId('')
    setSelectedFindAccount(null)
    setVerifyStage('identify')
    setVerifyTxnId('')
    setVerifyIdHandle('')
    setVerifyEnrolHandoverHandle(null)
    setVerifyMaskedAadhaar(null)
    setVerifyMsg('')
    setVerifyErr(null)
    setVerifyNotFoundType(null)
    setTAccounts([])
    setTSession(null)

    setCreateStep('consent_aadhaar')
    setAgreedTerms(false)
    setDecls(DEFAULT_CONSENT_DECLS)
    setWorkerConfirmed(false)
    setBeneficiaryConfirmed(false)
    setAadhaarCreateInput('')
    setShowAadhaarCreate(false)
    setCarriedEnrolHandle(null)
    setCarriedMaskedAadhaar(null)
    setCreateTxnId('')
    setCreateIdHandle('')
    setCreateDeliveryMsg('')
    setCommsMobile('')
    setCommsMobileTxnId('')
    setCommsMobileHandle('')
    setCommsMobileMsg('')
    setCreateNotice(null)
    setSuggestions([])
    setCustomAbhaAddr('')
    setAddrExistsOffer(null)
    setCreateErr(null)

    setQrInputText('')
    setQrErr(null)
  }

  // ── Verify / Login Handlers ───────────────────────────────────────────────
  const startVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setVerifyErr(null)
    setVerifyNotFoundType(null)

    if (verifyIdType === 'aadhaar') {
      if (!isValidAadhaar12(aadhaarLoginInput)) {
        setVerifyErr('Aadhaar Number is not valid')
        return
      }
      setVerifyBusy(true)
      try {
        const res = await abdmApi.sendLoginAadhaarOtp({ aadhaar: aadhaarLoginInput.trim() })
        setVerifyTxnId(res.txnId)
        setVerifyIdHandle(res.idHandle)
        setVerifyEnrolHandoverHandle(res.enrolIdHandle)
        setVerifyMaskedAadhaar(res.maskedAadhaar)
        setVerifyMsg(res.message)
        setVerifyStage('otp')
      } catch (err) {
        setVerifyErr(extractAbdmError(err).message)
      } finally {
        setVerifyBusy(false)
      }
      return
    }

    if (verifyIdType === 'abha_number') {
      const formatted = formatAbhaDash14(abhaNumberInput)
      if (!formatted) {
        setVerifyErr('ABHA Number must be 14 digits (XX-XXXX-XXXX-XXXX).')
        return
      }
      setVerifyBusy(true)
      try {
        const res = await abdmApi.sendLoginAbhaNumberOtp({ abhaNumber: formatted, otpSystem: abhaNumberMethod })
        setVerifyTxnId(res.txnId)
        setVerifyIdHandle(res.idHandle)
        setVerifyMsg(res.message)
        setVerifyStage('otp')
      } catch (err) {
        setVerifyErr(extractAbdmError(err).message)
      } finally {
        setVerifyBusy(false)
      }
      return
    }

    if (verifyIdType === 'abha_address') {
      if (!abhaAddrInput.trim().includes('@')) {
        setVerifyErr('Please enter a valid ABHA address (for example name@sbx).')
        return
      }
      setVerifyBusy(true)
      try {
        if (!abhaAddrMethods) {
          const search = await abdmApi.searchAbhaAddress(abhaAddrInput.trim())
          const methods = search.authMethods ?? []
          setAbhaAddrMethods(methods)
          const hasAadhaar = methods.some((m) => m.toUpperCase().includes('AADHAAR'))
          const hasMobile = methods.some((m) => m.toUpperCase().includes('MOBILE'))
          if (hasAadhaar) setAbhaAddrMethod('aadhaar')
          else if (hasMobile) setAbhaAddrMethod('abdm')
          // If only 1 method supported, send OTP immediately without forcing a redundant 1-option click
          if ((hasAadhaar && !hasMobile) || (!hasAadhaar && hasMobile)) {
            const otpSys = hasAadhaar ? 'aadhaar' : 'abdm'
            const otpRes = await abdmApi.sendAbhaAddressOtp({ abhaAddress: abhaAddrInput.trim(), otpSystem: otpSys })
            setVerifyTxnId(otpRes.txnId)
            setVerifyIdHandle(otpRes.idHandle)
            setVerifyMsg(otpRes.message)
            setVerifyStage('otp')
          } else if (!methods.length) {
            setVerifyErr('No supported OTP auth method was returned for this ABHA address.')
          }
          return
        }
        const otpRes = await abdmApi.sendAbhaAddressOtp({ abhaAddress: abhaAddrInput.trim(), otpSystem: abhaAddrMethod })
        setVerifyTxnId(otpRes.txnId)
        setVerifyIdHandle(otpRes.idHandle)
        setVerifyMsg(otpRes.message)
        setVerifyStage('otp')
      } catch (err) {
        setVerifyErr(extractAbdmError(err).message)
      } finally {
        setVerifyBusy(false)
      }
      return
    }

    if (verifyIdType === 'mobile') {
      if (!isValidMobile10(findMobileInput)) {
        setVerifyErr('Please enter a valid mobile number.')
        return
      }
      setVerifyBusy(true)
      setFindAccounts(null)
      setSelectedFindAccount(null)
      try {
        const res = await abdmApi.findByMobileSearch(findMobileInput.trim())
        setFindSearchTxnId(res.txnId)
        setFindAccounts(res.accounts)
      } catch (err) {
        const info = extractAbdmError(err)
        setVerifyErr(info.message)
        if (info.notFound) setVerifyNotFoundType('mobile')
      } finally {
        setVerifyBusy(false)
      }
    }
  }

  const handleSendFindMobileOtp = async () => {
    if (!selectedFindAccount) return
    setVerifyErr(null)
    setVerifyBusy(true)
    try {
      const res = await abdmApi.findByMobileSendOtp({
        searchTxnId: findSearchTxnId,
        indexHandle: selectedFindAccount.indexHandle,
      })
      setVerifyTxnId(res.txnId)
      setVerifyIdHandle(res.idHandle)
      setVerifyMsg(res.message)
      setVerifyStage('otp')
    } catch (err) {
      setVerifyErr(extractAbdmError(err).message)
    } finally {
      setVerifyBusy(false)
    }
  }

  const handleVerifyOtpSubmit = async (otp: string) => {
    setVerifyErr(null)
    setVerifyNotFoundType(null)
    setVerifyBusy(true)
    try {
      if (verifyIdType === 'abha_address') {
        const res = await abdmApi.verifyAbhaAddressOtp({
          otpSystem: abhaAddrMethod,
          txnId: verifyTxnId,
          otp,
        })
        setConfirmedProfile(res.profile)
        setConfirmedSession(res.abdmSession)
        setConfirmedMatch(res.existingMatch)
        setConfirmedSource('login_abha_address')
        setVerifyStage('confirm')
        return
      }

      const flow =
        verifyIdType === 'aadhaar'
          ? 'aadhaar'
          : verifyIdType === 'abha_number'
            ? 'abha-number'
            : 'find-mobile'
      const authMethod = verifyIdType === 'abha_number' ? abhaNumberMethod : undefined
      const res = await abdmApi.verifyLoginOtp({ flow, authMethod, txnId: verifyTxnId, otp })

      if (res.needsAccountSelection && Array.isArray(res.accounts) && res.accounts.length > 0) {
        setTAccounts(res.accounts)
        setTSession(res.abdmSession)
        setVerifyTxnId(res.txnId)
        setVerifyStage('choose_t_account')
        return
      }

      let fullProfile: NormalizedAbhaProfile | null = res.profile ?? null
      if (res.abdmSession) {
        try {
          const profRes = await abdmApi.getProfile(res.abdmSession)
          if (profRes.profile) fullProfile = profRes.profile
        } catch {
          /* accounts[] already holds core demographic fields */
        }
      }
      if (fullProfile) {
        const match = await abdmApi.matchPatient({
          abhaNumber: fullProfile.abhaNumber,
          name: fullProfile.name,
          mobile: fullProfile.mobile,
          gender: fullProfile.gender,
          dob: fullProfile.dob,
        })
        setConfirmedProfile(fullProfile)
        setConfirmedSession(res.abdmSession)
        setConfirmedMatch(match)
        setConfirmedSource(`login_${flow}`)
        setVerifyStage('confirm')
      }
    } catch (err) {
      const info = extractAbdmError(err)
      setVerifyErr(info.message)
      if (info.notFound && verifyIdType === 'aadhaar') {
        setVerifyNotFoundType('aadhaar')
      }
    } finally {
      setVerifyBusy(false)
    }
  }

  const handleVerifyResendOtp = async (resendCount: number) => {
    setVerifyErr(null)
    if (verifyIdType === 'aadhaar') {
      const r = await abdmApi.sendLoginAadhaarOtp({ txnId: verifyTxnId, idHandle: verifyIdHandle, isResend: true, resendCount })
      setVerifyMsg(r.message)
      return
    }
    if (verifyIdType === 'abha_number') {
      const r = await abdmApi.sendLoginAbhaNumberOtp({
        otpSystem: abhaNumberMethod,
        txnId: verifyTxnId,
        idHandle: verifyIdHandle,
        isResend: true,
        resendCount,
      })
      setVerifyMsg(r.message)
      return
    }
    if (verifyIdType === 'abha_address') {
      const r = await abdmApi.sendAbhaAddressOtp({
        otpSystem: abhaAddrMethod,
        txnId: verifyTxnId,
        idHandle: verifyIdHandle,
        isResend: true,
        resendCount,
      })
      setVerifyMsg(r.message)
      return
    }
    if (verifyIdType === 'mobile') {
      const r = await abdmApi.findByMobileSendOtp({
        txnId: verifyTxnId,
        indexHandle: verifyIdHandle,
        isResend: true,
        resendCount,
      })
      setVerifyMsg(r.message)
    }
  }

  const handleTAccountSelect = async (abhaNumber: string) => {
    if (!tSession) return
    setVerifyBusy(true)
    setVerifyErr(null)
    try {
      const res = await abdmApi.verifyLoginUser({ abdmSession: tSession, abhaNumber, txnId: verifyTxnId })
      setConfirmedProfile(res.profile)
      setConfirmedSession(res.abdmSession)
      setConfirmedMatch(res.existingMatch)
      setConfirmedSource('verify_user')
      setVerifyStage('confirm')
    } catch (err) {
      setVerifyErr(extractAbdmError(err).message)
    } finally {
      setVerifyBusy(false)
    }
  }

  // Handover from Aadhaar Login ABDM-1114 -> Create ABHA without re-entering Aadhaar (VRFY_ABHA_403)
  const handoffNotFoundAadhaarToCreate = () => {
    setTab('create')
    setCreateStep('consent_aadhaar')
    setCarriedEnrolHandle(verifyEnrolHandoverHandle)
    setCarriedMaskedAadhaar(verifyMaskedAadhaar)
    setCreateErr(null)
    setCreateNotice('Continuing with your entered Aadhaar number for ABHA creation.')
  }

  // ── Create ABHA Handlers (CRT_ABHA_101..116) ──────────────────────────────
  const buildConsentPayload = (): ConsentPayload => ({
    agreedTerms,
    declarations: decls,
    workerConfirmed,
    beneficiaryConfirmed,
    language: 'en',
  })

  const startCreateSendOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateErr(null)

    if (!agreedTerms) {
      setCreateErr('Please read and accept the ABHA Terms and Conditions before proceeding.')
      return
    }
    if (decls.otherDocumentOnly) {
      setCreateErr('Document-other-than-Aadhaar enrolment is unchecked for Aadhaar OTP creation.')
      return
    }
    if (!decls.shareAadhaar || !decls.linkRecords || !decls.shareWithProviders || !decls.anonymizationUse) {
      setCreateErr('All required ABHA consent declarations must be accepted.')
      return
    }
    if (!workerConfirmed || !beneficiaryConfirmed) {
      setCreateErr('Both healthcare worker confirmation and beneficiary confirmation are required.')
      return
    }
    if (!carriedEnrolHandle && !isValidAadhaar12(aadhaarCreateInput)) {
      setCreateErr('Aadhaar Number is not valid')
      return
    }

    setCreateBusy(true)
    try {
      const res = await abdmApi.sendEnrolAadhaarOtp({
        ...(carriedEnrolHandle ? { enrolIdHandle: carriedEnrolHandle } : { aadhaar: aadhaarCreateInput.trim() }),
        consent: buildConsentPayload(),
      })
      setCreateTxnId(res.txnId)
      setCreateIdHandle(res.idHandle)
      setCreateDeliveryMsg(res.message)
      setCreateStep('aadhaar_otp')
    } catch (err) {
      setCreateErr(extractAbdmError(err).message)
    } finally {
      setCreateBusy(false)
    }
  }

  const loadAddressStep = async (txnId: string) => {
    setCreateStep('abha_address')
    try {
      const sug = await abdmApi.getEnrolSuggestions(txnId)
      setSuggestions(sug.suggestions ?? [])
    } catch {
      setSuggestions([])
    }
  }

  const handleCreateVerifyAadhaarOtp = async (otp: string) => {
    setCreateErr(null)
    if (!isValidMobile10(commsMobile)) {
      setCreateErr('Please enter a valid 10-digit communication mobile number.')
      return
    }
    setCreateBusy(true)
    try {
      const res = await abdmApi.verifyEnrolAadhaarOtp({
        txnId: createTxnId,
        otp,
        mobile: commsMobile.trim(),
        consent: buildConsentPayload(),
      })
      setConfirmedProfile(res.profile)
      setConfirmedSession(res.abdmSession)
      setConfirmedMatch(res.existingMatch)
      setConfirmedSource('create_aadhaar_otp')
      setCreateTxnId(res.txnId || createTxnId)
      if (res.isNew === false) {
        setCreateNotice(`Existing ABHA found (${res.message}) — continuing with ABHA address and profile.`)
      } else {
        setCreateNotice(res.message)
      }

      if (res.needsMobileVerification) {
        const mobOtp = await abdmApi.sendEnrolMobileOtp({ txnId: res.txnId || createTxnId, mobile: commsMobile.trim() })
        setCommsMobileTxnId(mobOtp.txnId)
        setCommsMobileHandle(mobOtp.idHandle)
        setCommsMobileMsg(mobOtp.message)
        setCreateStep('comms_mobile_otp')
        return
      }

      await loadAddressStep(res.txnId || createTxnId)
    } catch (err) {
      setCreateErr(extractAbdmError(err).message)
    } finally {
      setCreateBusy(false)
    }
  }

  const handleVerifyCommsMobileOtp = async (otp: string) => {
    setCreateErr(null)
    setCreateBusy(true)
    try {
      const r = await abdmApi.verifyEnrolMobileOtp({ txnId: commsMobileTxnId, otp })
      toast.success(r.message || 'Communication mobile verified')
      await loadAddressStep(createTxnId)
    } catch (err) {
      setCreateErr(extractAbdmError(err).message)
    } finally {
      setCreateBusy(false)
    }
  }

  const handleCreateAddressSubmit = async (addr: string, fromSuggestion = false) => {
    setCreateErr(null)
    setAddrExistsOffer(null)
    setCreateBusy(true)
    try {
      const res = await abdmApi.createAbhaAddress({
        txnId: createTxnId,
        abhaAddress: addr,
        fromSuggestion,
      })
      let latest = confirmedProfile
      if (confirmedSession) {
        try {
          const p = await abdmApi.getProfile(confirmedSession)
          if (p.profile) latest = p.profile
        } catch {
          /* fallback to merging healthIdNumber + preferredAbhaAddress */
        }
      }
      if (latest) {
        setConfirmedProfile({
          ...latest,
          abhaNumber: res.healthIdNumber || latest.abhaNumber,
          abhaAddress: res.preferredAbhaAddress || addr,
        })
      }
      toast.success(`ABHA Address set: ${res.preferredAbhaAddress}`)
      setCreateStep('confirm')
    } catch (err) {
      const info = extractAbdmError(err)
      if (info.alreadyExists) {
        setAddrExistsOffer(addr)
        setCreateErr('ABHA address already exists.')
      } else {
        setCreateErr(info.message)
      }
    } finally {
      setCreateBusy(false)
    }
  }

  // ── Read ABHA QR Handler (VRFY_ABHA_501) ──────────────────────────────────
  const handleParseQr = async (e: React.FormEvent) => {
    e.preventDefault()
    setQrErr(null)
    setQrBusy(true)
    try {
      const res = await abdmApi.parseQrPayload(qrInputText)
      const p = res.profile
      setConfirmedProfile({
        abhaNumber: p.abhaNumber,
        abhaAddress: p.abhaAddress,
        phrAddressList: p.abhaAddress ? [p.abhaAddress] : [],
        name: p.name,
        firstName: null,
        middleName: null,
        lastName: null,
        dob: p.dob,
        yearOfBirth: null,
        gender: p.gender,
        mobile: p.mobile,
        email: null,
        address: p.address,
        stateName: p.state,
        districtName: p.district,
        cityName: null,
        pincode: p.pincode,
        kycVerified: true,
        profilePhoto: null,
        status: 'ACTIVE',
      })
      setConfirmedSession(null)
      setConfirmedMatch(res.existingMatch)
      setConfirmedSource('read_abha_qr')
      setVerifyStage('confirm')
      setTab('verify')
    } catch (err) {
      setQrErr(extractAbdmError(err).message)
    } finally {
      setQrBusy(false)
    }
  }

  const defaultSuffix = config?.defaultSuffix ?? '@sbx'
  const addrRuleCheck = checkAbhaAddressRules(customAbhaAddr, defaultSuffix)
  const workerNameDisplay = config?.consent.workerName || localProfile?.full_name || localProfile?.email || 'MediCare Staff'
  const beneficiaryNameDisplay = config?.consent.beneficiaryName || localProfile?.full_name || 'Beneficiary'

  return (
    <section className="mx-auto min-h-[calc(100dvh-3rem)] max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0058b0]">
            {config?.configured ? `ABDM Milestone 1 · HIE-CM (${config.entityType})` : 'ABDM · Coming soon'}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-[#1d1d1f]">
            ABHA Verification, Creation & Scan and Share
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#6e6e73]">
            {config?.configured
              ? 'Verify or create an Ayushman Bharat Health Account before confirming patient details. Linking an ABHA is optional for care.'
              : 'ABHA verification, creation, and Scan & Share are coming soon. Linking an ABHA is optional—you can continue without one.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {config?.configured && (
            <button
              type="button"
              onClick={resetAllPatientState}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
            >
              <RotateCcw size={13} aria-hidden="true" /> New Patient / Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              resetAllPatientState()
              onDoneWithoutAbha()
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
          >
            Not now — continue without ABHA <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Currently Linked MediCare Patient Summary */}
      {localProfile?.abha_number && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1b5e20]/25 bg-[#f2fbf3] px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5 text-[#1b5e20]">
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>
              Linked ABHA: <strong className="font-mono">{localProfile.abha_number}</strong>
              {localProfile.abha_address ? <> · <span className="font-mono">{localProfile.abha_address}</span></> : null}
              {localProfile.patient_uhid ? <> · MediCare UHID <span className="font-mono">{localProfile.patient_uhid}</span></> : null}
            </span>
          </div>
          <span className="text-xs font-medium text-[#1b5e20]">{localProfile.abha_kyc_verified ? 'KYC Verified' : 'Linked'}</span>
        </div>
      )}

      {/* Top Navigation Tabs */}
      {config?.configured && (
      <div className="mt-6 flex flex-wrap gap-2 border-b border-[#d2d2d7] pb-3" role="tablist" aria-label="ABHA M1 modes">
        {[
          { id: 'verify' as WorkspaceTab, icon: Search, label: 'Verify / Find ABHA' },
          { id: 'create' as WorkspaceTab, icon: UserPlus, label: 'Create ABHA (Aadhaar OTP)' },
          { id: 'scan_share' as WorkspaceTab, icon: QrCode, label: 'Scan & Share Counter' },
          { id: 'read_qr' as WorkspaceTab, icon: ScanLine, label: 'Read ABHA Card QR' },
        ].map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition ${
              tab === id
                ? 'bg-[#1d1d1f] text-white'
                : 'border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]'
            }`}
          >
            <Icon size={15} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      )}

      {/* ── TAB 1: VERIFY / FIND ABHA ── */}
      {config?.configured && tab === 'verify' && (
        <div className="mt-6 space-y-5">
          {verifyStage === 'identify' && (
            <form onSubmit={startVerifySubmit} noValidate className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">Step 1: Which identifier does the patient have?</h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-4">
                  {[
                    { id: 'aadhaar' as VerifyIdentifier, title: 'Aadhaar Number', sub: '12 digits · OTP check' },
                    { id: 'abha_number' as VerifyIdentifier, title: 'ABHA Number', sub: '14 digits · Aadhaar/Mobile OTP' },
                    { id: 'abha_address' as VerifyIdentifier, title: 'ABHA Address', sub: 'name@sbx · PHR lookup' },
                    { id: 'mobile' as VerifyIdentifier, title: 'Mobile Number', sub: 'Find forgotten ABHA (free)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVerifyIdType(opt.id)
                        setVerifyErr(null)
                        setVerifyNotFoundType(null)
                        setFindAccounts(null)
                        setSelectedFindAccount(null)
                        setAbhaAddrMethods(null)
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        verifyIdType === opt.id
                          ? 'border-[#0071e3] bg-[#f4f8fe] ring-2 ring-[#0071e3]/20'
                          : 'border-[#d2d2d7] bg-white hover:bg-[#f5f5f7]'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[#1d1d1f]">{opt.title}</p>
                      <p className="mt-0.5 text-xs text-[#6e6e73]">{opt.sub}</p>
                    </button>
                  ))}
                </div>
              </div>

              {verifyIdType === 'aadhaar' && (
                <div>
                  <label htmlFor="v-aadhaar" className="block text-sm font-medium text-[#1d1d1f]">12-digit Aadhaar Number</label>
                  <div className="relative mt-1.5">
                    <input
                      id="v-aadhaar"
                      type={showAadhaarLogin ? 'text' : 'password'}
                      inputMode="numeric"
                      value={aadhaarLoginInput}
                      onChange={(e) => { setVerifyErr(null); setAadhaarLoginInput(e.target.value) }}
                      placeholder="Enter 12-digit Aadhaar number"
                      className="w-full rounded-xl border border-[#d2d2d7] px-3.5 py-2.5 pr-11 text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAadhaarLogin((s) => !s)}
                      aria-label={showAadhaarLogin ? 'Hide Aadhaar digits' : 'Show Aadhaar digits'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6e6e73] hover:text-[#1d1d1f]"
                    >
                      {showAadhaarLogin ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              )}

              {verifyIdType === 'abha_number' && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="v-abha-num" className="block text-sm font-medium text-[#1d1d1f]">14-digit ABHA Number</label>
                    <input
                      id="v-abha-num"
                      type="text"
                      value={abhaNumberInput}
                      onChange={(e) => { setVerifyErr(null); setAbhaNumberInput(e.target.value) }}
                      placeholder="XX-XXXX-XXXX-XXXX"
                      className="mt-1.5 w-full rounded-xl border border-[#d2d2d7] px-3.5 py-2.5 font-mono text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[#1d1d1f]">Step 2: How would the patient like to verify?</p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#d2d2d7] px-3.5 py-2 text-sm">
                        <input
                          type="radio"
                          name="abhaNumMethod"
                          checked={abhaNumberMethod === 'aadhaar'}
                          onChange={() => setAbhaNumberMethod('aadhaar')}
                        />
                        Aadhaar OTP
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#d2d2d7] px-3.5 py-2 text-sm">
                        <input
                          type="radio"
                          name="abhaNumMethod"
                          checked={abhaNumberMethod === 'abdm'}
                          onChange={() => setAbhaNumberMethod('abdm')}
                        />
                        ABHA-linked Mobile OTP
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {verifyIdType === 'abha_address' && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="v-abha-addr" className="block text-sm font-medium text-[#1d1d1f]">ABHA Address</label>
                    <input
                      id="v-abha-addr"
                      type="text"
                      value={abhaAddrInput}
                      onChange={(e) => {
                        setVerifyErr(null)
                        setAbhaAddrMethods(null)
                        setAbhaAddrInput(e.target.value)
                      }}
                      placeholder={`example${defaultSuffix}`}
                      className="mt-1.5 w-full rounded-xl border border-[#d2d2d7] px-3.5 py-2.5 font-mono text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                    />
                  </div>

                  {abhaAddrMethods && abhaAddrMethods.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-[#1d1d1f]">Verification methods supported by this ABHA address:</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {abhaAddrMethods.some((m) => m.toUpperCase().includes('AADHAAR')) && (
                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#d2d2d7] px-3.5 py-2 text-sm">
                            <input
                              type="radio"
                              name="abhaAddrMethod"
                              checked={abhaAddrMethod === 'aadhaar'}
                              onChange={() => setAbhaAddrMethod('aadhaar')}
                            />
                            Aadhaar OTP
                          </label>
                        )}
                        {abhaAddrMethods.some((m) => m.toUpperCase().includes('MOBILE')) && (
                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#d2d2d7] px-3.5 py-2 text-sm">
                            <input
                              type="radio"
                              name="abhaAddrMethod"
                              checked={abhaAddrMethod === 'abdm'}
                              onChange={() => setAbhaAddrMethod('abdm')}
                            />
                            Mobile OTP
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {verifyIdType === 'mobile' && (
                <div>
                  <label htmlFor="v-mobile" className="block text-sm font-medium text-[#1d1d1f]">
                    10-digit Communication Mobile Number
                  </label>
                  <input
                    id="v-mobile"
                    type="tel"
                    value={findMobileInput}
                    onChange={(e) => { setVerifyErr(null); setVerifyNotFoundType(null); setFindMobileInput(e.target.value) }}
                    placeholder="Enter 10-digit mobile number"
                    className="mt-1.5 w-full rounded-xl border border-[#d2d2d7] px-3.5 py-2.5 text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                  />
                  <p className="mt-1 text-xs text-[#6e6e73]">Searches linked ABHA profiles first before sending any OTP.</p>
                </div>
              )}

              {verifyErr && (
                <div role="alert" className="rounded-xl border border-[#b3261e]/30 bg-[#fff8f7] p-3.5 text-sm text-[#b3261e] space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <span>{verifyErr}</span>
                  </div>
                  {verifyNotFoundType === 'mobile' && (
                    <button
                      type="button"
                      onClick={() => setTab('create')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 py-1.5 text-xs font-medium text-white"
                    >
                      <UserPlus size={13} /> Create a new ABHA
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={verifyBusy}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0071e3] px-5 text-sm font-medium text-white hover:bg-[#0077ed] disabled:opacity-50"
                >
                  {verifyBusy && <Loader2 size={15} className="animate-spin" />}
                  {verifyIdType === 'mobile'
                    ? 'Search Linked ABHAs'
                    : verifyIdType === 'abha_address' && !abhaAddrMethods
                      ? 'Check Login Methods'
                      : 'Send OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('create')}
                  className="text-xs font-medium text-[#0058b0] hover:underline"
                >
                  Patient has no ABHA? Create ABHA via Aadhaar OTP
                </button>
              </div>

              {/* Account list returned by Find ABHA by Mobile (VRFY_ABHA_302, 304) */}
              {findAccounts && findAccounts.length > 0 && (
                <div className="border-t border-[#f0f0f3] pt-4 space-y-3">
                  <h3 className="text-sm font-semibold text-[#1d1d1f]">
                    Select the ABHA profile on this mobile ({findAccounts.length} found):
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {findAccounts.map((acc) => {
                      const active = selectedFindAccount?.index === acc.index
                      return (
                        <button
                          key={acc.index}
                          type="button"
                          onClick={() => setSelectedFindAccount(acc)}
                          className={`rounded-xl border p-3.5 text-left transition ${
                            active ? 'border-[#0071e3] bg-[#f4f8fe] ring-2 ring-[#0071e3]/20' : 'border-[#d2d2d7] hover:bg-[#f5f5f7]'
                          }`}
                        >
                          <p className="text-sm font-semibold text-[#1d1d1f]">{acc.name || 'ABHA Holder'}</p>
                          <p className="mt-0.5 font-mono text-xs text-[#6e6e73]">{acc.abhaNumber || 'ABHA Number masked'}</p>
                          {acc.preferredAbhaAddress && (
                            <p className="mt-0.5 font-mono text-xs text-[#0058b0]">{acc.preferredAbhaAddress}</p>
                          )}
                        </button>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={!selectedFindAccount || verifyBusy}
                    onClick={handleSendFindMobileOtp}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#1d1d1f] px-5 text-sm font-medium text-white disabled:opacity-40"
                  >
                    {verifyBusy && <Loader2 size={14} className="animate-spin" />}
                    Send OTP to selected ABHA
                  </button>
                </div>
              )}
            </form>
          )}

          {verifyStage === 'otp' && (
            <div className="space-y-3">
              <AbhaOtpBox
                title="Verify One-Time Password"
                deliveryMessage={verifyMsg}
                txnId={verifyTxnId}
                busy={verifyBusy}
                error={verifyErr}
                onSubmitOtp={handleVerifyOtpSubmit}
                onResendOtp={handleVerifyResendOtp}
                onBack={() => { setVerifyStage('identify'); setVerifyErr(null); setVerifyNotFoundType(null) }}
              />
              {verifyNotFoundType === 'aadhaar' && (
                <div className="rounded-2xl border border-[#0071e3]/35 bg-[#f4f8fe] p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[#1d1d1f]">
                    No ABHA is registered with this Aadhaar number ({verifyMaskedAadhaar || 'XXXX'}). You can create one now without re-entering the Aadhaar number.
                  </p>
                  <button
                    type="button"
                    onClick={handoffNotFoundAadhaarToCreate}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0071e3] px-5 text-sm font-medium text-white hover:bg-[#0077ed]"
                  >
                    <UserPlus size={15} /> Create ABHA with this Aadhaar
                  </button>
                </div>
              )}
            </div>
          )}

          {verifyStage === 'choose_t_account' && (
            <div className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-4">
              <h3 className="text-base font-semibold text-[#1d1d1f]">Choose ABHA Account to Open</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {tAccounts.map((acc) => (
                  <button
                    key={acc.abhaNumber ?? acc.name}
                    type="button"
                    disabled={verifyBusy || !acc.abhaNumber}
                    onClick={() => acc.abhaNumber && handleTAccountSelect(acc.abhaNumber)}
                    className="rounded-xl border border-[#d2d2d7] p-4 text-left hover:border-[#0071e3] hover:bg-[#f4f8fe]"
                  >
                    <p className="font-semibold text-[#1d1d1f]">{acc.name || 'ABHA Holder'}</p>
                    <p className="font-mono text-xs text-[#6e6e73]">{acc.abhaNumber}</p>
                    {acc.abhaAddress && <p className="font-mono text-xs text-[#0058b0]">{acc.abhaAddress}</p>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {verifyStage === 'confirm' && confirmedProfile && (
            <AbhaConfirmationCard
              profile={confirmedProfile}
              abdmSession={confirmedSession}
              localUser={localProfile}
              existingMatch={confirmedMatch}
              source={confirmedSource}
              onProfileUpdated={(p) => setConfirmedProfile(p)}
              onLinked={async (u) => {
                await refreshAuthProfile().catch(() => undefined)
                onProfileLinked?.(u)
              }}
              onSkip={() => {
                resetAllPatientState()
                onDoneWithoutAbha()
              }}
            />
          )}
        </div>
      )}

      {/* ── TAB 2: CREATE ABHA BY AADHAAR OTP (CRT_ABHA_101..116) ── */}
      {config?.configured && tab === 'create' && (
        <div className="mt-6 space-y-5">
          {createNotice && (
            <div className="rounded-2xl border border-[#0071e3]/25 bg-[#f4f8fe] px-4 py-3 text-sm text-[#0058b0]">
              {createNotice}
            </div>
          )}

          {createStep === 'consent_aadhaar' && (
            <form onSubmit={startCreateSendOtp} noValidate className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">
                  Terms and Conditions (ABHA Enrolment v{config?.consent.version ?? '1.4'})
                </h2>
                <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-[#d2d2d7] bg-[#f9f9fb] p-3.5 text-xs leading-5 text-[#1d1d1f]">
                  {config?.consent.termsAndConditions}
                </div>
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#1d1d1f]">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => { setCreateErr(null); setAgreedTerms(e.target.checked) }}
                    className="h-4 w-4 rounded border-[#d2d2d7]"
                  />
                  I agree to the ABHA Terms and Conditions above.
                </label>
              </div>

              <div className="border-t border-[#f0f0f3] pt-4 space-y-3">
                <p className="text-sm font-semibold text-[#1d1d1f]">I hereby declare that:</p>
                {(config?.consent.declarations ?? []).map((decl) => {
                  const checked = decls[decl.id]
                  return (
                    <label key={decl.id} className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-[#1d1d1f]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setCreateErr(null)
                          setDecls((d) => ({ ...d, [decl.id]: e.target.checked }))
                        }}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#d2d2d7]"
                      />
                      <span>{decl.text}</span>
                    </label>
                  )
                })}

                <div className="ml-4 space-y-2 border-l-2 border-[#d2d2d7] pl-3 pt-1">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-[#1d1d1f]">
                    <input
                      type="checkbox"
                      checked={workerConfirmed}
                      onChange={(e) => { setCreateErr(null); setWorkerConfirmed(e.target.checked) }}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#d2d2d7]"
                    />
                    <span>
                      I, <strong>{workerNameDisplay}</strong>, confirm that I have duly informed and explained the beneficiary of the contents of consent for aforementioned purposes.
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-[#1d1d1f]">
                    <input
                      type="checkbox"
                      checked={beneficiaryConfirmed}
                      onChange={(e) => { setCreateErr(null); setBeneficiaryConfirmed(e.target.checked) }}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#d2d2d7]"
                    />
                    <span>
                      I, <strong>{beneficiaryNameDisplay}</strong>, have been explained about the consent as stated above and hereby provide my consent for the aforementioned purposes.
                    </span>
                  </label>
                </div>
              </div>

              <div className="border-t border-[#f0f0f3] pt-4">
                {carriedEnrolHandle ? (
                  <div className="flex items-center justify-between rounded-xl border border-[#d2d2d7] bg-[#f9f9fb] px-3.5 py-2.5 text-sm">
                    <span>Using Aadhaar from previous check: <strong className="font-mono">{carriedMaskedAadhaar || 'XXXXXXXX'}</strong></span>
                    <button
                      type="button"
                      onClick={() => { setCarriedEnrolHandle(null); setCarriedMaskedAadhaar(null) }}
                      className="text-xs font-medium text-[#0058b0] hover:underline"
                    >
                      Use another Aadhaar
                    </button>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="c-aadhaar" className="block text-sm font-medium text-[#1d1d1f]">
                      12-digit Aadhaar Number
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="c-aadhaar"
                        type={showAadhaarCreate ? 'text' : 'password'}
                        inputMode="numeric"
                        value={aadhaarCreateInput}
                        onChange={(e) => { setCreateErr(null); setAadhaarCreateInput(e.target.value) }}
                        placeholder="Enter 12-digit Aadhaar number"
                        className="w-full rounded-xl border border-[#d2d2d7] px-3.5 py-2.5 pr-11 text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAadhaarCreate((s) => !s)}
                        aria-label={showAadhaarCreate ? 'Hide Aadhaar digits' : 'Show Aadhaar digits'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6e6e73] hover:text-[#1d1d1f]"
                      >
                        {showAadhaarCreate ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {createErr && (
                <p role="alert" className="rounded-xl border border-[#b3261e]/30 bg-[#fff8f7] px-3.5 py-2.5 text-sm text-[#b3261e]">
                  {createErr}
                </p>
              )}

              <button
                type="submit"
                disabled={createBusy}
                className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0071e3] px-5 text-sm font-medium text-white hover:bg-[#0077ed] disabled:opacity-50"
              >
                {createBusy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
                Agree & Send Aadhaar OTP
              </button>
            </form>
          )}

          {createStep === 'aadhaar_otp' && (
            <AbhaOtpBox
              title="Verify Aadhaar OTP & Enter Communication Mobile"
              deliveryMessage={createDeliveryMsg}
              txnId={createTxnId}
              busy={createBusy}
              error={createErr}
              canSubmitExtra={isValidMobile10(commsMobile)}
              onSubmitOtp={handleCreateVerifyAadhaarOtp}
              onResendOtp={async (resendCount) => {
                const r = await abdmApi.sendEnrolAadhaarOtp({
                  txnId: createTxnId,
                  idHandle: createIdHandle,
                  isResend: true,
                  resendCount,
                })
                setCreateDeliveryMsg(r.message)
              }}
              onBack={() => { setCreateStep('consent_aadhaar'); setCreateErr(null) }}
              extraFields={(
                <div>
                  <label htmlFor="c-comms-mobile" className="block text-sm font-medium text-[#1d1d1f]">
                    Communication Mobile Number (10 digits)
                  </label>
                  <input
                    id="c-comms-mobile"
                    type="tel"
                    maxLength={10}
                    value={commsMobile}
                    onChange={(e) => { setCreateErr(null); setCommsMobile(e.target.value.replace(/\D/g, '').slice(0, 10)) }}
                    placeholder="Enter 10-digit communication mobile"
                    className="mt-1.5 w-full rounded-xl border border-[#d2d2d7] px-3.5 py-2.5 text-sm text-[#1d1d1f] outline-none focus:border-[#0071e3]"
                  />
                  <p className="mt-1 text-xs text-[#6e6e73]">
                    If this matches your Aadhaar-linked mobile, ABHA proceeds directly without a second OTP.
                  </p>
                </div>
              )}
            />
          )}

          {createStep === 'comms_mobile_otp' && (
            <AbhaOtpBox
              title="Verify Communication Mobile Number"
              deliveryMessage={commsMobileMsg}
              txnId={commsMobileTxnId}
              busy={createBusy}
              error={createErr}
              onSubmitOtp={handleVerifyCommsMobileOtp}
              onResendOtp={async (resendCount) => {
                const r = await abdmApi.sendEnrolMobileOtp({
                  txnId: createTxnId,
                  idHandle: commsMobileHandle,
                  isResend: true,
                  resendCount,
                })
                setCommsMobileMsg(r.message)
              }}
            />
          )}

          {createStep === 'abha_address' && (
            <div className="rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-[#1d1d1f]">Choose Your ABHA Address</h3>
                <p className="mt-1 text-xs text-[#6e6e73]">
                  Pick a suggested ABHA address or create a custom handle ending in <code className="font-mono">{defaultSuffix}</code>.
                </p>
              </div>

              {suggestions.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[#1d1d1f]">Suggestions from ABDM:</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={createBusy}
                        onClick={() => void handleCreateAddressSubmit(s, true)}
                        className="rounded-full border border-[#d2d2d7] bg-[#f9f9fb] px-3.5 py-1.5 font-mono text-xs font-medium text-[#0058b0] hover:border-[#0071e3] hover:bg-[#f4f8fe]"
                      >
                        {s.includes('@') ? s : `${s}${defaultSuffix}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-4 border-t border-[#f0f0f3] pt-4 sm:grid-cols-[1.2fr_1fr]">
                <div className="space-y-3">
                  <label htmlFor="c-abha-addr" className="block text-sm font-medium text-[#1d1d1f]">
                    Custom ABHA Address
                  </label>
                  <div className="flex items-center rounded-xl border border-[#d2d2d7] bg-white px-3 focus-within:border-[#0071e3]">
                    <input
                      id="c-abha-addr"
                      type="text"
                      value={customAbhaAddr}
                      onChange={(e) => {
                        setCreateErr(null)
                        setAddrExistsOffer(null)
                        setCustomAbhaAddr(e.target.value)
                      }}
                      placeholder={`your.name${defaultSuffix}`}
                      className="w-full py-2.5 font-mono text-sm text-[#1d1d1f] outline-none"
                    />
                    {!customAbhaAddr.includes('@') && (
                      <span className="shrink-0 font-mono text-sm text-[#6e6e73]">{defaultSuffix}</span>
                    )}
                  </div>

                  {createErr && (
                    <div role="alert" className="rounded-xl border border-[#b3261e]/30 bg-[#fff8f7] p-3 text-sm text-[#b3261e] space-y-2">
                      <p>{createErr}</p>
                      {addrExistsOffer && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (confirmedProfile) {
                                setConfirmedProfile({
                                  ...confirmedProfile,
                                  abhaAddress: checkAbhaAddressRules(addrExistsOffer, defaultSuffix).full,
                                })
                              }
                              setCreateStep('confirm')
                            }}
                            className="rounded-full bg-[#1d1d1f] px-3.5 py-1 text-xs font-medium text-white"
                          >
                            Proceed with existing address
                          </button>
                          <button
                            type="button"
                            onClick={() => { setAddrExistsOffer(null); setCustomAbhaAddr(''); setCreateErr(null) }}
                            className="rounded-full border border-[#d2d2d7] bg-white px-3.5 py-1 text-xs font-medium text-[#1d1d1f]"
                          >
                            Create a new one
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={createBusy || !addrRuleCheck.valid}
                      onClick={() => void handleCreateAddressSubmit(customAbhaAddr, false)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0071e3] px-5 text-sm font-medium text-white disabled:opacity-40"
                    >
                      {createBusy && <Loader2 size={14} className="animate-spin" />}
                      Set Custom ABHA Address
                    </button>
                    {confirmedProfile?.abhaAddress && (
                      <button
                        type="button"
                        onClick={() => setCreateStep('confirm')}
                        className="min-h-10 rounded-full border border-[#d2d2d7] px-4 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        Keep {confirmedProfile.abhaAddress} & Continue
                      </button>
                    )}
                  </div>
                </div>

                {/* Live green/red rules box (CRT_ABHA_112) */}
                <div className="rounded-xl border border-[#d2d2d7] bg-[#f9f9fb] p-3.5 text-xs space-y-2">
                  <p className="font-semibold text-[#1d1d1f]">ABHA Address Rules</p>
                  {[
                    { ok: addrRuleCheck.lengthOk, label: 'length 8 to 18, including @sbx or @abdm' },
                    { ok: addrRuleCheck.charsOk && addrRuleCheck.notMobileOrLeadingDigit, label: 'letters, digits, or both (cannot start with digit or be a mobile number)' },
                    { ok: addrRuleCheck.dotsAndUnderscoresOk, label: 'at most one dot and at most one underscore, neither first nor last' },
                  ].map((r) => (
                    <p key={r.label} className={`flex items-start gap-1.5 font-medium ${r.ok ? 'text-[#1b5e20]' : 'text-[#b3261e]'}`}>
                      <Check size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{r.label}</span>
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {createStep === 'confirm' && confirmedProfile && (
            <AbhaConfirmationCard
              profile={confirmedProfile}
              abdmSession={confirmedSession}
              localUser={localProfile}
              existingMatch={confirmedMatch}
              source={confirmedSource}
              onProfileUpdated={(p) => setConfirmedProfile(p)}
              onLinked={async (u) => {
                await refreshAuthProfile().catch(() => undefined)
                onProfileLinked?.(u)
              }}
              onSkip={() => {
                resetAllPatientState()
                onDoneWithoutAbha()
              }}
            />
          )}
        </div>
      )}

      {/* ── TAB 3: SCAN & SHARE COUNTER ── */}
      {config?.configured && tab === 'scan_share' && (
        <div className="mt-6">
          <ScanAndSharePanel />
        </div>
      )}

      {/* ── TAB 4: READ ABHA CARD QR (VRFY_ABHA_501) ── */}
      {config?.configured && tab === 'read_qr' && (
        <form onSubmit={handleParseQr} className="mt-6 rounded-2xl border border-[#d2d2d7] bg-white p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1d1d1f]">Read ABHA Card QR Payload</h2>
              <p className="mt-1 text-xs text-[#6e6e73]">
                Scan or paste the JSON payload embedded inside a patient’s ABHA QR code to pre-fill MediCare’s registration confirmation form without typing.
              </p>
            </div>
            <CreditCard size={20} className="shrink-0 text-[#0058b0]" aria-hidden="true" />
          </div>
          <textarea
            rows={5}
            value={qrInputText}
            onChange={(e) => { setQrErr(null); setQrInputText(e.target.value) }}
            placeholder='{"hidn":"12-3456-7890-1234","hid":"name@sbx","name":"...","gender":"M","dob":"01-01-1990","mobile":"9876543210"}'
            className="w-full rounded-xl border border-[#d2d2d7] p-3 font-mono text-xs text-[#1d1d1f] outline-none focus:border-[#0071e3]"
          />
          {qrErr && <p role="alert" className="text-xs text-[#b3261e]">{qrErr}</p>}
          <button
            type="submit"
            disabled={qrBusy || !qrInputText.trim()}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0071e3] px-5 text-sm font-medium text-white disabled:opacity-40"
          >
            {qrBusy && <Loader2 size={14} className="animate-spin" />} Populate Registration Form
          </button>
        </form>
      )}
      {!config?.configured && (
        <div role="status" aria-live="polite" className="mt-6 rounded-2xl border border-[#d2d2d7] bg-white p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f5f5f7] text-[#0058b0]">
              <CreditCard size={21} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-[#1d1d1f]">
                {configErr ? 'ABHA services are temporarily unavailable' : config ? 'Coming soon' : 'Checking availability'}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6e6e73]">
                {configErr
                  ? 'We could not check ABHA availability right now. You can continue using MediCare without linking an ABHA.'
                  : config
                    ? 'ABHA verification, account creation, and Scan & Share will be available here soon. You can continue using MediCare without linking an ABHA.'
                    : 'Checking whether ABHA services are ready. You can continue without linking an ABHA.'}
              </p>
              {configErr && <p role="alert" className="mt-3 text-xs text-[#b3261e]">{configErr}</p>}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
