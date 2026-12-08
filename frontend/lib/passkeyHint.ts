// Per-device convenience only (never used for access control). Storage can be blocked, hence the try/catch.
const KEY = 'medicare-has-passkey'

export function rememberPasskey(has: boolean) {
  try { if (has) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY) } catch { /* ignore */ }
}

export function deviceHasUsedPasskey(): boolean {
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}
