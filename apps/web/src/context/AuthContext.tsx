import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User as FirebaseUser } from "firebase/auth";
import {
  ApiRequestError,
  fetchAuthMe,
  logoutAccount,
  setCsrfToken,
  setFirebaseTokenProvider,
  type AuthMeResponse,
} from "../lib/api";
import {
  firebaseSignOutUser,
  isFirebaseClientConfigured,
  subscribeFirebaseAuth,
} from "../lib/firebase";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
export type BackendConnectionStatus = "checking" | "online" | "offline" | "unconfigured";

export interface AuthInvestor {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

interface AuthContextValue {
  status: AuthStatus;
  investor: AuthInvestor | null;
  authMode: "firebase" | "local" | null;
  backendStatus: BackendConnectionStatus;
  backendError: string | null;
  firebaseClientReady: boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const firebaseClientReady = isFirebaseClientConfigured();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [investor, setInvestor] = useState<AuthInvestor | null>(null);
  const [authMode, setAuthMode] = useState<"firebase" | "local" | null>(null);
  const [backendStatus, setBackendStatus] = useState<BackendConnectionStatus>("checking");
  const [backendError, setBackendError] = useState<string | null>(null);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  const firebaseReadyRef = useRef(!firebaseClientReady);

  const syncSession = useCallback(async () => {
    const fbUser = firebaseUserRef.current;
    if (fbUser) {
      setFirebaseTokenProvider(() => fbUser.getIdToken());
    } else {
      setFirebaseTokenProvider(null);
    }

    try {
      const me: AuthMeResponse = await fetchAuthMe();
      setBackendStatus("online");
      setBackendError(null);
      if (me.authenticated && me.investor) {
        if (me.csrfToken) setCsrfToken(me.csrfToken);
        setInvestor(me.investor);
        setAuthMode(me.authMode ?? (fbUser ? "firebase" : "local"));
        setStatus("authenticated");
      } else {
        setInvestor(null);
        setAuthMode(null);
        setStatus("unauthenticated");
      }
    } catch (err) {
      if (
        err instanceof ApiRequestError &&
        (err.kind === "backend_unconfigured" || err.kind === "network")
      ) {
        setBackendStatus(err.kind === "backend_unconfigured" ? "unconfigured" : "offline");
        setBackendError(err.message);
        if (fbUser) {
          setInvestor({
            id: fbUser.uid,
            email: fbUser.email || "",
            fullName: fbUser.displayName || fbUser.email?.split("@")[0] || "Firebase Investor",
            role: "investor",
          });
          setAuthMode("firebase");
          setStatus("authenticated");
        } else {
          setInvestor(null);
          setAuthMode(null);
          setStatus("unauthenticated");
        }
        return;
      }

      setBackendStatus("online");
      setBackendError(err instanceof Error ? err.message : "Authentication check failed");
      setInvestor(null);
      setAuthMode(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsub = subscribeFirebaseAuth((user) => {
      firebaseUserRef.current = user;
      firebaseReadyRef.current = true;
      if (mounted) {
        void syncSession();
      }
    });

    if (!firebaseClientReady) {
      void syncSession();
    }

    return () => {
      mounted = false;
      unsub();
      setFirebaseTokenProvider(null);
    };
  }, [firebaseClientReady, syncSession]);

  const signOut = useCallback(async () => {
    await firebaseSignOutUser().catch(() => {});
    setFirebaseTokenProvider(null);
    await logoutAccount().catch(() => {});
    setCsrfToken(null);
    firebaseUserRef.current = null;
    await syncSession();
  }, [syncSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      investor,
      authMode,
      backendStatus,
      backendError,
      firebaseClientReady,
      refreshAuth: syncSession,
      signOut,
    }),
    [status, investor, authMode, backendStatus, backendError, firebaseClientReady, syncSession, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
