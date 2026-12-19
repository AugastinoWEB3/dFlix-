import type {
  DeltaAuthRecord,
  DeltaAuthTokenResult,
  DeltaVerifiedUser,
} from '../types';

declare global {
  interface Window {
    delta?: {
      authByIdentToken?: () => Promise<DeltaAuthTokenResult | null | undefined>;
    };
  }
}

export function resolveBackendApiBaseUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : '';

  const metaUrl =
    typeof document !== 'undefined'
      ? document.querySelector('meta[name="dflix-api-base"]')?.getAttribute('content')?.trim() || ''
      : '';

  const candidate = envUrl || metaUrl;
  if (!candidate) return '';

  try {
    const parsed = new URL(candidate);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol === 'https:' || isLocalHttp) {
      return candidate.replace(/\/+$/, '');
    }
  } catch {
    // Fall back to relative URL if malformed
  }
  return '';
}

/**
 * Checks whether the app is currently running inside the Delta Ecosystem Mini App
 * container with the official `window.delta.authByIdentToken` SDK method exposed.
 */
export function isDeltaEnvironment(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.delta === 'object' &&
    window.delta !== null &&
    typeof window.delta.authByIdentToken === 'function'
  );
}

/**
 * Invokes the official Delta Authentication SDK (`window.delta.authByIdentToken()`).
 * Returns null if cancelled, unavailable, or missing required token fields.
 * Never logs or persists raw authentication tokens in the UI or localStorage.
 */
export async function requestDeltaIdentToken(): Promise<DeltaAuthTokenResult | null> {
  if (!isDeltaEnvironment() || typeof window.delta?.authByIdentToken !== 'function') {
    return null;
  }

  const res = await window.delta.authByIdentToken();
  if (res == null || typeof res !== 'object') {
    return null;
  }

  const accCanisterId = typeof res.accCanisterId === 'string' ? res.accCanisterId.trim() : '';
  const dAppIdentToken = typeof res.dAppIdentToken === 'string' ? res.dAppIdentToken.trim() : '';

  if (!accCanisterId || !dAppIdentToken) {
    return null;
  }

  return {
    accCanisterId,
    dAppIdentToken,
  };
}

export type VerifyDeltaTokenResult =
  | {
      status: 'verified';
      sessionToken: string;
      user: DeltaVerifiedUser;
    }
  | {
      status: 'unverified';
      message: string;
    }
  | {
      status: 'failed';
      message: string;
    };

/**
 * Sends the Delta identity token to the trusted backend for server-side verification.
 * Authorization and Super Admin role are strictly determined by the backend response.
 */
export async function verifyDeltaTokenWithBackend(
  tokenResult: DeltaAuthTokenResult
): Promise<VerifyDeltaTokenResult> {
  const apiBase = resolveBackendApiBaseUrl();
  const endpoint = `${apiBase}/api/delta/auth`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accCanisterId: tokenResult.accCanisterId,
        dAppIdentToken: tokenResult.dAppIdentToken,
      }),
    });
  } catch {
    return {
      status: 'failed',
      message: 'Unable to reach the dFlix+ authentication verification server. Please check your connection and retry.',
    };
  }

  let payload: {
    verified?: boolean;
    verificationStatus?: string;
    sessionToken?: string;
    user?: DeltaVerifiedUser;
    error?: string;
  };
  try {
    payload = await response.json();
  } catch {
    return {
      status: 'failed',
      message: 'Unexpected response from the authentication verification server.',
    };
  }

  if (response.status === 503 || payload.verificationStatus === 'pending_verification_endpoint') {
    return {
      status: 'unverified',
      message:
        payload.error ||
        'Delta server-side token verification is not yet configured on the backend. Sign-in cannot be verified until the official Delta verification endpoint is set.',
    };
  }

  if (!response.ok || !payload.verified || !payload.sessionToken || !payload.user?.did) {
    return {
      status: 'failed',
      message: payload.error || 'Delta identity verification failed. Please retry.',
    };
  }

  return {
    status: 'verified',
    sessionToken: payload.sessionToken,
    user: payload.user,
  };
}

/**
 * Fetches deduplicated Delta-authenticated user records for authorized admins only.
 * The caller must provide a valid Bearer token (verified Delta Super Admin session
 * token or verified Firebase Admin ID token).
 */
export async function fetchDeltaUsersForAdmin(bearerToken: string): Promise<DeltaAuthRecord[]> {
  if (!bearerToken) {
    throw new Error('Administrator authorization token is required.');
  }
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/admin/delta-users`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
    },
  });

  let payload: { records?: DeltaAuthRecord[]; error?: string };
  try {
    payload = await response.json();
  } catch {
    throw new Error('Unable to read Delta authentication records response.');
  }

  if (!response.ok) {
    throw new Error(payload.error || 'Failed to load Delta authentication records.');
  }

  return Array.isArray(payload.records) ? payload.records : [];
}
