import { apiClient } from './api'
import type { UserProfile } from './types'

export interface ConsentDeclaration {
  id: 'shareAadhaar' | 'otherDocumentOnly' | 'linkRecords' | 'shareWithProviders' | 'anonymizationUse'
  defaultChecked: boolean
  requiredForAadhaar: boolean
  text: string
}

export interface AbdmM1Config {
  configured: boolean
  entityType: 'private' | 'government'
  cmId: string
  phrWebUrl: string
  hipId: string | null
  benefitName: string | null
  defaultSuffix: '@sbx' | '@abdm'
  consent: {
    code: string
    version: string
    termsAndConditions: string
    declarations: ConsentDeclaration[]
    workerName: string
    beneficiaryName: string
  }
}

export interface NormalizedAbhaProfile {
  abhaNumber: string | null
  abhaAddress: string | null
  phrAddressList: string[]
  name: string | null
  firstName: string | null
  middleName: string | null
  lastName: string | null
  dob: string | null
  yearOfBirth: number | null
  gender: 'female' | 'male' | 'other' | null
  mobile: string | null
  email: string | null
  address: string | null
  stateName: string | null
  districtName: string | null
  cityName: string | null
  pincode: string | null
  kycVerified: boolean
  profilePhoto: string | null
  status: string | null
}

export interface ExistingPatientSummary {
  id: string
  patient_uhid: string | null
  full_name: string | null
  phone: string | null
  date_of_birth: string | null
  gender: string | null
  abha_number: string | null
  abha_address: string | null
}

export interface PatientMatchResult {
  status: 'already_linked_to_current' | 'conflict_other_patient' | 'demographic_match' | 'no_match'
  message: string | null
  existingRecord: ExistingPatientSummary | null
}

export interface ConsentPayload {
  agreedTerms: boolean
  declarations: {
    shareAadhaar: boolean
    otherDocumentOnly: boolean
    linkRecords: boolean
    shareWithProviders: boolean
    anonymizationUse: boolean
  }
  workerConfirmed: boolean
  beneficiaryConfirmed: boolean
  language?: string
}

export interface MobileSearchAccount {
  index: string
  abhaNumber: string | null
  preferredAbhaAddress: string | null
  name: string | null
  gender: string | null
  status: string | null
  kycVerified: boolean
  indexHandle: string
}

export interface ShareQueueEvent {
  id: string
  request_id: string
  hip_id: string | null
  counter_id: string
  abha_number: string | null
  abha_address: string
  patient_name: string | null
  patient_phone: string | null
  patient_gender: string | null
  patient_yob: number | null
  matched_user_id: string | null
  candidate_user_id: string | null
  matched_uhid?: string | null
  matched_name?: string | null
  matched_abha_address?: string | null
  candidate_uhid?: string | null
  candidate_name?: string | null
  candidate_phone?: string | null
  candidate_abha_number?: string | null
  match_status: 'new_registered' | 'matched_existing' | 'updated_address' | 'reused_queue' | 'needs_confirmation'
  queue_status: 'active' | 'closed'
  token_number: string
  token_expires_at: string
  on_share_status: 'pending' | 'sent' | 'failed'
  on_share_http_status: number | null
  shared_profile: Record<string, unknown>
  scan_count: number
  created_at: string
  updated_at: string
}

export function isValidAadhaar12(raw: string): boolean {
  const t = raw.trim()
  if (!/^[\d\s-]+$/.test(t)) return false
  return /^\d{12}$/.test(t.replace(/[\s-]/g, ''))
}

export function isValidMobile10(raw: string): boolean {
  return /^\d{10}$/.test(raw.trim())
}

export function formatAbhaDash14(raw: string): string | null {
  const t = raw.trim()
  if (!/^[\d\s-]+$/.test(t)) return null
  const d = t.replace(/[\s-]/g, '')
  if (!/^\d{14}$/.test(d)) return null
  return `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6, 10)}-${d.slice(10, 14)}`
}

