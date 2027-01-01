// Supabase OAuth provides authorization_id, not the old raw client_id query.
// Only verified authorization details enable the native OAuth consent form.
export function oauthConsentView(clientId: string, authorizationId: string, detailsVerified: boolean, failed: boolean): "invalid" | "loading" | "error" | "ready" {
  if (authorizationId) return detailsVerified ? "ready" : failed ? "error" : "loading";
  return clientId ? "ready" : "invalid";
}

// SDK forwards the server's typed error code. Never show its raw text or IDs.
export function authorizationEnded(error:unknown):boolean {
  return Boolean(error&&typeof error==="object"&&"code" in error&&(error.code==="authorization_not_found"||error.code==="oauth_authorization_not_found"));
}
export function consentErrorMessage(error:unknown,fallback:string):string {
  return authorizationEnded(error)
    ?"Esta solicitação já foi encerrada ou não está mais disponível. Volte ao aplicativo que iniciou a conexão e inicie uma nova, se necessário. Não reutilize esta aba."
    :fallback;
}
