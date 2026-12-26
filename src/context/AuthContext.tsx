import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithCustomToken, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAILS,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { clampString, detectDeviceCategory, safeAvatarUrl, safeUrl } from '../lib/sanitize';
import { ensureAnalyticsSession } from '../services/firestoreService';
import {
  ensureDeltaAnalyticsSession,
  fetchDeltaAccountInfo,
  fetchDeltaNotificationState,
  fetchDeltaProfileByDid,
  hasDeltaExplicitSignOut,
  isDeltaEnvironment,
  logoutDeltaSession,
  refreshDeltaSession,
  requestDeltaIdentToken,
  restoreDeltaSession,
  restoreDeltaSessionFromFirebase,
  setDeltaExplicitSignOut,
  syncDeltaProfileWithBackend,
  updateDeltaNotificationPreferences,
  verifyDeltaTokenWithBackend,
} from '../services/deltaAuthService';
import {
  DELTA_SUPER_ADMIN_DID,
  type AdminRole,
  type DeltaAuthState,
  type DeltaCloudBridgeMode,
  type DeltaNotificationState,
  type DeltaVerifiedUser,
  type NotificationCategoryPreferences,
  type ThemeMode,
  type UserProfile,
} from '../types';
import { useTheme } from './ThemeContext';
import { useI18n } from '../i18n/i18nContext';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationCategoryPreferences = {
  newMovies: true,
  newSeries: true,
  newSeasons: true,
  newEpisodes: true,
  newVideos: true,
  newNews: true,
};

export function resolveNotificationPreferences(
  profile?: Pick<UserProfile, 'notificationPreferences'> | null
): NotificationCategoryPreferences {
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(profile?.notificationPreferences || {}),
  };
}

export type ProfilePreferencePatch = Partial<
  Pick<
    UserProfile,
    | 'displayName'
    | 'username'
    | 'photoURL'
    | 'theme'
    | 'language'
    | 'notificationsEnabled'
    | 'emailUpdatesEnabled'
    | 'privacyShowHistory'
  >
