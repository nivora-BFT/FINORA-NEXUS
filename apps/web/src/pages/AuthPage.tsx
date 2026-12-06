import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FinoraBrandLogo } from "../components/FinoraBrandLogo";
import { NivoraEndorsement } from "../components/NivoraEndorsement";
import { useAuth } from "../context/AuthContext";
import {
  ApiRequestError,
  changePasswordLocal,
  exchangeFirebaseToken,
  fetchAuthMe,
  fetchAuthProviders,
  loginAccount,
  loginDemoSession,
  logoutAccount,
  registerAccount,
  setFirebaseTokenProvider,
  type AuthMeResponse,
} from "../lib/api";
import {
  firebaseRegisterWithEmail,
  firebaseSignInWithEmail,
  firebaseSignInWithGoogle,
  firebaseSignOutUser,
  isFirebaseClientConfigured,
  subscribeFirebaseAuth,
} from "../lib/firebase";

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const { backendStatus, backendError, refreshAuth } = useAuth();
  const firebaseClientReady = isFirebaseClientConfigured();
  const [authProviderMode, setAuthProviderMode] = useState<"firebase" | "local">(
    firebaseClientReady ? "firebase" : "local",
  );
  const [serverFirebaseReady, setServerFirebaseReady] = useState<boolean>(false);
  const [auth, setAuth] = useState<AuthMeResponse | null>(null);
  const [mode, setMode] = useState<"login" | "register">(
    searchParams.get("mode") === "register" ? "register" : "login",
  );
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Sign In & Account — Finora";
  }, []);

  const load = useCallback(async () => {
    try {
      const [me, providers] = await Promise.all([
        fetchAuthMe(),
        fetchAuthProviders().catch(() => ({ localCookieAuth: true, firebaseAuthConfigured: false })),
      ]);
      setAuth(me);
      setServerFirebaseReady(providers.firebaseAuthConfigured);
    } catch (err) {
      if (
        err instanceof ApiRequestError &&
        (err.kind === "backend_unconfigured" || err.kind === "network")
      ) {
        setAuth(null);
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to verify session");
    }
  }, []);

  useEffect(() => {
    void load();
    const unsub = subscribeFirebaseAuth((user) => {
      if (user) {
        setFirebaseTokenProvider(() => user.getIdToken());
      } else {
        setFirebaseTokenProvider(null);
      }
      void load();
    });
    return unsub;
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      if (authProviderMode === "firebase" && firebaseClientReady) {
        const user =
          mode === "register"
            ? await firebaseRegisterWithEmail(email, fullName, password)
            : await firebaseSignInWithEmail(email, password);
        const idToken = await user.getIdToken();
        setFirebaseTokenProvider(() => user.getIdToken());
        try {
          await exchangeFirebaseToken(idToken);
        } catch (exchangeErr) {
          if (
            !(
              exchangeErr instanceof ApiRequestError &&
              (exchangeErr.kind === "backend_unconfigured" || exchangeErr.kind === "network")
            )
          ) {
            throw exchangeErr;
          }
        }
        setMessage(
          mode === "register"
            ? "Firebase account created and signed in."
            : "Signed in with Firebase Authentication.",
        );
      } else {
        if (mode === "register") {
          await registerAccount({ email, fullName, password });
          setMessage("Account registered and signed in with HttpOnly session cookie.");
        } else {
          await loginAccount({ email, password });
          setMessage("Signed in successfully with local session cookie.");
        }
      }
      setPassword("");
      await load();
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy || !firebaseClientReady) return;
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      const user = await firebaseSignInWithGoogle();
      const idToken = await user.getIdToken();
      setFirebaseTokenProvider(() => user.getIdToken());
      try {
        await exchangeFirebaseToken(idToken);
      } catch (exchangeErr) {
        if (
          !(
            exchangeErr instanceof ApiRequestError &&
            (exchangeErr.kind === "backend_unconfigured" || exchangeErr.kind === "network")
          )
        ) {
          throw exchangeErr;
        }
      }
      setMessage("Signed in with Google via Firebase Authentication.");
      await load();
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async () => {
    if (busy) return;
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      await loginDemoSession();
      setMessage("Signed in as Demo Investor.");
      await load();
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (busy) return;
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      setFirebaseTokenProvider(null);
      await Promise.allSettled([firebaseSignOutUser(), logoutAccount()]);
      setMessage("Signed out and active session revoked.");
      await load();
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign out failed");
    } finally {
      setBusy(false);
    }
  };

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      await changePasswordLocal({ currentPassword: curPw, newPassword: newPw });
      setCurPw("");
      setNewPw("");
      setMessage("Password updated locally.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password update failed");
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    background: "var(--bg-input)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-primary)",
  };

  return (
    <div className="min-h-screen bg-[#050E26] text-[#F1F6FF] py-10 px-4 finora-telemetry-grid">
      <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="text-xs font-semibold text-[#8DEEFF] hover:text-white transition-colors"
          >
            ← Back to FINORA Home
          </Link>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
              backendStatus === "online"
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                : "bg-[#F5B928]/15 text-[#FFD86B] border-[#F5B928]/35"
            }`}
          >
            {backendStatus === "online"
              ? "API Online"
              : backendStatus === "unconfigured"
                ? "API Unconfigured (Static Host)"
                : "API Offline"}
          </span>
        </div>

        {(backendStatus === "offline" || backendStatus === "unconfigured") && (
          <div className="rounded-xl border border-[#F5B928]/35 bg-[#F5B928]/10 px-4 py-3 text-xs text-[#FFD86B]">
            {backendError ||
              "FINORA backend API is not reachable. Firebase Authentication works client-side, while portfolio and market data require a connected FINORA API."}
          </div>
        )}

        <div className="flex flex-col items-center gap-2 pt-1">
          <FinoraBrandLogo size="md" surface="dark" />
          <NivoraEndorsement variant="auth" />
        </div>

      {/* Mode status banner */}
      <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
              firebaseClientReady
                ? "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35"
                : "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35"
            }`}
          >
            {firebaseClientReady ? "Firebase SDK Ready" : "Local Dev Auth Mode"}
          </span>
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Backend Firebase Admin: {serverFirebaseReady ? "Configured" : "Not configured (Local cookie mode active)"}
          </span>
        </div>
        {firebaseClientReady && (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setAuthProviderMode("firebase")}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border ${
                authProviderMode === "firebase"
                  ? "bg-[#087BEE] text-white border-[#00C9F5]"
                  : "border-white/15 text-[#8FA6CF]"
              }`}
            >
              Firebase Auth
            </button>
            <button
              type="button"
              onClick={() => setAuthProviderMode("local")}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border ${
                authProviderMode === "local"
                  ? "bg-[#087BEE] text-white border-[#00C9F5]"
                  : "border-white/15 text-[#8FA6CF]"
              }`}
            >
              Local Cookie
            </button>
          </div>
        )}
      </div>

      {message && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200"
        >
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {auth?.authenticated && auth.investor ? (
        <div className="glass-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Signed In: {auth.investor.fullName}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {auth.investor.email} · Role: {auth.investor.role} ·{" "}
                {auth.authMode === "firebase"
                  ? "Firebase ID Token (Bearer)"
                  : "Local HttpOnly Session + CSRF Active"}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLogout()}
              className="btn-secondary text-xs disabled:opacity-50"
            >
              Sign Out
            </button>
          </div>

          {auth.authMode !== "firebase" && (
            <form
              onSubmit={(e) => void handleChangePw(e)}
              className="space-y-3 pt-4 border-t text-xs"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <h3 className="font-bold" style={{ color: "var(--text-secondary)" }}>
                Local Password Rotation
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  placeholder="Current password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  className="rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                />
                <input
                  type="password"
                  placeholder="New password (min 8 chars)"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary text-xs disabled:opacity-50">
                Update Password
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="glass-card p-6 space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                mode === "login"
                  ? "bg-[#087BEE] text-white border-[#00C9F5] shadow-sm"
                  : "hover:border-[#00C9F5]/40"
              }`}
              style={
                mode === "login"
                  ? undefined
                  : {
                      background: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }
              }
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                mode === "register"
                  ? "bg-[#087BEE] text-white border-[#00C9F5] shadow-sm"
                  : "hover:border-[#00C9F5]/40"
              }`}
              style={
                mode === "register"
                  ? undefined
                  : {
                      background: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }
              }
            >
              Register
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
            {mode === "register" && (
              <input
                type="text"
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                style={inputStyle}
              />
            )}
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
              style={inputStyle}
            />
            <input
              type="password"
              placeholder="Password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
              style={inputStyle}
            />
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className="btn-primary text-xs disabled:opacity-50">
                {mode === "register"
                  ? authProviderMode === "firebase" && firebaseClientReady
                    ? "Register with Firebase"
                    : "Create Local Account"
                  : authProviderMode === "firebase" && firebaseClientReady
                    ? "Sign In with Firebase"
                    : "Sign In Locally"}
              </button>
              {authProviderMode === "firebase" && firebaseClientReady && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleSignIn()}
                  className="btn-secondary text-xs disabled:opacity-50"
                >
                  Continue with Google
                </button>
              )}
              {authProviderMode === "local" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDemoLogin()}
                  className="btn-secondary text-xs disabled:opacity-50"
                >
                  Demo Investor Session
                </button>
              )}
            </div>
          </form>
        </div>
      )}
      </div>
    </div>
  );
}
