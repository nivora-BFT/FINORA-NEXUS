import { useCallback, useEffect, useState } from "react";
import { FinoraBrandLogo } from "../components/FinoraBrandLogo";
import { NivoraEndorsement } from "../components/NivoraEndorsement";
import {
  changePasswordLocal,
  fetchAuthMe,
  loginAccount,
  loginDemoSession,
  logoutAccount,
  registerAccount,
  type AuthMeResponse,
} from "../lib/api";

export function AuthPage() {
  const [auth, setAuth] = useState<AuthMeResponse | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setAuth(await fetchAuthMe());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify session");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      if (mode === "register") {
        await registerAccount({ email, fullName, password });
        setMessage("Account registered and signed in with HttpOnly session cookie.");
      } else {
        await loginAccount({ email, password });
        setMessage("Signed in successfully.");
      }
      setPassword("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const handleDemoLogin = async () => {
    setMessage(null);
    setError(null);
    try {
      await loginDemoSession();
      setMessage("Signed in as Demo Investor.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    }
  };

  const handleLogout = async () => {
    setMessage(null);
    setError(null);
    try {
      await logoutAccount();
      setMessage("Signed out and session revoked.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign out failed");
    }
  };

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await changePasswordLocal({ currentPassword: curPw, newPassword: newPw });
      setCurPw("");
      setNewPw("");
      setMessage("Password updated locally.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password update failed");
    }
  };

  const inputStyle = {
    background: "var(--bg-input)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-primary)",
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">
      <div className="flex flex-col items-center gap-2 pt-1">
        <FinoraBrandLogo size="md" surface="auto" />
        <NivoraEndorsement variant="auth" />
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
                {auth.investor.email} · Role: {auth.investor.role} · HttpOnly Session + CSRF Active
              </p>
            </div>
            <button type="button" onClick={() => void handleLogout()} className="btn-secondary text-xs">
              Sign Out
            </button>
          </div>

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
            <button type="submit" className="btn-primary text-xs">
              Update Password
            </button>
          </form>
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
              <button type="submit" className="btn-primary text-xs">
                {mode === "register" ? "Create Account" : "Sign In"}
              </button>
              <button
                type="button"
                onClick={() => void handleDemoLogin()}
                className="btn-secondary text-xs"
              >
                Demo Investor Session
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
