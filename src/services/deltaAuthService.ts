import { normalizeDeltaAvatar, safeAvatarUrl } from '../lib/sanitize';
import { DEFAULT_DELTA_APP_ID } from '../types';
import type {
  CommentItem,
  DeltaAnalyticsPayload,
  DeltaAuthRecord,
  DeltaAuthTokenResult,
  DeltaCloudBridgeMode,
  DeltaIdentityToken,
  DeltaNotificationState,
  DeltaRewardedAdConfig,
  DeltaVerifiedUser,
  MyListItem,
  NotificationCategoryPreferences,
  TrackedContentViewType,
} from '../types';

export interface DeltaAdPlusListener {
  onShow?: () => void;
  onError?: (errorCode: number | string, errorMessage: string) => void;
  onClick?: () => void;
  onClose?: () => void;
  onReward?: (amount: number | string) => void;
}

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
      getDAppAcctInfo?: (dAppIdentToken?: DeltaIdentityToken) => Promise<unknown>;
      listAvatarNickname?: (dids: string[]) => Promise<unknown>;
      languageCode?: string | (() => Promise<string>);
      toast?: (content: string) => void;
      adPlusListener?: DeltaAdPlusListener;
      showAdPlusReward?: (dappId: number) => void | Promise<unknown>;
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

const DELTA_EXPLICIT_SIGNOUT_STORAGE_KEY = 'dflix_delta_explicit_signout';
const DELTA_CSRF_HEADER_NAME = 'X-Requested-With';
const DELTA_CSRF_HEADER_VALUE = 'dFlix-Delta-MiniApp';

/**
 * Non-sensitive UI flag indicating the user explicitly tapped Sign Out.
 * Never stores tokens, DIDs, UIDs, or any credentials.
 */
