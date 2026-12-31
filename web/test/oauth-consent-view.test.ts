import { test } from "node:test";
import assert from "node:assert/strict";
import { oauthConsentView } from "../src/lib/oauth-consent-view.ts";
test("OAuth nativo aceita authorization_id e exige detalhes verificados", () => {
  assert.equal(oauthConsentView("", "native-id", false, false), "loading");
  assert.equal(oauthConsentView("", "native-id", true, false), "ready");
  assert.equal(oauthConsentView("", "native-id", false, true), "error");
  assert.equal(oauthConsentView("legacy", "native-id", false, false), "loading");
  assert.equal(oauthConsentView("", "", false, false), "invalid");
  assert.equal(oauthConsentView("legacy", "", false, false), "ready");
});
import { safePairingPath } from "../src/lib/return-to.ts";
test("login preserva unicamente o authorization_id nativo e nunca tokens", () => {
  const id = "f".repeat(32);
  const path = "/mcp-autorizar?authorization_id=" + id;
  assert.equal(safePairingPath(path), path);
  assert.equal(safePairingPath(path + "&access_token=ignored&redirect_uri=https%3A%2F%2Fevil.invalid"), path);
  assert.equal(safePairingPath(path + "&authorization_id=" + id), null);
  assert.equal(safePairingPath(path + "&client_id=legacy"), null);
  assert.equal(safePairingPath(path + "#pair_code=ABCD-1234"), null);
  assert.equal(safePairingPath("/mcp-autorizar?authorization_id=bad"), null);
  assert.equal(safePairingPath("https://evil.invalid"+path), null);
});