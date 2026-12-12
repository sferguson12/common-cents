export type PlaidVerificationKey = {
  alg: "ES256";
  crv: "P-256";
  kid: string;
  kty: "EC";
  use: "sig";
  x: string;
  y: string;
  expiredAtMs: number | null;
};