export function hasDeltaExplicitSignOut(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(DELTA_EXPLICIT_SIGNOUT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDeltaExplicitSignOut(signedOut: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (signedOut) {
      window.localStorage.setItem(DELTA_EXPLICIT_SIGNOUT_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(DELTA_EXPLICIT_SIGNOUT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors inside private WebViews
  }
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

/**
 * Calls the official Delta SDK `window.delta.getDAppAcctInfo()` to retrieve
 * account details (`balance`, `uid`) for the verified user.
 * Never throws or clears the verified identity if temporarily unavailable.
 */
export async function fetchDeltaAccountInfo(
  dAppIdentToken: DeltaIdentityToken
): Promise<{ uid?: string; balance?: string } | null> {
  if (typeof window === 'undefined' || typeof window.delta?.getDAppAcctInfo !== 'function') {
    return null;
  }
  try {
    const raw = await window.delta.getDAppAcctInfo(dAppIdentToken);
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;
    const uidRaw = rec.uid;
    const balRaw = rec.balance;
    const uid =
      typeof uidRaw === 'number' || typeof uidRaw === 'bigint' || typeof uidRaw === 'string'
        ? String(uidRaw).trim()
        : undefined;
    const balance =
      typeof balRaw === 'number' || typeof balRaw === 'bigint' || typeof balRaw === 'string'
        ? String(balRaw).trim()
        : undefined;
    return {
      ...(uid && uid !== '0' ? { uid } : {}),
      ...(balance !== undefined && balance !== '' ? { balance } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Parses the response of `window.delta.listAvatarNickname([did])`.
 * Handles the documented array response as well as JSON-stringified or wrapped `{ list/data/ok }` forms.
 */
function unwrapAvatarNicknameList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return unwrapAvatarNicknameList(JSON.parse(trimmed));
      } catch {
        return [];
      }
    }
    return [];
  }
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (Array.isArray(rec.data)) return rec.data;
    if (Array.isArray(rec.list)) return rec.list;
    if (Array.isArray(rec.result)) return rec.result;
    if (Array.isArray(rec.ok)) return rec.ok;
    if (typeof rec.did === 'string') return [rec];
  }
  return [];
}

/**
 * Calls the official Delta SDK `window.delta.listAvatarNickname([did])` to retrieve
 * the user's real Delta nickname and avatar.
 * Official Delta Mobile App JS interface returns `{ did, nickname, avatarSrc }`, while
 * `api-docs` README documents `{ did, nickname, avatar }` — support both field names.
 * Strictly matches `entry.did === did` so another user's profile can never bleed across accounts.
 */
export async function fetchDeltaProfileByDid(
  did: string,
  maxAttempts = 2
): Promise<{ did: string; nickname?: string; avatar?: string } | null> {
  const cleanDid = (did || '').trim();
  if (!cleanDid || typeof window === 'undefined' || typeof window.delta?.listAvatarNickname !== 'function') {
    return null;
  }
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const raw = await window.delta.listAvatarNickname([cleanDid]);
      const list = unwrapAvatarNicknameList(raw);
      const match = list.find(
        (entry): entry is Record<string, unknown> =>
          Boolean(
            entry &&
              typeof entry === 'object' &&
              String((entry as Record<string, unknown>).did || '').trim() === cleanDid
          )
      );
      if (match) {
        const nickname = typeof match.nickname === 'string' ? match.nickname.trim().slice(0, 80) : undefined;
        // Official Delta mobile app JS bridge uses `avatarSrc`; api-docs README lists `avatar`.
        const rawAvatarCandidate =
          match.avatarSrc !== undefined && match.avatarSrc !== null && match.avatarSrc !== ''
            ? match.avatarSrc
            : match.avatar;
        const avatar = normalizeDeltaAvatar(rawAvatarCandidate);
        if (avatar || nickname) {
          return {
            did: cleanDid,
            ...(nickname ? { nickname } : {}),
            ...(avatar ? { avatar } : {}),
          };
        }
      }
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    } catch {
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
  }
  return null;
}

export type VerifyDeltaTokenResult =
  | {
      status: 'verified';
      sessionToken: string;
      cloudBridgeMode: DeltaCloudBridgeMode;
      firebaseCustomToken?: string;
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

  const requestBody = JSON.stringify({
    accCanisterId: tokenResult.accCanisterId,
    dAppIdentToken: {
      did: tokenResult.dAppIdentToken.did,
      token: tokenResult.dAppIdentToken.token,
    },
    ...(tokenResult.expiration !== undefined ? { expiration: tokenResult.expiration } : {}),
    ...(tokenResult.appId !== undefined ? { appId: tokenResult.appId } : {}),
  });

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody,
    });
  } catch {
    // Graceful compatibility fallback if a live backend has not yet enabled Access-Control-Allow-Credentials
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      });
    } catch {
      return {
        status: 'failed',
        message:
          'Unable to reach the dFlix+ authentication verification server. Please check your connection and retry.',
      };
    }
  }

  let payload: {
    verified?: boolean;
    verificationStatus?: string;
    errorCode?: string;
    sessionToken?: string;
    cloudBridgeMode?: DeltaCloudBridgeMode;
    firebaseCustomToken?: string;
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
    cloudBridgeMode: payload.cloudBridgeMode || 'render_session_bridge',
    ...(payload.firebaseCustomToken ? { firebaseCustomToken: payload.firebaseCustomToken } : {}),
    user: {
      ...payload.user,
      avatar: safeAvatarUrl(payload.user.avatar),
    },
  };
}

export interface DeltaRestoredSession {
  sessionToken: string;
  expiresAt?: number;
  cloudBridgeMode: DeltaCloudBridgeMode;
  firebaseCustomToken?: string;
  user: DeltaVerifiedUser;
}

/**
 * Checks whether an existing in-memory Delta session token is still valid on the server
 * and returns a renewed session token plus optional Firebase Custom Token when configured.
 */
