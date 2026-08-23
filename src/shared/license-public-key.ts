/**
 * Ed25519 PUBLIC key used to verify signed license strings. This key can
 * only VERIFY signatures — it cannot be used to create new valid
 * licenses, so it is safe to commit to source control and ship inside
 * the distributed application.
 *
 * This is the PRODUCTION signing key's public counterpart, generated via
 * scripts/generate-keypair.js for this commercial release. The matching
 * private key exists ONLY outside this repository, in the vendor's own
 * secure storage — see docs/VENDOR_LICENSE_GUIDE.md. Any license signed
 * with a different private key (including the earlier development/test
 * keypair used during Phase 1-8 development) will correctly fail
 * verification against this key — that is the intended, correct behavior,
 * not a bug: it's exactly why development/test licenses must never be
 * treated as valid in a production build.
 */
export const LICENSE_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAQwFBLntIwG6ylj4H2yVNZ8X64hTM5sTpqxXVd/ZfuOk=
-----END PUBLIC KEY-----
`;
