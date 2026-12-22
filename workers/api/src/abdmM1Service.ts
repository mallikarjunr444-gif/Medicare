import {
  abdmConfig,
  abdmFetchJson,
  formatAbhaNumber,
  maskTail,
  normalizeMobile10,
} from "./abdmClient";
import { decryptSecret, encryptSecret } from "./crypto";
import type { DbUser, Env, Query } from "./env";
import { fail, iso } from "./http";

/** Verbatim ABDM Terms and Conditions (hiecm.concept.m1-abha-consent, code "abha-enrollment", version "1.4"). */
export const ABHA_TERMS_AND_CONDITIONS =
  "I, hereby declare that I am voluntarily sharing my Aadhaar number and demographic information issued by UIDAI, with National Health Authority (NHA) for the sole purpose of creation of ABHA number. I understand that my ABHA number can be used and shared for purposes as may be notified by ABDM from time to time including provision of healthcare services. Further, I am aware that my personal identifiable information (Name, Address, Age, Date of Birth, Gender and Photograph) may be made available to the entities working in the National Digital Health Ecosystem (NDHE) which inter alia includes stakeholders and entities such as healthcare professionals (e.g. doctors), facilities (e.g. hospitals, laboratories) and data fiduciaries (e.g. health programmes), which are registered with or linked to the Ayushman Bharat Digital Mission (ABDM), and various processes there under. I authorize NHA to use my Aadhaar number for performing Aadhaar based authentication with UIDAI as per the provisions of the Aadhaar (Targeted Delivery of Financial and other Subsidies, Benefits and Services) Act, 2016 for the aforesaid purpose. I understand that UIDAI will share my e-KYC details, or response of “Yes” with NHA upon successful authentication. I have been duly informed about the option of using other IDs apart from Aadhaar; however, I consciously choose to use Aadhaar number for the purpose of availing benefits across the NDHE. I am aware that my personal identifiable information excluding Aadhaar number / VID number can be used and shared for purposes as mentioned above. I reserve the right to revoke the given consent at any point of time as per provisions of Aadhaar Act and Regulations.";

/** Five declarations required on the facility consent screen. Private entity omits the word "government". */
export function buildConsentDeclarations(entityType: "private" | "government") {
  const govWord = entityType === "government" ? "government " : "";
  return [
    {
      id: "shareAadhaar",
      defaultChecked: true,
      requiredForAadhaar: true,
      text: "I am voluntarily sharing my Aadhaar Number / Virtual ID issued by the Unique Identification Authority of India (“UIDAI”), and my demographic information for the purpose of creating an Ayushman Bharat Health Account number (“ABHA number”) and Ayushman Bharat Health Account address (“ABHA Address”). I authorize NHA to use my Aadhaar number / Virtual ID for performing Aadhaar based authentication with UIDAI as per the provisions of the Aadhaar (Targeted Delivery of Financial and other Subsidies, Benefits and Services) Act, 2016 for the aforesaid purpose. I understand that UIDAI will share my e-KYC details, or response of “Yes” with NHA upon successful authentication.",
    },
    {
      id: "otherDocumentOnly",
      defaultChecked: false,
      requiredForAadhaar: false,
      text: "I intend to create Ayushman Bharat Health Account Number (“ABHA number”) and Ayushman Bharat Health Account address (“ABHA Address”) using document other than Aadhaar. (Click here to proceed further)",
    },
    {
      id: "linkRecords",
      defaultChecked: true,
      requiredForAadhaar: true,
      text: `I consent to usage of my ABHA address and ABHA number for linking of my legacy (past) ${govWord}health records and those which will be generated during this encounter.`,
    },
    {
      id: "shareWithProviders",
      defaultChecked: true,
      requiredForAadhaar: true,
      text: "I authorize the sharing of all my health records with healthcare provider(s) for the purpose of providing healthcare services to me during this encounter.",
    },
    {
      id: "anonymizationUse",
      defaultChecked: true,
      requiredForAadhaar: true,
      text: `I consent to the anonymization and subsequent use of my ${govWord}health records for public health purposes.`,
    },
  ];
}