export async function checkDeltaSession(sessionToken: string): Promise<DeltaRestoredSession | null> {
  if (!sessionToken) return null;
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/session`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${sessionToken}`,
      },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      verified?: boolean;
      sessionToken?: string;
      expiresAt?: number;
      cloudBridgeMode?: DeltaCloudBridgeMode;
      firebaseCustomToken?: string;
      user?: DeltaVerifiedUser;
    };
    if (!payload.verified || !payload.user?.did) return null;
    return {
      sessionToken: payload.sessionToken || sessionToken,
      ...(typeof payload.expiresAt === 'number' ? { expiresAt: payload.expiresAt } : {}),
      cloudBridgeMode: payload.cloudBridgeMode || 'render_session_bridge',
      ...(payload.firebaseCustomToken ? { firebaseCustomToken: payload.firebaseCustomToken } : {}),
      user: {
        ...payload.user,
        avatar: safeAvatarUrl(payload.user.avatar),
      },
    };
  } catch {
    return null;
  }
}

/**
 * Silently restores an active server-verified Delta session from the HttpOnly session cookie
 * without prompting `window.delta.authByIdentToken()`.
 */
export async function restoreDeltaSession(): Promise<DeltaRestoredSession | null> {
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/session`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      verified?: boolean;
      sessionToken?: string;
      expiresAt?: number;
      cloudBridgeMode?: DeltaCloudBridgeMode;
      firebaseCustomToken?: string;
      user?: DeltaVerifiedUser;
    };
    if (!payload.verified || !payload.sessionToken || !payload.user?.did) return null;
    return {
      sessionToken: payload.sessionToken,
      ...(typeof payload.expiresAt === 'number' ? { expiresAt: payload.expiresAt } : {}),
      cloudBridgeMode: payload.cloudBridgeMode || 'render_session_bridge',
      ...(payload.firebaseCustomToken ? { firebaseCustomToken: payload.firebaseCustomToken } : {}),
      user: {
        ...payload.user,
        avatar: safeAvatarUrl(payload.user.avatar),
      },
    };
  } catch {
    return null;
  }
}

/**
 * Restores a persistent Delta session using a persisted Firebase Auth ID token
 * containing verified Delta custom claims (`deltaVerified`, `deltaDid`).
 * Used only when the cross-origin HttpOnly cookie is unavailable in mobile WebViews.
 */
export async function restoreDeltaSessionFromFirebase(
  firebaseIdToken: string
): Promise<DeltaRestoredSession | null> {
  if (!firebaseIdToken) return null;
  const apiBase = resolveBackendApiBaseUrl();
  const endpoint = `${apiBase}/api/delta/session/from-firebase`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${firebaseIdToken}`,
    [DELTA_CSRF_HEADER_NAME]: DELTA_CSRF_HEADER_VALUE,
  };
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
      });
    } catch {
      return null;
    }
  }
  if (!response.ok) return null;
  try {
    const payload = (await response.json()) as {
      verified?: boolean;
      sessionToken?: string;
      expiresAt?: number;
      cloudBridgeMode?: DeltaCloudBridgeMode;
      firebaseCustomToken?: string;
      user?: DeltaVerifiedUser;
    };
    if (!payload.verified || !payload.sessionToken || !payload.user?.did) return null;
    return {
      sessionToken: payload.sessionToken,
      ...(typeof payload.expiresAt === 'number' ? { expiresAt: payload.expiresAt } : {}),
      cloudBridgeMode: payload.cloudBridgeMode || 'firebase_custom_token',
      ...(payload.firebaseCustomToken ? { firebaseCustomToken: payload.firebaseCustomToken } : {}),
      user: {
        ...payload.user,
        avatar: safeAvatarUrl(payload.user.avatar),
      },
    };
  } catch {
    return null;
  }
}

export type RefreshDeltaSessionResult =
  | { status: 'ok'; session: DeltaRestoredSession }
  | { status: 'unauthorized' }
  | { status: 'unavailable' };

/**
 * Refreshes an active server-verified Delta session and extends its sliding expiry.
 * Never prompts the user to re-authenticate unless the server reports 401/invalid/revoked.
 */
