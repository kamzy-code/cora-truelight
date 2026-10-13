/** Which sign-in methods this deployment has configured — decided purely by environment. */
export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const passcodeEnabled = () => Boolean(process.env.ADMIN_PASSCODE_HASH);

/** Redirect URI must be exact and stable, so production pins it to APP_URL rather than trusting request headers. */
export function appOrigin(request: Request): string {
  return process.env.APP_URL?.replace(/\/$/, "") ?? new URL(request.url).origin;
}
