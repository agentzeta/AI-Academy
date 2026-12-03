import { createPrivateKey, createPublicKey, randomUUID, sign } from "node:crypto";
import { env } from "../../config/env.js";
import { sha256 } from "../../lib/crypto.js";

/**
 * Issues a W3C Verifiable Credential (VC Data Model 2.0) signed with Ed25519 (JWS, detached payload).
 * Verification: GET /api/v1/credentials/:hash returns the credential and the issuer's public key (JWK).
 */
const ISSUER = "did:web:aiacademy.in";

function keyPair() {
  if (!env.CREDENTIAL_SIGNING_KEY) throw new Error("CREDENTIAL_SIGNING_KEY is not set");
  const priv = createPrivateKey(env.CREDENTIAL_SIGNING_KEY.replace(/\\n/g, "\n"));
  return { priv, pubJwk: createPublicKey(priv).export({ format: "jwk" }) };
}

const canonical = (o: unknown): string => Array.isArray(o) ? `[${o.map(canonical).join(",")}]`
  : o && typeof o === "object" ? `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${canonical((o as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(o);

export function issueCredential(subject: { learnerSlug: string; artifactTitle: string; moduleNumber?: number; skills: string[]; reviewedBy: string }) {
  const credential = {
    "@context": ["https://www.w3.org/ns/credentials/v2"],
    id: `urn:uuid:${randomUUID()}`,
    type: ["VerifiableCredential", "PortfolioArtifactCredential"],
    issuer: { id: ISSUER, name: "AI Academy by AK" },
    validFrom: new Date().toISOString(),
    credentialSubject: { id: `https://aiacademy.in/p/${subject.learnerSlug}`, achievement: { name: subject.artifactTitle, module: subject.moduleNumber, skills: subject.skills, reviewedBy: subject.reviewedBy } }
  };
  const payload = canonical(credential);
  const { priv } = keyPair();
  const signature = sign(null, Buffer.from(payload), priv).toString("base64url");
  const signed = { ...credential, proof: { type: "DataIntegrityProof", cryptosuite: "eddsa-jcs-2022", verificationMethod: `${ISSUER}#key-1`, proofPurpose: "assertionMethod", created: credential.validFrom, proofValue: signature } };
  return { credential: signed, hash: sha256(payload) };
}

export const publicJwk = () => keyPair().pubJwk;
