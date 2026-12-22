import { apiJson } from "./client";
import type { BriefRunOut, BriefToday } from "./types";

/** Aaj ka brief (cache se). Brief band ho to `enabled: false` + `reason`. */
export function getTodayBrief(signal?: AbortSignal): Promise<BriefToday> {
  return apiJson<BriefToday>("/v1/briefs/today", { signal });
}

/**
 * Brief banao. `force=true` = aaj ka brief dobara banao (Gemini ki ek aur call).
 * `force=false` = aaj ka brief pehle se ho to wahi milta hai (`cached: true`).
 * Brief band ho ya Gmail/Calendar fail ho to 503 (ApiError).
 */
export function runMorningBrief(force: boolean): Promise<BriefRunOut> {
  return apiJson<BriefRunOut>(`/v1/jobs/morning-brief?force=${force ? "true" : "false"}`, { method: "POST" });
}