export interface ConsentSubmission {
  agreedTerms?: boolean;
  declarations?: {
    shareAadhaar?: boolean;
    otherDocumentOnly?: boolean;
    linkRecords?: boolean;
    shareWithProviders?: boolean;
    anonymizationUse?: boolean;
  };
  workerConfirmed?: boolean;
  beneficiaryConfirmed?: boolean;
  language?: string;
}

export function validateAadhaarConsent(consent: ConsentSubmission | undefined): string | null {
  if (!consent || consent.agreedTerms !== true) {
    return "Please read and accept the ABHA Terms and Conditions before entering or submitting Aadhaar details.";
  }
  const d = consent.declarations;
  if (!d || d.otherDocumentOnly === true) {
    return "For Aadhaar-based ABHA creation, leave the 'document other than Aadhaar' option unchecked and accept the Aadhaar consent declarations.";
  }
  if (!d.shareAadhaar || !d.linkRecords || !d.shareWithProviders || !d.anonymizationUse) {
    return "All mandatory ABHA consent declarations must be accepted before continuing.";
  }
  if (!consent.workerConfirmed || !consent.beneficiaryConfirmed) {
    return "Both the healthcare worker confirmation and the beneficiary confirmation are required.";
  }
  return null;
}

export interface NormalizedAbhaProfile {
  abhaNumber: string | null;
  abhaAddress: string | null;
  phrAddressList: string[];
  name: string | null;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  dob: string | null;
  yearOfBirth: number | null;
  gender: "female" | "male" | "other" | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  stateName: string | null;
  districtName: string | null;
  cityName: string | null;
  pincode: string | null;
  kycVerified: boolean;
  profilePhoto: string | null;
  status: string | null;
}

function parseGender(raw: unknown): "female" | "male" | "other" | null {
  const s = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (s === "M" || s === "MALE") return "male";
  if (s === "F" || s === "FEMALE") return "female";
  if (s === "O" || s === "OTHER" || s === "T" || s === "TRANSGENDER") return "other";
  return null;
}

function parseDob(raw: Record<string, any>): { dob: string | null; yearOfBirth: number | null } {
  const y = raw.yearOfBirth != null ? Number(raw.yearOfBirth) : NaN;
  const m = raw.monthOfBirth != null ? Number(raw.monthOfBirth) : NaN;
  const d = raw.dayOfBirth != null ? Number(raw.dayOfBirth) : NaN;
  if (typeof raw.dob === "string" && raw.dob.trim()) {
    const t = raw.dob.trim();
    const dmy = t.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (dmy) return { dob: `${dmy[3]}-${dmy[2]}-${dmy[1]}`, yearOfBirth: Number(dmy[3]) };
    const ymd = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) return { dob: t, yearOfBirth: Number(ymd[1]) };
  }
  if (Number.isInteger(y) && y >= 1900 && y <= 2100) {
    if (Number.isInteger(m) && m >= 1 && m <= 12 && Number.isInteger(d) && d >= 1 && d <= 31) {
      return {
        dob: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        yearOfBirth: y,
      };
    }
    return { dob: null, yearOfBirth: y };
  }
  return { dob: null, yearOfBirth: null };
}