export async function refreshDeltaSession(sessionToken?: string | null): Promise<RefreshDeltaSessionResult> {
  const apiBase = resolveBackendApiBaseUrl();
  const headers: Record<string, string> = {
    [DELTA_CSRF_HEADER_NAME]: DELTA_CSRF_HEADER_VALUE,
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  try {
    const response = await fetch(`${apiBase}/api/delta/session/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
    if (response.status === 401) {
      return { status: 'unauthorized' };
    }
    if (!response.ok) {
      return { status: 'unavailable' };
    }
    const payload = (await response.json()) as {
      verified?: boolean;
      sessionToken?: string;
      expiresAt?: number;
      cloudBridgeMode?: DeltaCloudBridgeMode;
      firebaseCustomToken?: string;
      user?: DeltaVerifiedUser;
    };
    if (!payload.verified || !payload.sessionToken || !payload.user?.did) {
      return { status: 'unauthorized' };
    }
    return {
      status: 'ok',
      session: {
        sessionToken: payload.sessionToken,
        ...(typeof payload.expiresAt === 'number' ? { expiresAt: payload.expiresAt } : {}),
        cloudBridgeMode: payload.cloudBridgeMode || 'render_session_bridge',
        ...(payload.firebaseCustomToken ? { firebaseCustomToken: payload.firebaseCustomToken } : {}),
        user: {
          ...payload.user,
          avatar: safeAvatarUrl(payload.user.avatar),
        },
      },
    };
  } catch {
    return { status: 'unavailable' };
  }
}

/**
 * Revokes the current Delta session on the server and clears the HttpOnly session cookie.
 * Never deletes saved comments, likes, My List, notification preferences, or history.
 */
export async function logoutDeltaSession(sessionToken?: string | null): Promise<void> {
  const apiBase = resolveBackendApiBaseUrl();
  const headers: Record<string, string> = {
    [DELTA_CSRF_HEADER_NAME]: DELTA_CSRF_HEADER_VALUE,
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  try {
    await fetch(`${apiBase}/api/delta/logout`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    // Local sign-out proceeds even if offline or older backend does not yet expose /api/delta/logout
  }
}

/**
 * Refreshes the verified Delta user's display profile (avatar, nickname, balance) on the backend
 * strictly scoped to the bearer session owner.
 */
export async function syncDeltaProfileWithBackend(
  sessionToken: string,
  patch: { nickname?: string; avatar?: string; balance?: string }
): Promise<DeltaVerifiedUser | null> {
  if (!sessionToken) return null;
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify(patch),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { ok?: boolean; user?: DeltaVerifiedUser };
    return payload.ok && payload.user?.did
      ? { ...payload.user, avatar: safeAvatarUrl(payload.user.avatar) }
      : null;
  } catch {
    return null;
  }
}

export async function fetchDeltaCloudComments(
  contentType: CommentItem['contentType'],
  contentId: string,
  opts?: { includeHidden?: boolean; bearerToken?: string | null }
): Promise<CommentItem[]> {
  const apiBase = resolveBackendApiBaseUrl();
  const params = new URLSearchParams({ contentType, contentId });
  if (opts?.includeHidden) params.set('includeHidden', 'true');
  const headers: Record<string, string> = {};
  if (opts?.bearerToken) {
    headers.Authorization = `Bearer ${opts.bearerToken}`;
  }
  const response = await fetch(`${apiBase}/api/delta/comments?${params.toString()}`, { headers });
  if (!response.ok) return [];
  const payload = (await response.json()) as { comments?: CommentItem[] };
  return Array.isArray(payload.comments) ? payload.comments : [];
}

export async function fetchAllDeltaCloudCommentsForAdmin(
  bearerToken: string
): Promise<CommentItem[]> {
  if (!bearerToken) return [];
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/admin/delta-comments`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as { comments?: CommentItem[] };
  return Array.isArray(payload.comments) ? payload.comments : [];
}

export async function createDeltaCloudComment(
  sessionToken: string,
  input: {
    contentType: CommentItem['contentType'];
    contentId: string;
    parentId?: string;
    body: string;
    clientRequestId?: string;
  }
): Promise<CommentItem> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify(input),
  });
  const payload = (await response.json()) as { comment?: CommentItem; error?: string };
  if (!response.ok || !payload.comment) {
    throw new Error(payload.error || 'Unable to post comment right now.');
  }
  return payload.comment;
}

