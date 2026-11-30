import { useCallback, useEffect, useState } from "react";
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
    setAuth(await fetchAuthMe());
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
    await logoutAccount();
    setMessage("Signed out and session revoked.");
    await load();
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

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {auth?.authenticated && auth.investor ? (
        <div className="glass-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                Signed In: {auth.investor.fullName}
              </h2>
              <p className="text-xs text-gray-500">
                {auth.investor.email} · Role: {auth.investor.role} · HttpOnly Session + CSRF Active
              </p>
            </div>
            <button type="button" onClick={() => void handleLogout()} className="btn-secondary text-xs">
              Sign Out
            </button>
          </div>

          <form onSubmit={(e) => void handleChangePw(e)} className="space-y-3 pt-3 border-t border-gray-100 text-xs">
            <h3 className="font-bold text-gray-800">Local Password Rotation</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                placeholder="Current password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="rounded-xl border border-gray-200 px-3 py-2"
              />
              <input
                type="password"
                placeholder="New password (min 8 chars)"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="rounded-xl border border-gray-200 px-3 py-2"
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
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold ${
                mode === "login" ? "bg-finora-blue text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold ${
                mode === "register" ? "bg-finora-blue text-white" : "bg-gray-100 text-gray-600"
              }`}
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
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            )}
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
            <input
              type="password"
              placeholder="Password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
            <div className="flex gap-2">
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
