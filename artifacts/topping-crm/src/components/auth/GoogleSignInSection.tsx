import { Loader2 } from "lucide-react";
import { useGoogleSignIn } from "@/lib/useGoogleSignIn";

interface GoogleSignInSectionProps {
  onSuccess: (token: string, user: Record<string, unknown>) => void;
  onPending?: (message: string) => void;
  onError?: (message: string) => void;
  buttonText?: "signin_with" | "signup_with" | "continue_with";
  dividerText?: string;
  showDivider?: boolean;
}

export default function GoogleSignInSection({
  onSuccess,
  onPending,
  onError,
  buttonText = "continue_with",
  dividerText = "or continue with email",
  showDivider = true,
}: GoogleSignInSectionProps) {
  const { buttonRef, loading, configured, googleClientId, configError } = useGoogleSignIn({
    onSuccess,
    onPending,
    onError,
    buttonText,
  });

  if (!configured || !googleClientId) {
    const isApiKey = configError?.includes("AIza") || configError?.includes("API Key");
    return (
      <div className="text-xs text-muted-foreground bg-destructive/5 border border-destructive/20 rounded-md px-3 py-3 mb-5 space-y-2">
        <p className="font-medium text-destructive">
          {isApiKey ? "API Key اشتباه است — Google Sign-In کار نمی‌کند" : "ثبت‌نام با Google فعال نیست"}
        </p>
        {isApiKey ? (
          <p>
            مقدار <code className="text-[11px]">AIza...</code> یک <strong>API Key</strong> است، نه Client ID.
            در Google Cloud Console یک <strong>OAuth client ID</strong> از نوع Web application بسازید
            (فرمت: <code className="text-[11px]">123456.apps.googleusercontent.com</code>).
          </p>
        ) : (
          <p>
            در فایل <code className="text-[11px]">.env</code> مقدار{" "}
            <code className="text-[11px]">GOOGLE_CLIENT_ID</code> را از{" "}
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noreferrer"
              className="text-primary underline"
            >
              Google Cloud Console
            </a>{" "}
            بگذارید.
          </p>
        )}
        <p>
          Origin مجاز در Google Console:{" "}
          <code className="text-[11px]">http://localhost:5173</code>
          {" "}و پورت فعلی مرورگر (مثلاً 5172)
        </p>
      </div>
    );
  }

  return (
    <div className="mb-5">
      {loading ? (
        <div className="flex items-center justify-center gap-2 h-10 border rounded-md text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          Connecting to Google...
        </div>
      ) : (
        <div ref={buttonRef} className="w-full" />
      )}
      {showDivider && (
        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-border" />
          <span className="text-xs text-muted-foreground">{dividerText}</span>
          <div className="flex-1 h-px bg-border" />
        </div>
      )}
    </div>
  );
}