export async function editDeltaCloudComment(
  sessionToken: string,
  commentId: string,
  body: string
): Promise<CommentItem> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ body }),
  });
  const payload = (await response.json()) as { comment?: CommentItem; error?: string };
  if (!response.ok || !payload.comment) {
    throw new Error(payload.error || 'Unable to update comment.');
  }
  return payload.comment;
}

export async function moderateDeltaCloudComment(
  bearerToken: string,
  commentId: string,
  status: 'visible' | 'hidden'
): Promise<CommentItem> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify({ status }),
  });
  const payload = (await response.json()) as { comment?: CommentItem; error?: string };
  if (!response.ok || !payload.comment) {
    throw new Error(payload.error || 'Unable to moderate comment.');
  }
  return payload.comment;
}

export async function deleteDeltaCloudComment(
  bearerToken: string,
  commentId: string
): Promise<void> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Unable to delete comment.');
  }
}

export async function fetchDeltaCloudLikedKeys(sessionToken: string): Promise<Set<string>> {
  if (!sessionToken) return new Set();
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/likes`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!response.ok) return new Set();
    const payload = (await response.json()) as { likedKeys?: string[] };
    return new Set(Array.isArray(payload.likedKeys) ? payload.likedKeys : []);
  } catch {
    return new Set();
  }
}

export async function fetchDeltaCloudLikeCounts(): Promise<Record<string, number>> {
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/likes/counts`);
    if (!response.ok) return {};
    const payload = (await response.json()) as { counts?: Record<string, number> };
    return payload.counts && typeof payload.counts === 'object' ? payload.counts : {};
  } catch {
    return {};
  }
}

