import { Link } from "react-router-dom";
import type { ApiErrorKind } from "../lib/api";

interface ApiErrorStateProps {
  title?: string;
  error: string | null;
  errorKind?: ApiErrorKind | null;
  onRetry?: () => void;
}

export function ApiErrorState({
  title = "Data currently unavailable",
  error,
  errorKind,
  onRetry,
}: ApiErrorStateProps) {
  const isUnconfigured = errorKind === "backend_unconfigured";
  const isNetwork = errorKind === "network";
  const isAuth = errorKind === "auth" || errorKind === "forbidden";

  const heading = isUnconfigured
    ? "Backend API Not Connected"
    : isNetwork
      ? "FINORA API Unreachable"
      : isAuth
        ? "Authentication Required"
        : title;

  const badge = isUnconfigured
    ? "STATIC HOSTING · NO BACKEND"
    : isNetwork
      ? "BACKEND OFFLINE"
      : isAuth
        ? "SESSION REQUIRED"
        : "UNAVAILABLE";

  return (
    <div className="glass-card p-6 sm:p-8 max-w-xl mx-auto mt-8 border border-[#F5B928]/35 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-[#F5B928]/15 text-[#FFD86B] border border-[#F5B928]/35">
          {badge}
        </span>
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          Zero fabricated data
        </span>
      </div>

      <div>
        <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          {heading}
        </h2>
        <p className="text-xs mt-1.5 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {error || "No data was returned by the FINORA API."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn-primary text-xs">
            Retry Connection
          </button>
        )}
        {isAuth ? (
          <Link to="/auth" className="btn-secondary text-xs">
            Go to Sign In
          </Link>
        ) : (
          <Link to="/auth" className="btn-secondary text-xs">
            Account &amp; Connection Status
          </Link>
        )}
      </div>
    </div>
  );
}