export function checkAbhaAddressRules(raw: string, defaultSuffix: '@sbx' | '@abdm' = '@sbx') {
  const trimmed = raw.trim()
  const m = trimmed.match(/^(.*?)(@(?:sbx|abdm))?$/i)
  const local = (m?.[1] ?? trimmed).trim()
  const suffix = (m?.[2]?.toLowerCase() === '@abdm' ? '@abdm' : m?.[2]?.toLowerCase() === '@sbx' ? '@sbx' : defaultSuffix) as '@sbx' | '@abdm'
  const full = `${local}${suffix}`

  const lengthOk = full.length >= 8 && full.length <= 18
  const charsOk = local.length > 0 && !local.includes('@') && /^[A-Za-z0-9._]+$/.test(local)
  const dots = (local.match(/\./g) ?? []).length
  const underscores = (local.match(/_/g) ?? []).length
  const dotsAndUnderscoresOk = dots <= 1 && underscores <= 1 && !/^[._]|[._]$/.test(local)
  const notMobileOrLeadingDigit = !/^\d{10}$/.test(local) && !/^\d/.test(local)

  return {
    local,
    suffix,
    full,
    lengthOk,
    charsOk,
    dotsAndUnderscoresOk,
    notMobileOrLeadingDigit,
    valid: lengthOk && charsOk && dotsAndUnderscoresOk && notMobileOrLeadingDigit,
  }
}

export function extractAbdmError(err: unknown): {
  message: string
  code: string | null
  requestId: string | null
  notFound: boolean
  alreadyExists: boolean
} {
  const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data
  if (data && typeof data === 'object') {
    const detail = typeof data.detail === 'string' ? data.detail : null
    return {
      message: detail || 'Request failed. Please check the details and try again.',
      code: typeof data.abdmCode === 'string' ? data.abdmCode : typeof data.code === 'string' ? data.code : null,
      requestId: typeof data.requestId === 'string' ? data.requestId : null,
      notFound: data.notFound === true,
      alreadyExists: data.alreadyExists === true,
    }
  }
  const fallback = err instanceof Error ? err.message : 'Network error'
  return { message: fallback, code: null, requestId: null, notFound: false, alreadyExists: false }
}

