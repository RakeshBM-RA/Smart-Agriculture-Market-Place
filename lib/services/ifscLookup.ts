export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export interface IfscLookupResult {
  found: boolean;
  ifsc: string;
  bank?: string;
  branch?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  centre?: string;
  upi?: boolean;
  neft?: boolean;
  rtgs?: boolean;
  imps?: boolean;
  error?: string;
}

/**
 * Look up an 11-character Indian IFSC code using the public Razorpay IFSC directory.
 */
export async function lookupIfscFromDirectory(ifsc: string): Promise<IfscLookupResult> {
  const code = String(ifsc || '').trim().toUpperCase();
  if (!IFSC_REGEX.test(code)) {
    return {
      found: false,
      ifsc: code,
      error: 'Invalid IFSC code format. Expected 11 characters (e.g. SBIN0040182).',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(code)}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.status === 404) {
      return {
        found: false,
        ifsc: code,
        error: `IFSC "${code}" was not found in the national directory. Verify the code or enter branch details manually.`,
      };
    }
    if (!res.ok) {
      return {
        found: false,
        ifsc: code,
        error: `IFSC directory unavailable (HTTP ${res.status}). Manual branch entry enabled.`,
      };
    }

    const data = await res.json();
    return {
      found: true,
      ifsc: data.IFSC || code,
      bank: data.BANK || undefined,
      branch: data.BRANCH || undefined,
      address: data.ADDRESS || undefined,
      city: data.CITY || undefined,
      district: data.DISTRICT || undefined,
      state: data.STATE || undefined,
      centre: data.CENTRE || undefined,
      upi: Boolean(data.UPI),
      neft: Boolean(data.NEFT),
      rtgs: Boolean(data.RTGS),
      imps: Boolean(data.IMPS),
    };
  } catch (err: any) {
    return {
      found: false,
      ifsc: code,
      error: err?.message || 'IFSC lookup request timed out. Manual branch entry enabled.',
    };
  } finally {
    clearTimeout(timer);
  }
}
