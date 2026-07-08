/** OAuth Client IDs end with .apps.googleusercontent.com — not API keys (AIza...). */
export function isValidGoogleOAuthClientId(id: string | undefined): boolean {
  return !!id?.trim() && /\.apps\.googleusercontent\.com$/i.test(id.trim());
}

export function googleClientIdConfigError(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  if (raw.trim().startsWith("AIza")) {
    return "GOOGLE_CLIENT_ID is an API Key (AIza...). Google Sign-In needs an OAuth Client ID ending in .apps.googleusercontent.com";
  }
  if (!isValidGoogleOAuthClientId(raw)) {
    return "GOOGLE_CLIENT_ID format is invalid. Use an OAuth Web Client ID from Google Cloud Console.";
  }
  return null;
}