export async function toggleDeltaCloudLike(
  sessionToken: string,
  contentType: CommentItem['contentType'] | 'comment',
  contentId: string
): Promise<{ liked: boolean; likeKey: string; totalDeltaLikes: number }> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/likes/toggle`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ contentType, contentId }),
  });
  const payload = (await response.json()) as {
    liked?: boolean;
    likeKey?: string;
    totalDeltaLikes?: number;
    error?: string;
  };
  if (!response.ok || typeof payload.liked !== 'boolean' || !payload.likeKey) {
    throw new Error(payload.error || 'Unable to update like.');
  }
  return {
    liked: payload.liked,
    likeKey: payload.likeKey,
    totalDeltaLikes: typeof payload.totalDeltaLikes === 'number' ? payload.totalDeltaLikes : 0,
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

/**
 * Loads notification preferences, read IDs, and deleted IDs strictly for the
 * authenticated Delta bearer session owner.
 */
export async function fetchDeltaNotificationState(
  sessionToken: string
): Promise<DeltaNotificationState | null> {
  if (!sessionToken) return null;
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/notifications/state`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as Partial<DeltaNotificationState>;
    const rawPrefs = payload.notificationPreferences;
    return {
      notificationsEnabled: payload.notificationsEnabled !== false,
      emailUpdatesEnabled: Boolean(payload.emailUpdatesEnabled),
      notificationPreferences: {
        newMovies: rawPrefs?.newMovies !== false,
        newSeries: rawPrefs?.newSeries !== false,
        newSeasons: rawPrefs?.newSeasons !== false,
        newEpisodes: rawPrefs?.newEpisodes !== false,
        newVideos: rawPrefs?.newVideos !== false,
        newNews: rawPrefs?.newNews !== false,
      },
      readIds: Array.isArray(payload.readIds)
        ? payload.readIds.filter((id): id is string => typeof id === 'string')
        : [],
      deletedIds: Array.isArray(payload.deletedIds)
        ? payload.deletedIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

export async function updateDeltaNotificationPreferences(
  sessionToken: string,
  patch: {
    notificationsEnabled?: boolean;
    emailUpdatesEnabled?: boolean;
    notificationPreferences?: Partial<NotificationCategoryPreferences>;
  }
): Promise<DeltaNotificationState> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/notifications/preferences`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify(patch),
  });
  const payload = (await response.json().catch(() => ({}))) as Partial<DeltaNotificationState> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Unable to save notification preferences.');
  }
  const rawPrefs = payload.notificationPreferences;
  return {
    notificationsEnabled: payload.notificationsEnabled !== false,
    emailUpdatesEnabled: Boolean(payload.emailUpdatesEnabled),
    notificationPreferences: {
      newMovies: rawPrefs?.newMovies !== false,
      newSeries: rawPrefs?.newSeries !== false,
      newSeasons: rawPrefs?.newSeasons !== false,
      newEpisodes: rawPrefs?.newEpisodes !== false,
      newVideos: rawPrefs?.newVideos !== false,
      newNews: rawPrefs?.newNews !== false,
    },
    readIds: Array.isArray(payload.readIds)
      ? payload.readIds.filter((id): id is string => typeof id === 'string')
      : [],
    deletedIds: Array.isArray(payload.deletedIds)
      ? payload.deletedIds.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

export async function markDeltaNotificationsRead(
  sessionToken: string,
  ids: string[]
): Promise<void> {
  if (!sessionToken || ids.length === 0) return;
  const apiBase = resolveBackendApiBaseUrl();
  await fetch(`${apiBase}/api/delta/notifications/read`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ ids }),
  });
}

export async function deleteDeltaNotification(
  sessionToken: string,
  notificationId: string
): Promise<void> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(
    `${apiBase}/api/delta/notifications/${encodeURIComponent(notificationId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sessionToken}` },
    }
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Unable to delete notification.');
  }
}

export async function restoreDeltaNotification(
  sessionToken: string,
  notificationId: string
): Promise<void> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(
    `${apiBase}/api/delta/notifications/${encodeURIComponent(notificationId)}/restore`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
    }
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Unable to restore notification.');
  }
}

export async function clearAllDeltaNotifications(
  sessionToken: string,
  ids: string[]
): Promise<string[]> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/notifications/clear`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ ids }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    deletedIds?: string[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Unable to clear notifications.');
  }
  return Array.isArray(payload.deletedIds) ? payload.deletedIds : ids;
}

export async function fetchDeltaMyList(sessionToken: string): Promise<MyListItem[]> {
  if (!sessionToken) return [];
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/mylist`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${sessionToken}` },
  });
  if (!response.ok) return [];
  const payload = (await response.json().catch(() => ({}))) as {
    items?: Array<Omit<MyListItem, 'addedAt'> & { addedAtIso?: string }>;
  };
  if (!Array.isArray(payload.items)) return [];
  return payload.items.map((item) => ({
    id: item.id || `${item.contentType}_${item.contentId}`,
    userId: item.userId,
    contentId: item.contentId,
    contentType: item.contentType,
    title: item.title,
    posterUrl: item.posterUrl,
    releaseYear: item.releaseYear,
    category: item.category,
    duration: item.duration,
    contentRating: item.contentRating,
    addedAt: null,
  }));
}

