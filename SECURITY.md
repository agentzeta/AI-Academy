# Security policy

## Reporting a vulnerability

Email **security@aiacademy.in** with the details and steps to reproduce. We acknowledge reports within 2 working days and aim to fix critical issues within 7 days. Please don't access other users' data or degrade the service while testing. We won't take legal action against good-faith research that follows this policy.

## Controls in this repository

- OWASP ASVS Level 2 baseline (see `docs/PRD.md` §8.3)
- Argon2id password hashing; short-lived JWTs; refresh-token rotation with reuse detection; lockout; TOTP for staff
- Zod validation on every endpoint; Prisma parameterised queries
- Helmet security headers, strict CORS allowlist, Redis-backed rate limits
- HMAC-verified, idempotent payment webhooks
- PII redaction before storing AI conversations; secrets redacted from logs
- Append-only audit log at the database-permission level
- CodeQL, Dependabot, `npm audit` and Trivy image scanning in CI
