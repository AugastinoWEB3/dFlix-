import type {
  DeltaAuthRecord,
  DeltaAuthTokenResult,
  DeltaIdentityToken,
  DeltaVerifiedUser,
} from '../types';

declare global {
  interface Window {
    delta?: {
      readonly AppId?: number | string | (() => number | string | Promise<number | string>);
      authByIdentToken?: () => Promise<
        | {
            accCanisterId?: unknown;
            dAppIdentToken?: unknown;
            expiration?: unknown;
          }
        | null
        | undefined
      >;
      getDAppAcctInfo?: (dAppIdentToken: DeltaIdentityToken) => Promise<unknown>;
      languageCode?: string | (() => Promise<string>);
      toast?: (content: string) => void;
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
 * Reads the official Mini App numeric ID injected by the Delta WebView host (`window.delta.AppId`).
 */
export async function getDeltaHostAppId(): Promise<number | undefined> {
  if (typeof window === 'undefined' || !window.delta) return undefined;
  try {
    const raw =
      typeof window.delta.AppId === 'function'
        ? await window.delta.AppId()
        : window.delta.AppId;
    if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) {
      return raw;
    }
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      const parsed = Number(raw.trim());
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }
  } catch {
    // Backend DELTA_APP_ID env var remains authoritative
  }
  return undefined;
}

/**
 * Parses the official Delta `IdentityToken` record `{ did, token }`.
 * Accepts strictly the documented object structure without inventing fields.
 */
function parseIdentityToken(raw: unknown): DeltaIdentityToken | null {
  if (raw == null || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const did = typeof record.did === 'string' ? record.did.trim() : '';
  const token = typeof record.token === 'string' ? record.token.trim() : '';
  if (!did || !token) return null;
  return { did, token };
}

/**
 * Invokes the official Delta Authentication SDK (`window.delta.authByIdentToken()`).
 * Returns `{ accCanisterId, dAppIdentToken: { did, token }, expiration?, appId? }` or `null`.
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
  const dAppIdentToken = parseIdentityToken(res.dAppIdentToken);
  if (!accCanisterId || !dAppIdentToken) {
    return null;
  }

  const expiration =
    typeof res.expiration === 'string' || typeof res.expiration === 'number'
      ? res.expiration
      : typeof res.expiration === 'bigint'
        ? res.expiration.toString()
        : undefined;

  const appId = await getDeltaHostAppId();

  return {
    accCanisterId,
    dAppIdentToken,
    ...(expiration !== undefined ? { expiration } : {}),
    ...(appId !== undefined ? { appId } : {}),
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
      errorCode?: string;
    };

/**
 * Sends the official Delta AppIdentityToken payload (`accCanisterId`, `dAppIdentToken`, `appId`)
 * to the dFlix+ backend, which verifies it directly on-chain against Delta's Main Canister
 * (`matchAccountCanister`) and Account Canister (`getDAppAcctInfo`).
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
        dAppIdentToken: {
          did: tokenResult.dAppIdentToken.did,
          token: tokenResult.dAppIdentToken.token,
        },
        ...(tokenResult.expiration !== undefined ? { expiration: tokenResult.expiration } : {}),
        ...(tokenResult.appId !== undefined ? { appId: tokenResult.appId } : {}),
      }),
    });
  } catch {
    return {
      status: 'failed',
      message:
        'Unable to reach the dFlix+ authentication verification server. Please check your connection and retry.',
    };
  }

  let payload: {
    verified?: boolean;
    verificationStatus?: string;
    errorCode?: string;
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

  if (
    response.status === 503 ||
    payload.verificationStatus === 'missing_app_id' ||
    payload.verificationStatus === 'pending_configuration'
  ) {
    return {
      status: 'unverified',
      message:
        payload.error ||
        'Delta on-chain identity verification requires the registered dFlix+ App ID (DELTA_APP_ID) to be configured.',
    };
  }

  if (!response.ok || !payload.verified || !payload.sessionToken || !payload.user?.did) {
    return {
      status: 'failed',
      errorCode: typeof payload.errorCode === 'string' ? payload.errorCode : undefined,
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
 * Checks whether an existing in-memory Delta session token is still valid on the server.
 */
export async function checkDeltaSession(sessionToken: string): Promise<DeltaVerifiedUser | null> {
  if (!sessionToken) return null;
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/session`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${sessionToken}`,
      },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { verified?: boolean; user?: DeltaVerifiedUser };
    return payload.verified && payload.user?.did ? payload.user : null;
  } catch {
    return null;
  }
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