export async function addDeltaMyListItem(
  sessionToken: string,
  item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>
): Promise<MyListItem> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/delta/mylist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify(item),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    item?: Omit<MyListItem, 'addedAt'>;
    error?: string;
  };
  if (!response.ok || !payload.item) {
    throw new Error(payload.error || 'Unable to save item to My List.');
  }
  return {
    id: payload.item.id || `${item.contentType}_${item.contentId}`,
    userId: payload.item.userId,
    contentId: payload.item.contentId,
    contentType: payload.item.contentType,
    title: payload.item.title,
    posterUrl: payload.item.posterUrl,
    releaseYear: payload.item.releaseYear,
    category: payload.item.category,
    duration: payload.item.duration,
    contentRating: payload.item.contentRating,
    addedAt: null,
  };
}

export async function removeDeltaMyListItem(
  sessionToken: string,
  contentType: 'movie' | 'series' | 'video',
  contentId: string
): Promise<void> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(
    `${apiBase}/api/delta/mylist/${encodeURIComponent(contentType)}/${encodeURIComponent(contentId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sessionToken}` },
    }
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Unable to remove item from My List.');
  }
}

export async function ensureDeltaAnalyticsSession(
  sessionToken: string,
  deviceCategory?: 'desktop' | 'mobile' | 'tablet'
): Promise<void> {
  if (!sessionToken) return;
  const apiBase = resolveBackendApiBaseUrl();
  await fetch(`${apiBase}/api/delta/analytics/session`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify(deviceCategory ? { deviceCategory } : {}),
  }).catch(() => undefined);
}

export async function recordDeltaPageView(sessionToken: string): Promise<void> {
  if (!sessionToken) return;
  const apiBase = resolveBackendApiBaseUrl();
  await fetch(`${apiBase}/api/delta/analytics/page-view`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessionToken}` },
  }).catch(() => undefined);
}

export async function fetchDeltaViewCounts(): Promise<Record<string, number>> {
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/views/counts`);
    if (!response.ok) return {};
    const payload = (await response.json()) as { counts?: Record<string, number> };
    return payload.counts && typeof payload.counts === 'object' ? payload.counts : {};
  } catch {
    return {};
  }
}

export async function recordDeltaContentView(
  sessionToken: string,
  contentType: TrackedContentViewType,
  contentId: string
): Promise<{ recorded: boolean; alreadyViewed: boolean; totalDeltaViews?: number }> {
  if (!sessionToken) return { recorded: false, alreadyViewed: false };
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/analytics/content-view`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ contentType, contentId }),
    });
    if (!response.ok) return { recorded: false, alreadyViewed: false };
    const payload = (await response.json().catch(() => ({}))) as {
      recorded?: boolean;
      alreadyViewed?: boolean;
      totalDeltaViews?: number;
    };
    return {
      recorded: Boolean(payload.recorded),
      alreadyViewed: Boolean(payload.alreadyViewed),
      ...(typeof payload.totalDeltaViews === 'number' && Number.isFinite(payload.totalDeltaViews)
        ? { totalDeltaViews: Math.max(0, Math.floor(payload.totalDeltaViews)) }
        : {}),
    };
  } catch {
    return { recorded: false, alreadyViewed: false };
  }
}

export async function recordDeltaWatchSeconds(
  sessionToken: string,
  deltaSeconds: number
): Promise<void> {
  if (!sessionToken) return;
  const clamped = Math.max(0, Math.min(3600, Math.round(deltaSeconds)));
  if (clamped === 0) return;
  const apiBase = resolveBackendApiBaseUrl();
  await fetch(`${apiBase}/api/delta/analytics/watch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ deltaSeconds: clamped }),
  }).catch(() => undefined);
}

