/**
 * Google Identity Services (GIS) loader. Koi npm package nahi: Google ki apni script.
 * Docs: https://developers.google.com/identity/gsi/web/guides/display-button
 */

interface CredentialResponse {
  credential: string;
}

interface GoogleId {
  initialize(opts: {
    client_id: string;
    callback: (res: CredentialResponse) => void;
    auto_select?: boolean;
    use_fedcm_for_button?: boolean;
  }): void;
  renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
  disableAutoSelect(): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const SRC = "https://accounts.google.com/gsi/client";
let loading: Promise<GoogleId> | null = null;

export function loadGoogleIdentity(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (loading) return loading;
  loading = new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error("Google Sign-In load nahi hua."));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error("Google Sign-In script load nahi hui. Internet ya ad-blocker check karo."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function signOutGoogle(): void {
  window.google?.accounts?.id?.disableAutoSelect();
}