export const abdmApi = {
  getConfig: async (): Promise<AbdmM1Config> => (await apiClient.get('/api/v1/abdm/m1/config')).data,

  // Create ABHA by Aadhaar OTP
  sendEnrolAadhaarOtp: async (payload: {
    aadhaar?: string
    enrolIdHandle?: string
    txnId?: string
    idHandle?: string
    isResend?: boolean
    resendCount?: number
    consent?: ConsentPayload
  }) => (await apiClient.post('/api/v1/abdm/m1/enrol/aadhaar/otp', payload)).data,

  verifyEnrolAadhaarOtp: async (payload: {
    txnId: string
    otp: string
    mobile: string
    consent: ConsentPayload
  }) => (await apiClient.post('/api/v1/abdm/m1/enrol/aadhaar/verify', payload)).data,

  sendEnrolMobileOtp: async (payload: {
    txnId: string
    mobile?: string
    idHandle?: string
    isResend?: boolean
    resendCount?: number
  }) => (await apiClient.post('/api/v1/abdm/m1/enrol/mobile/otp', payload)).data,

  verifyEnrolMobileOtp: async (payload: { txnId: string; otp: string }) =>
    (await apiClient.post('/api/v1/abdm/m1/enrol/mobile/verify', payload)).data,

  getEnrolSuggestions: async (txnId: string): Promise<{ txnId: string; suggestions: string[] }> =>
    (await apiClient.get('/api/v1/abdm/m1/enrol/suggestions', { params: { txnId } })).data,

  createAbhaAddress: async (payload: { txnId: string; abhaAddress: string; fromSuggestion?: boolean }) =>
    (await apiClient.post('/api/v1/abdm/m1/enrol/abha-address', payload)).data,

  // Verify / Login flows
  sendLoginAadhaarOtp: async (payload: {
    aadhaar?: string
    txnId?: string
    idHandle?: string
    isResend?: boolean
    resendCount?: number
  }) => (await apiClient.post('/api/v1/abdm/m1/login/aadhaar/otp', payload)).data,

  sendLoginAbhaNumberOtp: async (payload: {
    abhaNumber?: string
    otpSystem: 'aadhaar' | 'abdm'
    txnId?: string
    idHandle?: string
    isResend?: boolean
    resendCount?: number
  }) => (await apiClient.post('/api/v1/abdm/m1/login/abha-number/otp', payload)).data,

  findByMobileSearch: async (mobile: string): Promise<{ txnId: string; accounts: MobileSearchAccount[] }> =>
    (await apiClient.post('/api/v1/abdm/m1/find-mobile/search', { mobile })).data,

  findByMobileSendOtp: async (payload: {
    searchTxnId?: string
    indexHandle?: string
    txnId?: string
    isResend?: boolean
    resendCount?: number
  }) => (await apiClient.post('/api/v1/abdm/m1/find-mobile/otp', payload)).data,

  verifyLoginOtp: async (payload: {
    flow: 'aadhaar' | 'abha-number' | 'find-mobile'
    authMethod?: 'aadhaar' | 'abdm'
    txnId: string
    otp: string
  }) => (await apiClient.post('/api/v1/abdm/m1/login/verify', payload)).data,

  verifyLoginUser: async (payload: { abdmSession: string; abhaNumber: string; txnId: string }) =>
    (await apiClient.post('/api/v1/abdm/m1/login/verify-user', payload)).data,

  searchAbhaAddress: async (abhaAddress: string): Promise<{ abhaAddress: string; authMethods: string[] }> =>
    (await apiClient.post('/api/v1/abdm/m1/login/abha-address/search', { abhaAddress })).data,

  sendAbhaAddressOtp: async (payload: {
    abhaAddress?: string
    otpSystem: 'aadhaar' | 'abdm'
    txnId?: string
    idHandle?: string
    isResend?: boolean
    resendCount?: number
  }) => (await apiClient.post('/api/v1/abdm/m1/login/abha-address/otp', payload)).data,

  verifyAbhaAddressOtp: async (payload: { otpSystem: 'aadhaar' | 'abdm'; txnId: string; otp: string }) =>
    (await apiClient.post('/api/v1/abdm/m1/login/abha-address/verify', payload)).data,

  // Profile, Card, QR, Mobile update
  getProfile: async (abdmSession: string) =>
    (await apiClient.post('/api/v1/abdm/m1/profile', { abdmSession })).data,

  getCard: async (abdmSession: string, download = false): Promise<{ contentType: string; base64?: string; json?: Record<string, unknown> }> =>
    (await apiClient.post('/api/v1/abdm/m1/profile/card', { abdmSession, download })).data,

  getQr: async (abdmSession: string): Promise<{ contentType: string; base64?: string; json?: Record<string, unknown> }> =>
    (await apiClient.post('/api/v1/abdm/m1/profile/qr', { abdmSession })).data,

  sendUpdateMobileOtp: async (payload: {
    abdmSession: string
    mobile?: string
    idHandle?: string
    txnId?: string
    isResend?: boolean
    resendCount?: number
  }) => (await apiClient.post('/api/v1/abdm/m1/profile/mobile/otp', payload)).data,

  verifyUpdateMobileOtp: async (payload: { abdmSession: string; txnId: string; otp: string }) =>
    (await apiClient.post('/api/v1/abdm/m1/profile/mobile/verify', payload)).data,

  // Optional local ABHA QR parse + Link & Match
  parseQrPayload: async (qrPayload: string) =>
    (await apiClient.post('/api/v1/abdm/m1/qr/parse', { qrPayload })).data,

  matchPatient: async (payload: {
    abhaNumber?: string | null
    name?: string | null
    mobile?: string | null
    gender?: string | null
    dob?: string | null
  }): Promise<PatientMatchResult> => (await apiClient.post('/api/v1/abdm/m1/patient/match', payload)).data,

  linkPatient: async (payload: {
    abhaNumber: string
    abhaAddress?: string | null
    kycVerified: boolean
    fullName?: string | null
    phone?: string | null
    dob?: string | null
    gender?: string | null
    addressText?: string | null
    state?: string | null
    district?: string | null
    city?: string | null
    pincode?: string | null
    source?: string
    provenance?: Record<string, 'abdm' | 'user'>
  }): Promise<{ linked: boolean; patient_uhid: string; profile: UserProfile }> =>
    (await apiClient.post('/api/v1/abdm/m1/patient/link', payload)).data,

  // Scan & Share
  getCounterQr: async (counterId: string): Promise<{ url: string; hipId: string | null; hipIdInQr: string; hipIdConfigured: boolean; counterId: string }> =>
    (await apiClient.get('/api/v1/abdm/m1/scan-share/qr', { params: { counterId } })).data,

  listShareEvents: async (): Promise<{ events: ShareQueueEvent[] }> =>
    (await apiClient.get('/api/v1/abdm/m1/scan-share/events')).data,

  confirmShareEvent: async (id: string, decision: 'link_existing' | 'create_new') =>
    (await apiClient.post(`/api/v1/abdm/m1/scan-share/events/${encodeURIComponent(id)}/confirm`, { decision })).data,

  closeShareEvent: async (id: string) =>
    (await apiClient.post(`/api/v1/abdm/m1/scan-share/events/${encodeURIComponent(id)}/close`, {})).data,
}