> & {
  notificationPreferences?: Partial<NotificationCategoryPreferences>;
};

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  adminRole: AdminRole | null;
  isSuperAdmin: boolean;
  isContentAdmin: boolean;
  isAnalyticsAdmin: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isDeltaEnv: boolean;
  deltaUser: DeltaVerifiedUser | null;
  deltaAuthState: DeltaAuthState;
  deltaAuthError: string | null;
  deltaAuthAttempted: boolean;
  deltaSessionToken: string | null;
  cloudBridgeMode: DeltaCloudBridgeMode;
  isCloudSessionReady: boolean;
  isDeltaVerifiedFirebase: boolean;
  canQueryAdminFirestore: boolean;
  isDeltaSuperAdmin: boolean;
  canAccessAdminStudio: boolean;
  effectiveDisplayName: string;
  effectiveAvatarUrl: string;
  effectiveUserId: string | null;
  effectiveLikeOwnerId: string | null;
  effectiveNotificationsEnabled: boolean;
  effectiveEmailUpdatesEnabled: boolean;
  effectiveNotificationPreferences: NotificationCategoryPreferences;
  deltaProfileLoading: boolean;
  bootstrapDeltaAuth: () => Promise<void>;
  startDeltaAuth: () => Promise<void>;
  getDeltaSessionToken: () => string | null;
  getAdminBearerToken: () => Promise<string | null>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfilePreferences: (patch: ProfilePreferencePatch) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  profileRef.current = profile;
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Delta Mini App environment state (tokens held in memory only, never localStorage)
  const [isDeltaEnv, setIsDeltaEnv] = useState<boolean>(() => isDeltaEnvironment());
  const [deltaUser, setDeltaUser] = useState<DeltaVerifiedUser | null>(null);
  const [deltaAuthState, setDeltaAuthState] = useState<DeltaAuthState>('idle');
  const [deltaAuthError, setDeltaAuthError] = useState<string | null>(null);
  const [deltaAuthAttempted, setDeltaAuthAttempted] = useState(false);
  const [deltaSessionToken, setDeltaSessionToken] = useState<string | null>(null);
  const [cloudBridgeMode, setCloudBridgeMode] = useState<DeltaCloudBridgeMode>('none');
  const [isDeltaVerifiedFirebase, setIsDeltaVerifiedFirebase] = useState(false);
  const [hasFirebaseDeltaSuperAdminClaim, setHasFirebaseDeltaSuperAdminClaim] = useState(false);
  const [deltaProfileLoading, setDeltaProfileLoading] = useState(false);
  const [deltaNotificationPrefs, setDeltaNotificationPrefs] = useState<
    Pick<DeltaNotificationState, 'notificationsEnabled' | 'emailUpdatesEnabled' | 'notificationPreferences'>
  >({
    notificationsEnabled: true,
    emailUpdatesEnabled: false,
    notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
  });
  const deltaNotificationPrefsRef = useRef(deltaNotificationPrefs);
  deltaNotificationPrefsRef.current = deltaNotificationPrefs;
  const deltaSessionTokenRef = useRef<string | null>(null);
  const deltaAuthInFlightRef = useRef(false);
  const deltaLastRefreshAtRef = useRef<number>(0);
  const deltaUserRef = useRef<DeltaVerifiedUser | null>(null);
  deltaUserRef.current = deltaUser;
  const authReadyRef = useRef(false);
  const authReadyWaitersRef = useRef<Array<() => void>>([]);

  const { theme, setTheme } = useTheme();
  const { language, setLanguage } = useI18n();

  useEffect(() => {
    if (isDeltaEnv) return;
    const checkAndEnable = () => {
      if (isDeltaEnvironment()) {
        setIsDeltaEnv(true);
      }
    };
    checkAndEnable();
    // Official Delta WebView plugin dispatches CustomEvent('deltaReady') after injecting window.delta
    const onDeltaReady = () => checkAndEnable();
    window.addEventListener('deltaReady', onDeltaReady);
    // Fallback re-check in case window.delta is injected before listener attaches or without firing the event
    const timer = window.setTimeout(checkAndEnable, 600);
    return () => {
      window.removeEventListener('deltaReady', onDeltaReady);
      window.clearTimeout(timer);
    };
  }, [isDeltaEnv]);

  const resolveAdminRole = useCallback(async (fbUser: User): Promise<AdminRole | null> => {
    if (!fbUser.emailVerified) return null;
    const email = (fbUser.email || '').trim();
    if (BOOTSTRAP_ADMIN_EMAILS.some((e) => e.toLowerCase() === email.toLowerCase())) {
      return 'super_admin';
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
      if (adminSnap.exists()) {
        const role = adminSnap.data()?.role as AdminRole;
        if (role === 'super_admin' || role === 'content_admin' || role === 'analytics_admin') {
          return role;
        }
      }
    } catch {
      // Not an admin
    }
    return null;
  }, []);

  const syncUserDocument = useCallback(
    async (fbUser: User) => {
      const ref = doc(db, 'users', fbUser.uid);
      let isNewUser = false;
      let isDeltaVerifiedFb = false;
      let isDeltaSuperAdminClaim = false;
      try {
        if (!fbUser.emailVerified) {
          const tokenRes = await fbUser.getIdTokenResult().catch(() => null);
          isDeltaVerifiedFb =
            tokenRes?.claims?.deltaVerified === true && typeof tokenRes?.claims?.deltaDid === 'string';
          isDeltaSuperAdminClaim = isDeltaVerifiedFb && tokenRes?.claims?.deltaSuperAdmin === true;
        }
        setIsDeltaVerifiedFirebase(isDeltaVerifiedFb);
        setHasFirebaseDeltaSuperAdminClaim(isDeltaSuperAdminClaim);
        const canWriteUserDoc = fbUser.emailVerified || isDeltaVerifiedFb;
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          const existingPrefs = data.notificationPreferences;
          const resolvedPrefs = resolveNotificationPreferences(data);
          const needsBackfill =
            !existingPrefs ||
            existingPrefs.newMovies === undefined ||
            existingPrefs.newSeries === undefined ||
            existingPrefs.newSeasons === undefined ||
            existingPrefs.newEpisodes === undefined ||
            existingPrefs.newVideos === undefined ||
            existingPrefs.newNews === undefined;

          setProfile({
            ...data,
            notificationPreferences: resolvedPrefs,
          });
          if (data.theme === 'dark' || data.theme === 'light') {
            setTheme(data.theme);
          }
          if (data.language) {
            setLanguage(data.language);
          }
          if (canWriteUserDoc) {
            const updatePayload: Record<string, unknown> = {
              lastActiveAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (needsBackfill) {
              updatePayload.notificationPreferences = resolvedPrefs;
            }
            await updateDoc(ref, updatePayload).catch(() => undefined);
          }
        } else if (canWriteUserDoc) {
          isNewUser = true;
          const activeDelta = isDeltaVerifiedFb ? deltaUserRef.current : null;
          const fallbackName =
            activeDelta?.username ||
            fbUser.displayName ||
            (fbUser.email ? fbUser.email.split('@')[0] : 'Member');
          const defaultUsername = fallbackName
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, '')
            .slice(0, 24) || `user_${fbUser.uid.slice(0, 6)}`;
          const newProfile = {
            uid: fbUser.uid,
            email: clampString(fbUser.email || '', 254),
            displayName: clampString(fallbackName, 100),
            username: clampString(defaultUsername, 60),
            photoURL: safeUrl(activeDelta?.avatar || fbUser.photoURL),
            theme: theme as ThemeMode,
            language,
            notificationsEnabled: true,
            emailUpdatesEnabled: false,
            notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
            privacyShowHistory: true,
            vipStatus: 'none' as const,
            vipExpiresAt: '',
            authProvider: isDeltaVerifiedFb ? 'delta' : 'google',
            lastActiveAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, newProfile);
          setProfile({
            ...newProfile,
            lastActiveAt: null,
            createdAt: null,
            updatedAt: null,
          });
        }
        const role = await resolveAdminRole(fbUser);
        setAdminRole(role);
        if (fbUser.emailVerified || isDeltaVerifiedFb) {
          await ensureAnalyticsSession(fbUser.uid, isNewUser);
        }
      } catch (err) {
        console.error('Failed syncing user profile:', err);
        const role = await resolveAdminRole(fbUser);
        setAdminRole(role);
      }
    },
    // Intentionally omit theme/language so toggling theme doesn't re-bootstrap auth
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resolveAdminRole, setLanguage, setTheme]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        await syncUserDocument(fbUser);
      } else {
        setProfile(null);
        setAdminRole(null);
        setIsDeltaVerifiedFirebase(false);
        setHasFirebaseDeltaSuperAdminClaim(false);
      }
      if (!authReadyRef.current) {
        authReadyRef.current = true;
        const waiters = authReadyWaitersRef.current.splice(0);
        waiters.forEach((resolve) => resolve());
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncUserDocument]);

  const hydrateVerifiedDeltaSession = useCallback(
    async (params: {
      sessionToken: string;
      cloudBridgeMode: DeltaCloudBridgeMode;
      firebaseCustomToken?: string;
      user: DeltaVerifiedUser;
      dAppIdentToken?: { did: string; token: string };
    }) => {
      const prevDid = deltaUserRef.current?.did;
      if (prevDid && prevDid !== params.user.did && auth.currentUser) {
        // Switching Delta accounts: clear previous Firebase session cleanly
        await signOut(auth).catch(() => undefined);
        setProfile(null);
        setAdminRole(null);
      }

      deltaSessionTokenRef.current = params.sessionToken;
      deltaLastRefreshAtRef.current = Date.now();
      setDeltaSessionToken(params.sessionToken);
      setCloudBridgeMode(params.cloudBridgeMode);

      // Reset per-account notification prefs cleanly before loading verified account state
      setDeltaNotificationPrefs({
        notificationsEnabled: true,
        emailUpdatesEnabled: false,
        notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
      });

      // Immediately expose the server-verified user identity
      let enrichedUser: DeltaVerifiedUser = {
        ...params.user,
        avatar: safeAvatarUrl(params.user.avatar),
      };
      setDeltaUser(enrichedUser);
      setDeltaAuthState('authenticated');
      setDeltaAuthError(null);
      setDeltaProfileLoading(true);

      // Enrich profile & load per-user notification state in parallel:
      // 1) window.delta.getDAppAcctInfo() -> balance, uid (only when fresh SDK token is present)
      // 2) window.delta.listAvatarNickname([verifiedDID]) -> real nickname, avatarSrc/avatar
      // 3) GET /api/delta/notifications/state -> verified per-DID notification preferences
      // Failures never drop or replace the verified identity.
      const [acctInfo, profileInfo, notifState] = await Promise.all([
        params.dAppIdentToken ? fetchDeltaAccountInfo(params.dAppIdentToken) : Promise.resolve(null),
        fetchDeltaProfileByDid(params.user.did),
        fetchDeltaNotificationState(params.sessionToken),
      ]);
      void ensureDeltaAnalyticsSession(params.sessionToken, detectDeviceCategory());
      setDeltaProfileLoading(false);

      // Guard against stale async result if user switched accounts or logged out
      if (deltaSessionTokenRef.current !== params.sessionToken) {
        return;
      }

      if (notifState) {
        setDeltaNotificationPrefs({
          notificationsEnabled: notifState.notificationsEnabled,
          emailUpdatesEnabled: notifState.emailUpdatesEnabled,
          notificationPreferences: { ...notifState.notificationPreferences },
        });
      }

      const nextNickname = profileInfo?.nickname || enrichedUser.username;
      const nextAvatar = safeAvatarUrl(profileInfo?.avatar || enrichedUser.avatar);
      const nextBalance = acctInfo?.balance ?? enrichedUser.balance;
      const nextUid = enrichedUser.uid || acctInfo?.uid || '';

      const profileChanged =
        nextNickname !== enrichedUser.username ||
        nextAvatar !== enrichedUser.avatar ||
        nextBalance !== enrichedUser.balance ||
        nextUid !== enrichedUser.uid;

      if (profileChanged) {
        enrichedUser = {
          ...enrichedUser,
          uid: nextUid,
          username: nextNickname,
          avatar: nextAvatar,
          ...(nextBalance !== undefined ? { balance: nextBalance } : {}),
        };
        setDeltaUser(enrichedUser);
        const synced = await syncDeltaProfileWithBackend(params.sessionToken, {
          nickname: nextNickname,
          avatar: nextAvatar,
          ...(nextBalance !== undefined ? { balance: nextBalance } : {}),
        });
        if (synced && deltaSessionTokenRef.current === params.sessionToken) {
          setDeltaUser((prev) =>
            prev && prev.did === synced.did
              ? {
                  ...prev,
                  ...synced,
                  avatar: safeAvatarUrl(synced.avatar || prev.avatar),
                }
              : prev
          );
        }
      }

      // Complete official Firebase Custom Auth bridge automatically if the backend
      // minted a signed Firebase Custom Token (FIREBASE_SERVICE_ACCOUNT_JSON configured).
      if (params.firebaseCustomToken && auth.currentUser?.uid !== `delta_${params.user.did}`) {
        try {
          await signInWithCustomToken(auth, params.firebaseCustomToken);
        } catch {
          // Keep verified Render session bridge active if client Firebase custom token sign-in fails
          setCloudBridgeMode('render_session_bridge');
        }
      }
    },
    []
  );

  const startDeltaAuth = useCallback(async () => {
    if (deltaAuthInFlightRef.current) return;
    if (deltaSessionTokenRef.current && deltaUserRef.current?.verified) {
      return;
    }
    if (!isDeltaEnvironment()) {
      setIsDeltaEnv(false);
      return;
    }
    setDeltaExplicitSignOut(false);
    setIsDeltaEnv(true);
    setDeltaAuthAttempted(true);
    deltaAuthInFlightRef.current = true;
    setDeltaAuthState('authenticating');
    setDeltaAuthError(null);
    deltaSessionTokenRef.current = null;
    setDeltaSessionToken(null);
    setCloudBridgeMode('none');

    try {
      const attemptAuth = async (): Promise<
        | { outcome: 'cancelled' }
        | {
            outcome: 'verified';
            sessionToken: string;
            cloudBridgeMode: DeltaCloudBridgeMode;
            firebaseCustomToken?: string;
            user: DeltaVerifiedUser;
            dAppIdentToken: { did: string; token: string };
          }
        | { outcome: 'unverified'; message: string }
        | { outcome: 'failed'; message: string; errorCode?: string }
      > => {
        const tokenResult = await requestDeltaIdentToken();
        if (!tokenResult) {
          return { outcome: 'cancelled' };
        }
        const verification = await verifyDeltaTokenWithBackend(tokenResult);
        if (verification.status === 'verified') {
          return {
            outcome: 'verified',
            sessionToken: verification.sessionToken,
            cloudBridgeMode: verification.cloudBridgeMode,
            firebaseCustomToken: verification.firebaseCustomToken,
            user: verification.user,
            dAppIdentToken: tokenResult.dAppIdentToken,
          };
        }
        if (verification.status === 'unverified') {
          return { outcome: 'unverified', message: verification.message };
        }
        return {
          outcome: 'failed',
          message: verification.message,
          errorCode: verification.errorCode,
        };
      };

      let result = await attemptAuth();

      // If the backend reports the token genuinely expired, request one fresh token from
      // the Delta SDK and immediately verify it with the backend (never bypass or loop).
      if (result.outcome === 'failed' && result.errorCode === 'token_expired') {
        result = await attemptAuth();
      }

      if (result.outcome === 'verified') {
        await hydrateVerifiedDeltaSession({
          sessionToken: result.sessionToken,
          cloudBridgeMode: result.cloudBridgeMode,
          firebaseCustomToken: result.firebaseCustomToken,
          user: result.user,
          dAppIdentToken: result.dAppIdentToken,
        });
      } else if (result.outcome === 'cancelled') {
        setDeltaUser(null);
        setDeltaSessionToken(null);
        setCloudBridgeMode('none');
        setDeltaAuthState('cancelled');
        setDeltaAuthError('Delta sign-in was cancelled or returned no identity token. Tap Retry to sign in.');
      } else if (result.outcome === 'unverified') {
        setDeltaUser(null);
        setDeltaSessionToken(null);
        setCloudBridgeMode('none');
        setDeltaAuthState('unverified');
        setDeltaAuthError(result.message);
      } else {
        setDeltaUser(null);
        setDeltaSessionToken(null);
        setCloudBridgeMode('none');
        setDeltaAuthState('error');
        setDeltaAuthError(result.message);
      }
    } catch {
      setDeltaUser(null);
      setDeltaSessionToken(null);
      setCloudBridgeMode('none');
      setDeltaAuthState('error');
      setDeltaAuthError('Unable to complete Delta sign-in right now. Please try again.');
    } finally {
      deltaAuthInFlightRef.current = false;
    }
  }, [hydrateVerifiedDeltaSession]);

  /**
   * Startup boot inside Delta Mini App:
   * 1) If the user explicitly signed out, stay signed out until they tap Sign In.
   * 2) Otherwise restore the active server-verified HttpOnly session silently (no auth prompt).
   * 3) Only call `window.delta.authByIdentToken()` if no valid persisted session exists.
   */
  const bootstrapDeltaAuth = useCallback(async () => {
    if (deltaAuthInFlightRef.current) return;
    if (deltaSessionTokenRef.current && deltaUserRef.current?.verified) return;
    if (!isDeltaEnvironment()) {
      setIsDeltaEnv(false);
      return;
    }
    setIsDeltaEnv(true);
    setDeltaAuthAttempted(true);

    if (hasDeltaExplicitSignOut()) {
      setDeltaAuthState('idle');
      setDeltaAuthError(null);
      return;
    }

    deltaAuthInFlightRef.current = true;
    setDeltaAuthState('authenticating');
    setDeltaAuthError(null);
    let restored = false;
    try {
      let existing = await restoreDeltaSession();
      if (!existing && !hasDeltaExplicitSignOut()) {
        // Wait for Firebase Auth IndexedDB persistence to settle before falling back to an interactive prompt.
        if (!authReadyRef.current) {
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, 2500);
            authReadyWaitersRef.current.push(() => {
              window.clearTimeout(timer);
              resolve();
            });
          });
        }
        const fbUser = auth.currentUser;
        if (fbUser && !hasDeltaExplicitSignOut()) {
          const tokenRes = await fbUser.getIdTokenResult().catch(() => null);
          const deltaDidClaim =
            typeof tokenRes?.claims?.deltaDid === 'string' ? tokenRes.claims.deltaDid.trim() : '';
          if (
            tokenRes?.claims?.deltaVerified === true &&
            deltaDidClaim &&
            fbUser.uid === `delta_${deltaDidClaim}`
          ) {
            const idToken = await fbUser.getIdToken().catch(() => '');
            if (idToken) {
              existing = await restoreDeltaSessionFromFirebase(idToken);
            }
          }
        }
      }
      if (existing && !hasDeltaExplicitSignOut()) {
        restored = true;
        await hydrateVerifiedDeltaSession({
          sessionToken: existing.sessionToken,
          cloudBridgeMode: existing.cloudBridgeMode,
          firebaseCustomToken: existing.firebaseCustomToken,
          user: existing.user,
        });
      }
    } catch {
      restored = false;
    } finally {
      deltaAuthInFlightRef.current = false;
    }

    if (!restored && !hasDeltaExplicitSignOut()) {
      await startDeltaAuth();
    }
  }, [hydrateVerifiedDeltaSession, startDeltaAuth]);

  // Silently extend active Delta sessions when returning to the Mini App after >= 30 min.
  // If the server reports the session is invalid/revoked (401), clear local state cleanly.
  useEffect(() => {
    if (!isDeltaEnv || !deltaSessionToken) return;
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const activeToken = deltaSessionTokenRef.current;
      if (!activeToken) return;
      if (Date.now() - deltaLastRefreshAtRef.current < 30 * 60 * 1000) return;
      void refreshDeltaSession(activeToken).then((res) => {
        if (deltaSessionTokenRef.current !== activeToken) return;
        if (res.status === 'ok') {
          deltaSessionTokenRef.current = res.session.sessionToken;
          deltaLastRefreshAtRef.current = Date.now();
          setDeltaSessionToken(res.session.sessionToken);
          setCloudBridgeMode(res.session.cloudBridgeMode);
          setDeltaUser((prev) =>
            prev && prev.did === res.session.user.did
              ? {
                  ...prev,
                  ...res.session.user,
                  avatar: safeAvatarUrl(res.session.user.avatar || prev.avatar),
                }
              : res.session.user
          );
        } else if (res.status === 'unauthorized') {
          deltaSessionTokenRef.current = null;
          setDeltaSessionToken(null);
          setDeltaUser(null);
          setCloudBridgeMode('none');
          setDeltaAuthState('idle');
          setDeltaAuthError('Your Delta session expired. Please sign in again.');
        }
      });
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [deltaSessionToken, isDeltaEnv]);

  const getDeltaSessionToken = useCallback((): string | null => {
    return deltaSessionTokenRef.current;
  }, []);

  const getAdminBearerToken = useCallback(async (): Promise<string | null> => {
    if (isDeltaEnv) {
      if (
        deltaUser?.verified === true &&
        deltaUser.did === DELTA_SUPER_ADMIN_DID &&
        deltaUser.isSuperAdmin === true &&
        deltaSessionTokenRef.current
      ) {
        return deltaSessionTokenRef.current;
      }
      return null;
    }
    if (user && user.emailVerified) {
      try {
        return await user.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [deltaUser, isDeltaEnv, user]);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    const activeToken = deltaSessionTokenRef.current;
    if (isDeltaEnv || activeToken) {
      setDeltaExplicitSignOut(true);
    }
    deltaSessionTokenRef.current = null;
    deltaLastRefreshAtRef.current = 0;
    setDeltaSessionToken(null);
    setCloudBridgeMode('none');
    setDeltaProfileLoading(false);
    setDeltaUser(null);
    setDeltaAuthState('idle');
    setDeltaAuthError(null);
    setDeltaNotificationPrefs({
      notificationsEnabled: true,
      emailUpdatesEnabled: false,
      notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
    });
    if (activeToken || isDeltaEnv) {
      await logoutDeltaSession(activeToken);
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
    setProfile(null);
    setAdminRole(null);
    setIsDeltaVerifiedFirebase(false);
    setHasFirebaseDeltaSuperAdminClaim(false);
  }, [isDeltaEnv]);

  const updateProfilePreferences = useCallback(
    async (patch: ProfilePreferencePatch) => {
      if (patch.theme) setTheme(patch.theme);
      if (patch.language) setLanguage(patch.language);

      const isNotifPatch =
        patch.notificationsEnabled !== undefined ||
        patch.emailUpdatesEnabled !== undefined ||
        patch.notificationPreferences !== undefined;

      const activeDeltaToken = deltaSessionTokenRef.current;
      if (isNotifPatch && activeDeltaToken && deltaUserRef.current?.verified) {
        const currentDelta = deltaNotificationPrefsRef.current;
        const mergedDeltaPrefs: NotificationCategoryPreferences = patch.notificationPreferences
          ? {
              newMovies: Boolean(
                patch.notificationPreferences.newMovies ?? currentDelta.notificationPreferences.newMovies
              ),
              newSeries: Boolean(
                patch.notificationPreferences.newSeries ?? currentDelta.notificationPreferences.newSeries
              ),
              newSeasons: Boolean(
                patch.notificationPreferences.newSeasons ?? currentDelta.notificationPreferences.newSeasons
              ),
              newEpisodes: Boolean(
                patch.notificationPreferences.newEpisodes ?? currentDelta.notificationPreferences.newEpisodes
              ),
              newVideos: Boolean(
                patch.notificationPreferences.newVideos ?? currentDelta.notificationPreferences.newVideos
              ),
              newNews: Boolean(
                patch.notificationPreferences.newNews ?? currentDelta.notificationPreferences.newNews
              ),
            }
          : currentDelta.notificationPreferences;
        const nextDeltaState = {
          notificationsEnabled:
            patch.notificationsEnabled !== undefined
              ? Boolean(patch.notificationsEnabled)
              : currentDelta.notificationsEnabled,
          emailUpdatesEnabled:
            patch.emailUpdatesEnabled !== undefined
              ? Boolean(patch.emailUpdatesEnabled)
              : currentDelta.emailUpdatesEnabled,
          notificationPreferences: mergedDeltaPrefs,
        };
        deltaNotificationPrefsRef.current = nextDeltaState;
        setDeltaNotificationPrefs(nextDeltaState);

        try {
          const saved = await updateDeltaNotificationPreferences(activeDeltaToken, {
            ...(patch.notificationsEnabled !== undefined
              ? { notificationsEnabled: Boolean(patch.notificationsEnabled) }
              : {}),
            ...(patch.emailUpdatesEnabled !== undefined
              ? { emailUpdatesEnabled: Boolean(patch.emailUpdatesEnabled) }
              : {}),
            ...(patch.notificationPreferences !== undefined
              ? { notificationPreferences: mergedDeltaPrefs }
              : {}),
          });
          if (deltaSessionTokenRef.current === activeDeltaToken) {
            const confirmed = {
              notificationsEnabled: saved.notificationsEnabled,
              emailUpdatesEnabled: saved.emailUpdatesEnabled,
              notificationPreferences: { ...saved.notificationPreferences },
            };
            deltaNotificationPrefsRef.current = confirmed;
            setDeltaNotificationPrefs(confirmed);
          }
        } catch (err) {
          deltaNotificationPrefsRef.current = currentDelta;
          setDeltaNotificationPrefs(currentDelta);
          throw err;
        }
      }

      if (!user) return;
      let isDeltaVerifiedFb = false;
      if (!user.emailVerified) {
        const tokenRes = await user.getIdTokenResult().catch(() => null);
        isDeltaVerifiedFb = tokenRes?.claims?.deltaVerified === true;
      }
      if (!user.emailVerified && !isDeltaVerifiedFb) return;

      const path = `users/${user.uid}`;
      try {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.displayName !== undefined) payload.displayName = clampString(patch.displayName, 100);
        if (patch.username !== undefined) payload.username = clampString(patch.username, 60);
        if (patch.photoURL !== undefined) payload.photoURL = safeUrl(patch.photoURL);
        if (patch.theme !== undefined) payload.theme = patch.theme;
        if (patch.language !== undefined) payload.language = clampString(patch.language, 20);
        if (patch.notificationsEnabled !== undefined) payload.notificationsEnabled = Boolean(patch.notificationsEnabled);
        if (patch.emailUpdatesEnabled !== undefined) payload.emailUpdatesEnabled = Boolean(patch.emailUpdatesEnabled);
        if (patch.privacyShowHistory !== undefined) payload.privacyShowHistory = Boolean(patch.privacyShowHistory);

        let mergedNotifPrefs: NotificationCategoryPreferences | undefined;
        if (patch.notificationPreferences !== undefined) {
          const current = resolveNotificationPreferences(profileRef.current);
          mergedNotifPrefs = {
            newMovies: Boolean(patch.notificationPreferences.newMovies ?? current.newMovies),
            newSeries: Boolean(patch.notificationPreferences.newSeries ?? current.newSeries),
            newSeasons: Boolean(patch.notificationPreferences.newSeasons ?? current.newSeasons),
            newEpisodes: Boolean(patch.notificationPreferences.newEpisodes ?? current.newEpisodes),
            newVideos: Boolean(patch.notificationPreferences.newVideos ?? current.newVideos),
            newNews: Boolean(patch.notificationPreferences.newNews ?? current.newNews),
          };
          payload.notificationPreferences = mergedNotifPrefs;
        }

        const nextProfile = profileRef.current
          ? {
              ...profileRef.current,
              ...patch,
              notificationPreferences: mergedNotifPrefs ?? profileRef.current.notificationPreferences,
            }
          : profileRef.current;
        if (nextProfile) {
          profileRef.current = nextProfile;
          setProfile(nextProfile);
        }

        await updateDoc(doc(db, 'users', user.uid), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [setLanguage, setTheme, user]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      setProfile({
        ...data,
        notificationPreferences: resolveNotificationPreferences(data),
      });
    }
    const role = await resolveAdminRole(user);
    setAdminRole(role);
  }, [resolveAdminRole, user]);

  const isDeltaSuperAdmin = Boolean(
    isDeltaEnv &&
      deltaUser?.verified === true &&
      deltaUser.did === DELTA_SUPER_ADMIN_DID &&
      deltaUser.isSuperAdmin === true
  );

  // Inside Delta Mini App, Admin Studio access is restricted strictly to verified DID D2YU0FEB5P3R5.
  // On ordinary web link, existing Firebase email/role-based admin authorization is preserved identically.
  const effectiveIsSuperAdmin = isDeltaEnv ? isDeltaSuperAdmin : adminRole === 'super_admin';
  const effectiveIsContentAdmin = isDeltaEnv
    ? isDeltaSuperAdmin
    : adminRole === 'super_admin' || adminRole === 'content_admin';
  const effectiveIsAnalyticsAdmin = isDeltaEnv
    ? isDeltaSuperAdmin
    : adminRole === 'super_admin' || adminRole === 'content_admin' || adminRole === 'analytics_admin';
  const effectiveAdminRole: AdminRole | null = isDeltaEnv
    ? isDeltaSuperAdmin
      ? 'super_admin'
      : null
    : adminRole;
  // Strictly reflects whether the CURRENT Firebase Auth token actually satisfies Firestore admin rules.
  // Prevents Delta Render-bridge Super Admins (without a Firebase admin claim) from issuing rejected
  // draft-including Firestore queries that would wipe out published seasons/episodes.
  const canQueryAdminFirestore = Boolean(
    user &&
      ((user.emailVerified &&
        (adminRole === 'super_admin' ||
          adminRole === 'content_admin' ||
          adminRole === 'analytics_admin')) ||
        hasFirebaseDeltaSuperAdminClaim)
  );
  const effectiveDisplayName = isDeltaEnv
    ? deltaUser?.username || profile?.displayName || user?.displayName || 'Delta Member'
    : profile?.displayName || user?.displayName || 'Member';
  const effectiveAvatarUrl = isDeltaEnv && deltaUser
    ? safeAvatarUrl(deltaUser.avatar || profile?.photoURL || user?.photoURL || '')
    : safeAvatarUrl(profile?.photoURL || user?.photoURL || '');
  const effectiveUserId = isDeltaEnv
    ? deltaUser?.did || user?.uid || null
    : user?.uid || null;
  const effectiveLikeOwnerId = user?.uid || (isDeltaEnv && deltaUser?.did ? `delta_${deltaUser.did}` : null);
  const isCloudSessionReady = Boolean(
    user || (isDeltaEnv && deltaUser?.verified && deltaSessionToken)
  );
  const usingDeltaNotifState = Boolean(isDeltaEnv && deltaUser?.verified && deltaSessionToken && !profile);
  const effectiveNotificationsEnabled = usingDeltaNotifState
    ? deltaNotificationPrefs.notificationsEnabled
    : profile?.notificationsEnabled ?? deltaNotificationPrefs.notificationsEnabled;
  const effectiveEmailUpdatesEnabled = usingDeltaNotifState
    ? deltaNotificationPrefs.emailUpdatesEnabled
    : profile?.emailUpdatesEnabled ?? deltaNotificationPrefs.emailUpdatesEnabled;
  const effectiveNotificationPreferences = usingDeltaNotifState
    ? deltaNotificationPrefs.notificationPreferences
    : profile
      ? resolveNotificationPreferences(profile)
      : deltaNotificationPrefs.notificationPreferences;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      adminRole: effectiveAdminRole,
      isSuperAdmin: effectiveIsSuperAdmin,
      isContentAdmin: effectiveIsContentAdmin,
      isAnalyticsAdmin: effectiveIsAnalyticsAdmin,
      isSigningIn,
      authError,
      isDeltaEnv,
      deltaUser,
      deltaAuthState,
      deltaAuthError,
      deltaAuthAttempted,
      deltaSessionToken,
      cloudBridgeMode,
      isCloudSessionReady,
      isDeltaVerifiedFirebase,
      canQueryAdminFirestore,
      isDeltaSuperAdmin,
      canAccessAdminStudio: effectiveIsAnalyticsAdmin,
      effectiveDisplayName,
      effectiveAvatarUrl,
      effectiveUserId,
      effectiveLikeOwnerId,
      effectiveNotificationsEnabled,
      effectiveEmailUpdatesEnabled,
      effectiveNotificationPreferences,
      deltaProfileLoading,
      bootstrapDeltaAuth,
      startDeltaAuth,
      getDeltaSessionToken,
      getAdminBearerToken,
      signInWithGoogle,
      logout,
      updateProfilePreferences,
      refreshProfile,
    }),
    [
      authError,
      authReady,
      bootstrapDeltaAuth,
      canQueryAdminFirestore,
      cloudBridgeMode,
      deltaAuthAttempted,
      deltaAuthError,
      deltaAuthState,
      deltaProfileLoading,
      deltaSessionToken,
      deltaUser,
      effectiveAdminRole,
      effectiveAvatarUrl,
      effectiveDisplayName,
      effectiveEmailUpdatesEnabled,
      effectiveIsAnalyticsAdmin,
      effectiveIsContentAdmin,
      effectiveIsSuperAdmin,
      effectiveLikeOwnerId,
      effectiveNotificationPreferences,
      effectiveNotificationsEnabled,
      effectiveUserId,
      getAdminBearerToken,
      getDeltaSessionToken,
      isCloudSessionReady,
      isDeltaEnv,
      isDeltaSuperAdmin,
      isDeltaVerifiedFirebase,
      isSigningIn,
      logout,
      profile,
      refreshProfile,
      signInWithGoogle,
      startDeltaAuth,
      updateProfilePreferences,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
