// Supabase OAuth provides authorization_id, not the old raw client_id query.
// Only verified authorization details enable the native OAuth consent form.
export function oauthConsentView(clientId: string, authorizationId: string, detailsVerified: boolean, failed: boolean): "invalid" | "loading" | "error" | "ready" {
  if (authorizationId) return detailsVerified ? "ready" : failed ? "error" : "loading";
  return clientId ? "ready" : "invalid";
}