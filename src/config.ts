/** Build-time settings (Vite `VITE_*` env vars). */

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export const config = {
  apiBaseUrl: trimSlash(import.meta.env.VITE_API_BASE_URL ?? ""),
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "",
  /**
   * Sirf `npm run dev` mein. Production build mein `import.meta.env.DEV` false hota hai,
   * aur vite.config.ts build ko fail kar deta hai agar ye var set ho.
   */
  devApiKey: import.meta.env.DEV ? (import.meta.env.VITE_DEV_API_KEY ?? "") : "",
};

export function configProblems(): string[] {
  const problems: string[] = [];
  if (!config.apiBaseUrl) problems.push("VITE_API_BASE_URL set nahi hai.");
  if (!config.googleClientId && !config.devApiKey) {
    problems.push("VITE_GOOGLE_CLIENT_ID set nahi hai.");
  }
  return problems;
}