export async function recordDeltaSearchQuery(
  sessionToken: string,
  queryText: string,
  resultsCount: number
): Promise<void> {
  if (!sessionToken) return;
  const clean = queryText.trim().slice(0, 120);
  if (!clean) return;
  const apiBase = resolveBackendApiBaseUrl();
  await fetch(`${apiBase}/api/delta/analytics/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ query: clean, resultsCount: Math.max(0, Math.round(resultsCount)) }),
  }).catch(() => undefined);
}

export async function fetchDeltaAnalyticsForAdmin(
  bearerToken: string | null
): Promise<DeltaAnalyticsPayload | null> {
  if (!bearerToken) return null;
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/admin/delta-analytics`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as Partial<DeltaAnalyticsPayload>;
    return {
      users: Array.isArray(payload.users) ? payload.users : [],
      sessions: Array.isArray(payload.sessions) ? payload.sessions : [],
      searchLogs: Array.isArray(payload.searchLogs) ? payload.searchLogs : [],
      contentViews: Array.isArray(payload.contentViews) ? payload.contentViews : [],
      viewCountsByKey:
        payload.viewCountsByKey && typeof payload.viewCountsByKey === 'object'
          ? payload.viewCountsByKey
          : {},
    };
  } catch {
    return null;
  }
}

/**
 * Checks whether the official Delta Rewarded Ads SDK method (`window.delta.showAdPlusReward`)
 * is available in the current WebView environment.
 */
export function isDeltaRewardedAdSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.delta === 'object' &&
    window.delta !== null &&
    typeof window.delta.showAdPlusReward === 'function'
  );
}

/**
 * Resolves the public numeric Delta DApp ID used by `window.delta.showAdPlusReward(dappId)`.
 * Priority: runtime `window.delta.AppId` -> backend `DELTA_APP_ID` -> `VITE_DELTA_APP_ID` -> `65`.
 * Never uses or exposes private credentials or access tokens.
 */
export async function resolveDeltaRewardedAdAppId(configAppId?: number | null): Promise<number> {
  const hostAppId = await getDeltaHostAppId();
  if (typeof hostAppId === 'number' && Number.isInteger(hostAppId) && hostAppId > 0) {
    return hostAppId;
  }
  if (typeof configAppId === 'number' && Number.isInteger(configAppId) && configAppId > 0) {
    return configAppId;
  }
  const envRaw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_DELTA_APP_ID === 'string'
      ? import.meta.env.VITE_DELTA_APP_ID.trim()
      : '';
  if (/^\d+$/.test(envRaw)) {
    const parsed = Number(envRaw);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return DEFAULT_DELTA_APP_ID;
}

export async function fetchDeltaRewardedAdConfig(): Promise<DeltaRewardedAdConfig> {
  const fallback: DeltaRewardedAdConfig = {
    enabled: true,
    showOnHome: true,
    appId: DEFAULT_DELTA_APP_ID,
  };
  const apiBase = resolveBackendApiBaseUrl();
  try {
    const response = await fetch(`${apiBase}/api/delta/ads/config`, {
      method: 'GET',
    });
    if (!response.ok) return fallback;
    const payload = (await response.json()) as Partial<DeltaRewardedAdConfig>;
    return {
      enabled: typeof payload.enabled === 'boolean' ? payload.enabled : true,
      showOnHome: typeof payload.showOnHome === 'boolean' ? payload.showOnHome : true,
      appId:
        typeof payload.appId === 'number' && Number.isInteger(payload.appId) && payload.appId > 0
          ? payload.appId
          : DEFAULT_DELTA_APP_ID,
    };
  } catch {
    return fallback;
  }
}

export async function saveDeltaRewardedAdConfig(
  bearerToken: string,
  input: { enabled?: boolean; showOnHome?: boolean }
): Promise<DeltaRewardedAdConfig> {
  const apiBase = resolveBackendApiBaseUrl();
  const response = await fetch(`${apiBase}/api/admin/delta-ads/config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify(input),
  });
  const payload = (await response.json().catch(() => ({}))) as Partial<DeltaRewardedAdConfig> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Unable to update Watch Ad settings.');
  }
  return {
    enabled: typeof payload.enabled === 'boolean' ? payload.enabled : true,
    showOnHome: typeof payload.showOnHome === 'boolean' ? payload.showOnHome : true,
    appId:
      typeof payload.appId === 'number' && Number.isInteger(payload.appId) && payload.appId > 0
        ? payload.appId
        : DEFAULT_DELTA_APP_ID,
  };
}