export function normalizeAbhaProfile(rawInput: Record<string, any> | null | undefined): NormalizedAbhaProfile {
  const r = rawInput ?? {};
  const abhaNumRaw = String(r.ABHANumber ?? r.healthIdNumber ?? r.abhaNumber ?? "").trim();
  const abhaNumber = formatAbhaNumber(abhaNumRaw) ?? (abhaNumRaw || null);
  const phrListRaw = Array.isArray(r.phrAddress) ? r.phrAddress.map(String) : [];
  const primaryAddress =
    (typeof r.preferredAbhaAddress === "string" && r.preferredAbhaAddress.trim()) ||
    (typeof r.abhaAddress === "string" && r.abhaAddress.trim()) ||
    (typeof r.healthId === "string" && r.healthId.trim()) ||
    phrListRaw[0] ||
    null;

  const fullName =
    (typeof r.name === "string" && r.name.trim()) ||
    [r.firstName, r.middleName, r.lastName].filter((v) => typeof v === "string" && v.trim()).join(" ") ||
    null;

  const { dob, yearOfBirth } = parseDob(r);
  const kycRaw = r.kycVerified;
  const verificationStatus = String(r.verificationStatus ?? r.authMethods ?? "").toUpperCase();
  const kycVerified =
    kycRaw === true ||
    String(kycRaw).toLowerCase() === "true" ||
    String(r.kycStatus ?? "").toUpperCase() === "VERIFIED" ||
    verificationStatus.includes("KYC");

  const mobile =
    (typeof r.mobile === "string" && r.mobile.trim()) ||
    (typeof r.phoneNumber === "string" && r.phoneNumber.trim()) ||
    null;

  return {
    abhaNumber,
    abhaAddress: primaryAddress,
    phrAddressList: phrListRaw,
    name: fullName,
    firstName: typeof r.firstName === "string" ? r.firstName.trim() || null : null,
    middleName: typeof r.middleName === "string" ? r.middleName.trim() || null : null,
    lastName: typeof r.lastName === "string" ? r.lastName.trim() || null : null,
    dob,
    yearOfBirth,
    gender: parseGender(r.gender),
    mobile,
    email: typeof r.email === "string" ? r.email.trim() || null : null,
    address: typeof r.address === "string" ? r.address.trim() || null : null,
    stateName: typeof r.stateName === "string" ? r.stateName.trim() || null : null,
    districtName: typeof r.districtName === "string" ? r.districtName.trim() || null : null,
    cityName:
      (typeof r.townName === "string" && r.townName.trim()) ||
      (typeof r.subdistrictName === "string" && r.subdistrictName.trim()) ||
      (typeof r.subDistrictName === "string" && r.subDistrictName.trim()) ||
      (typeof r.villageName === "string" && r.villageName.trim()) ||
      null,
    pincode: r.pincode != null ? String(r.pincode).trim() || null : r.pinCode != null ? String(r.pinCode).trim() || null : null,
    kycVerified,
    profilePhoto:
      (typeof r.profilePhoto === "string" && r.profilePhoto.trim()) ||
      (typeof r.photo === "string" && r.photo.trim()) ||
      null,
    status: typeof r.status === "string" ? r.status : typeof r.state === "string" ? r.state : null,
  };
}

/** Sealed opaque handles keep ABDM user tokens / resend identifiers out of client JS & logs. */
export async function sealHandle(
  env: Env,
  userId: string,
  kind: string,
  data: Record<string, unknown>,
  ttlSeconds = 1800,
): Promise<string> {
  return encryptSecret(
    env.JWT_SECRET_KEY,
    JSON.stringify({ uid: userId, kind, exp: Date.now() + ttlSeconds * 1000, data }),
  );
}

export async function unsealHandle<T = Record<string, unknown>>(
  env: Env,
  userId: string,
  expectedKind: string,
  sealed: unknown,
): Promise<T> {
  if (typeof sealed !== "string" || !sealed.trim()) {
    fail(400, "Missing or expired ABHA transaction handle.");
  }
  const plain = await decryptSecret(env.JWT_SECRET_KEY, sealed.trim());
  if (!plain) fail(401, "Invalid or tampered ABHA transaction handle.");
  let obj: { uid?: string; kind?: string; exp?: number; data?: T };
  try {
    obj = JSON.parse(plain);
  } catch {
    fail(401, "Corrupted ABHA transaction handle.");
  }
  if (obj!.uid !== userId || obj!.kind !== expectedKind) {
    fail(403, "ABHA handle does not belong to the signed-in account.");
  }
  if (typeof obj!.exp !== "number" || Date.now() > obj!.exp) {
    fail(401, "ABHA session expired. Please verify again.");
  }
  return obj!.data as T;
}

