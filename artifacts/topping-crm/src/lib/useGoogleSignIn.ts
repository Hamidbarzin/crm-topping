import { useEffect, useRef, useState, useCallback } from "react";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            auto_select?: boolean;
            callback: (r: { credential: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, cfg: object) => void;
        };
      };
    };
  }
}

export type GoogleAuthResult =
  | { status: "success"; token: string; user: Record<string, unknown> }
  | { status: "pending"; message: string; user?: Record<string, unknown> };

interface UseGoogleSignInOptions {
  onSuccess: (token: string, user: Record<string, unknown>) => void;
  onPending?: (message: string) => void;
  onError?: (message: string) => void;
  buttonText?: "signin_with" | "signup_with" | "continue_with";
}

export function useGoogleSignIn({
  onSuccess,
  onPending,
  onError,
  buttonText = "continue_with",
}: UseGoogleSignInOptions) {
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const buttonRef = useRef<HTMLDivElement>(null);

  const handleCredential = useCallback(
    async (credential: string) => {
      setLoading(true);
      try {
        const res = await fetch("/api/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential }),
        });
        const data = await res.json();
        if (data.pending) {
          onPending?.(data.message || "Account created — awaiting admin approval.");
          return;
        }
        if (!res.ok) {
          throw new Error(data.error || "Google sign-in failed");
        }
        onSuccess(data.token, data.user);
      } catch (e: unknown) {
        onError?.(e instanceof Error ? e.message : "Google sign-in failed");
      } finally {
        setLoading(false);
      }
    },
    [onSuccess, onPending, onError],
  );

  const initButton = useCallback(
    (clientId: string) => {
      if (!window.google || !buttonRef.current) return;
      buttonRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: clientId,
        auto_select: false,
        callback: ({ credential }) => handleCredential(credential),
      });
      const btnWidth = buttonRef.current.offsetWidth || 400;
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        width: btnWidth,
        text: buttonText,
      });
    },
    [buttonText, handleCredential],
  );

  useEffect(() => {
    fetch("/api/auth/config")
      .then((r) => r.json())
      .then((d) => {
        if (d.configError) setConfigError(d.configError);
        if (d.googleClientId) {
          setGoogleClientId(d.googleClientId);
        } else {
          setConfigured(false);
        }
      })
      .catch(() => setConfigured(false));
  }, []);

  useEffect(() => {
    if (!googleClientId) return;
    const scriptId = "gsi-script";
    if (document.getElementById(scriptId)) {
      initButton(googleClientId);
      return;
    }
    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => initButton(googleClientId);
    document.head.appendChild(script);
  }, [googleClientId, initButton]);

  return { buttonRef, loading, configured, googleClientId, configError };
}
