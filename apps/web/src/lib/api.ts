import type {
  ApiResponse,
  PortfolioActivity,
  PortfolioSummary,
} from "@finora/shared";

const API_BASE = import.meta.env.VITE_API_URL || "";

async function fetchApi<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success || json.data === undefined) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.data;
}

export function fetchPortfolioSummary(): Promise<PortfolioSummary> {
  return fetchApi<PortfolioSummary>("/api/portfolio");
}

export function fetchPortfolioActivity(): Promise<PortfolioActivity[]> {
  return fetchApi<PortfolioActivity[]>("/api/activity");
}

export function formatInrCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toFixed(2)}Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(2)}L`;
  }
  return `${sign}₹${abs.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}