export interface SealedAbdmSession {
  xToken?: string;
  rToken?: string;
  tToken?: string;
  isPhr?: boolean;
  txnId?: string;
  abhaNumber?: string | null;
  abhaAddress?: string | null;
}

export async function recordM1Txn(
  q: Query,
  userId: string | null,
  entry: { requestId: string; txnId?: string | null; operation: string; httpStatus?: number; errorCode?: string | null; detail?: string | null },
): Promise<void> {
  try {
    await q(
      `INSERT INTO abdm_m1_transactions (user_id, request_id, txn_id, operation, http_status, error_code, detail)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [userId, entry.requestId, entry.txnId ?? null, entry.operation, entry.httpStatus ?? null, entry.errorCode ?? null, entry.detail ?? null],
    );
  } catch {
    /* audit failure never masks primary clinical/ABDM flow */
  }
}

export function generatePatientUhid(seedId: string): string {
  const clean = seedId.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8) || "PATIENT";
  return `MC-${clean}`;
}

export interface PatientMatchResult {
  status: "already_linked_to_current" | "conflict_other_patient" | "demographic_match" | "no_match";
  message: string | null;
  existingRecord: {
    id: string;
    patient_uhid: string | null;
    full_name: string | null;
    phone: string | null;
    date_of_birth: string | null;
    gender: string | null;
    abha_number: string | null;
    abha_address: string | null;
  } | null;
}

function formatRecordSummary(row: Record<string, any>) {
  return {
    id: String(row.id),
    patient_uhid: row.patient_uhid ?? null,
    full_name: row.full_name ?? null,
    phone: row.phone ?? null,
    date_of_birth: iso(row.date_of_birth)?.slice(0, 10) ?? null,
    gender: row.gender ?? null,
    abha_number: row.abha_number ?? null,
    abha_address: row.abha_address ?? null,
  };
}

function normPhoneDigits(p: unknown): string {
  const digits = String(p ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normName(n: unknown): string {
  return String(n ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Checks uniqueness of ABHA Number -> Patient ID (TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER,
 * VRFY_ABHA_308, CRT_ABHA_116) before creating or linking.
 */
export async function checkAbhaPatientMatch(
  q: Query,
  currentUserId: string | null,
  criteria: { abhaNumber?: string | null; name?: string | null; mobile?: string | null; gender?: string | null; dob?: string | null },
): Promise<PatientMatchResult> {
  const abhaNum = criteria.abhaNumber ? formatAbhaNumber(criteria.abhaNumber) ?? criteria.abhaNumber : null;
  if (abhaNum) {
    const byAbha = await q("SELECT * FROM users WHERE abha_number = $1 LIMIT 1", [abhaNum]);
    if (byAbha.length) {
      const row = byAbha[0];
      const summary = formatRecordSummary(row);
      if (currentUserId && row.id !== currentUserId) {
        return {
          status: "conflict_other_patient",
          message: "This ABHA profile is already linked to HMIS Beneficiary ID.",
          existingRecord: summary,
        };
      }
      return {
        status: "already_linked_to_current",
        message: "This ABHA profile is already linked to HMIS Beneficiary ID.",
        existingRecord: summary,
      };
    }
  }

  // CRT_ABHA_116: search existing records by mobile, name, gender and DOB/age.
  const phone10 = normPhoneDigits(criteria.mobile);
  const nameLower = normName(criteria.name);
  if (phone10 && nameLower) {
    const candidates = await q(
      "SELECT * FROM users WHERE phone IS NOT NULL AND full_name IS NOT NULL ORDER BY created_at ASC LIMIT 200",
    );
    for (const c of candidates) {
      if (currentUserId && c.id === currentUserId) continue;
      if (normPhoneDigits(c.phone) !== phone10) continue;
      if (normName(c.full_name) !== nameLower) continue;
      if (criteria.gender && c.gender && String(c.gender).toLowerCase() !== criteria.gender.toLowerCase()) continue;
      if (criteria.dob && c.date_of_birth) {
        const cDob = iso(c.date_of_birth)?.slice(0, 10);
        if (cDob && cDob !== criteria.dob) continue;
      }
      return {
        status: "demographic_match",
        message: "A returning patient record matches these demographic details.",
        existingRecord: formatRecordSummary(c),
      };
    }
  }

  return { status: "no_match", message: null, existingRecord: null };
}

/**
 * Inbound webhook handler for ABDM Scan and Share:
 * `POST /api/v3/hip/patient/share`
 * Registers new patients with zero clicks (SHARE_PATIENT_PROFILE_701) and handles
 * revisits, alternate ABHA addresses, active queue reuse, and different counters (SHARE_PATIENT_PROFILE_702),
 * then answers ABDM via `POST /api/hiecm/patient-share/v3/on-share`.
 */
export async function processInboundPatientShare(
  env: Env,
  q: Query,
  headers: { requestId: string; hipIdHeader?: string | null },
  body: Record<string, any>,
): Promise<{
  eventId: string;
  tokenNumber: string;
  counterId: string;
  matchStatus: string;
  matchedUserId: string | null;
  onShareStatus: "sent" | "failed" | "skipped";
  onShareHttpStatus: number | null;
}> {
  const cfg = abdmConfig(env);
  const meta = (typeof body.metaData === "object" && body.metaData ? body.metaData : {}) as Record<string, any>;
  const profileObj = (typeof body.profile === "object" && body.profile ? body.profile : {}) as Record<string, any>;
  const patient = (typeof profileObj.patient === "object" && profileObj.patient ? profileObj.patient : profileObj) as Record<string, any>;

  const counterId = String(meta.context ?? "COUNTER1").trim().slice(0, 20) || "COUNTER1";
  const hipId = String(meta.hipId ?? headers.hipIdHeader ?? cfg.hipId ?? "").trim() || null;
  const abhaNumberRaw = String(patient.abhaNumber ?? patient.healthIdNumber ?? "").trim();
  const abhaNumber = formatAbhaNumber(abhaNumberRaw) ?? (abhaNumberRaw || null);
  const abhaAddress = String(patient.abhaAddress ?? patient.healthId ?? "").trim();
  const name = String(patient.name ?? "").trim() || "Patient";
  const gender = parseGender(patient.gender);
  const phoneRaw = String(patient.phoneNumber ?? patient.mobile ?? "").trim();
  const phone10 = normPhoneDigits(phoneRaw) || null;
  const yob = patient.yearOfBirth != null ? Number(patient.yearOfBirth) : null;
  const month = patient.monthOfBirth != null ? Number(patient.monthOfBirth) : 1;
  const dayNum = patient.dayOfBirth != null ? Number(patient.dayOfBirth) : 1;
  const dobIso =
    yob && Number.isInteger(yob) && yob >= 1900 && yob <= 2100
      ? `${String(yob).padStart(4, "0")}-${String(month >= 1 && month <= 12 ? month : 1).padStart(2, "0")}-${String(dayNum >= 1 && dayNum <= 31 ? dayNum : 1).padStart(2, "0")}`
      : null;

  const addrObj = (typeof patient.address === "object" && patient.address ? patient.address : {}) as Record<string, any>;
  const addressText =
    typeof patient.address === "string"
      ? patient.address
      : [addrObj.line, addrObj.district, addrObj.state, addrObj.pincode].filter(Boolean).join(", ") || null;

  await recordM1Txn(q, null, {
    requestId: headers.requestId,
    operation: "inbound_hip_patient_share",
    httpStatus: 200,
    detail: `counter=${counterId} abha=${abhaNumber ? maskTail(abhaNumber) : "none"}`,
  });

  // 1. Search existing patients (SHARE_PATIENT_PROFILE_702)
  let matchedUser: Record<string, any> | null = null;
  let candidateUser: Record<string, any> | null = null;
  let matchStatus: "new_registered" | "matched_existing" | "updated_address" | "reused_queue" | "needs_confirmation" = "new_registered";

  if (abhaNumber) {
    matchedUser = (await q("SELECT * FROM users WHERE abha_number = $1 LIMIT 1", [abhaNumber]))[0] ?? null;
  }
  if (!matchedUser && abhaAddress) {
    matchedUser = (await q("SELECT * FROM users WHERE abha_address = $1 LIMIT 1", [abhaAddress]))[0] ?? null;
  }
  if (!matchedUser) {
    const usersList = await q("SELECT * FROM users ORDER BY created_at ASC LIMIT 300");
    for (const u of usersList) {
      const samePhone = phone10 && normPhoneDigits(u.phone) === phone10;
      const sameName = normName(u.full_name) === normName(name);
      const sameGender = !gender || !u.gender || String(u.gender).toLowerCase() === gender;
      const uYear = u.date_of_birth ? new Date(u.date_of_birth).getUTCFullYear() : null;
      const sameYob = !yob || !uYear || uYear === yob;

      if (samePhone && sameName && sameGender && sameYob) {
        matchedUser = u;
        break;
      }
      if ((samePhone && sameGender && sameYob) || (sameName && sameGender && sameYob && phone10)) {
        candidateUser = candidateUser ?? u;
      }
    }
  }

  let effectiveUserId: string | null = matchedUser?.id ?? null;

  if (matchedUser) {
    const previousAddress = matchedUser.abha_address ? String(matchedUser.abha_address).trim() : null;
    if (abhaAddress && previousAddress !== abhaAddress) {
      await q(
        `UPDATE users SET abha_address = $2, abha_number = COALESCE(abha_number, $3),
                abha_kyc_verified = true, updated_at = now()
          WHERE id = $1`,
        [matchedUser.id, abhaAddress, abhaNumber],
      );
      matchStatus = "updated_address";
    } else {
      matchStatus = "matched_existing";
    }
  } else if (candidateUser) {
    matchStatus = "needs_confirmation";
  } else {
    // SHARE_PATIENT_PROFILE_701: zero-click automatic registration
    const newId = crypto.randomUUID();
    const uhid = generatePatientUhid(newId);
    const short = newId.replace(/-/g, "").slice(0, 12);
    await q(
      `INSERT INTO users (
         id, email, username, hashed_password, full_name, is_active, is_superuser, is_guest,
         phone, date_of_birth, gender, patient_uhid, abha_number, abha_address, abha_kyc_verified,
         abha_address_text, abha_state, abha_district, abha_pincode, abha_linked_at, abha_profile_json, updated_at
       ) VALUES ($1,$2,$3,'*',$4,true,false,false,$5,$6,$7,$8,$9,$10,true,$11,$12,$13,$14,now(),$15::jsonb,now())`,
      [
        newId,
        `abha-${short}@counter.medicuslabs.invalid`,
        `abha_${short}`,
        name,
        phone10 ?? phoneRaw ?? null,
        dobIso,
        gender,
        uhid,
        abhaNumber,
        abhaAddress || null,
        addressText,
        typeof addrObj.state === "string" ? addrObj.state : null,
        typeof addrObj.district === "string" ? addrObj.district : null,
        addrObj.pincode != null ? String(addrObj.pincode) : null,
        JSON.stringify({ source: "scan_and_share", hipId, counterId }),
      ],
    );
    effectiveUserId = newId;
    matchStatus = "new_registered";
  }

  // Queue & Token generation (SHARE_PATIENT_PROFILE_702 steps 3 & 4)
  const expiryMinutes = Math.max(1, Number(env.ABDM_TOKEN_EXPIRY_MINUTES) || 60);
  const expiryValue = expiryMinutes * 60; // seconds (3600 = 60 min)
  const expiresAt = new Date(Date.now() + expiryMinutes * 60_000).toISOString();

  // Issue sequential token for this counter
  const countRows = await q("SELECT count(*)::int AS cnt FROM abdm_share_events WHERE counter_id = $1", [counterId]);
  const nextSeq = Number(countRows[0]?.cnt ?? 0) + 1;
  const issuedTokenNumber = `${counterId.toUpperCase()}-${String(nextSeq).padStart(3, "0")}`;

  // Check active queue entry for same patient + same counter + same ABHA address
  let eventId = crypto.randomUUID();
  let reusedExistingQueue = false;
  if (effectiveUserId) {
    const activeRows = await q(
      `SELECT * FROM abdm_share_events
        WHERE matched_user_id = $1 AND counter_id = $2 AND queue_status = 'active'
        ORDER BY created_at DESC LIMIT 1`,
      [effectiveUserId, counterId],
    );
    const active = activeRows[0];
    if (active && String(active.abha_address) === abhaAddress) {
      reusedExistingQueue = true;
      eventId = active.id;
      matchStatus = "reused_queue";
      await q(
        `UPDATE abdm_share_events
            SET token_number = $2, token_expires_at = $3, scan_count = scan_count + 1,
                match_status = 'reused_queue', updated_at = now()
          WHERE id = $1`,
        [active.id, issuedTokenNumber, expiresAt],
      );
    }
  }

  if (!reusedExistingQueue) {
    await q(
      `INSERT INTO abdm_share_events (
         id, request_id, hip_id, counter_id, abha_number, abha_address,
         patient_name, patient_phone, patient_gender, patient_yob,
         matched_user_id, candidate_user_id, match_status, queue_status,
         token_number, token_expires_at, on_share_status, shared_profile
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active',$14,$15,'pending',$16::jsonb)`,
      [
        eventId,
        headers.requestId,
        hipId,
        counterId,
        abhaNumber,
        abhaAddress || "unknown",
        name,
        phone10 ? maskTail(phone10) : null,
        gender,
        yob && Number.isInteger(yob) ? yob : null,
        effectiveUserId,
        candidateUser?.id ?? null,
        matchStatus,
        issuedTokenNumber,
        expiresAt,
        JSON.stringify({ name, gender, yearOfBirth: yob, address: addressText }),
      ],
    );
  }

  // Send on-share callback back to ABDM gateway
  let onShareStatus: "sent" | "failed" | "skipped" = "skipped";
  let onShareHttpStatus: number | null = null;
  if (cfg.configured) {
    try {
      const resp = await abdmFetchJson(env, {
        base: "gateway",
        path: "/api/hiecm/patient-share/v3/on-share",
        method: "POST",
        headers: {
          "X-CM-ID": cfg.cmId,
          ...(hipId ? { "X-HIP-ID": hipId } : {}),
        },
        body: {
          acknowledgement: {
            status: "SUCCESS",
            abhaAddress: abhaAddress,
            profile: {
              context: counterId,
              tokenNumber: issuedTokenNumber,
              expiry: expiryValue,
            },
          },
          response: {
            requestId: headers.requestId,
          },
        },
        operation: "post_patient_share_on_share",
      });
      onShareStatus = "sent";
      onShareHttpStatus = resp.status;
      await recordM1Txn(q, effectiveUserId, {
        requestId: resp.requestId,
        operation: "post_patient_share_on_share",
        httpStatus: resp.status,
        detail: `token=${issuedTokenNumber} counter=${counterId}`,
      });
    } catch (e: any) {
      onShareStatus = "failed";
      onShareHttpStatus = typeof e?.status === "number" ? e.status : 502;
      await recordM1Txn(q, effectiveUserId, {
        requestId: e?.requestId ?? headers.requestId,
        operation: "post_patient_share_on_share",
        httpStatus: onShareHttpStatus ?? undefined,
        errorCode: e?.code ?? null,
        detail: e instanceof Error ? e.message.slice(0, 300) : "on-share failed",
      });
    }
    await q(
      "UPDATE abdm_share_events SET on_share_status = $2, on_share_http_status = $3, updated_at = now() WHERE id = $1",
      [eventId, onShareStatus, onShareHttpStatus],
    );
  }

  return {
    eventId,
    tokenNumber: issuedTokenNumber,
    counterId,
    matchStatus,
    matchedUserId: effectiveUserId,
    onShareStatus,
    onShareHttpStatus,
  };
}
