# Security policy

## Reporting a vulnerability

Please do not open a public issue for a vulnerability that could expose family, guest, RSVP, gift-giver, or address data. Use GitHub's private vulnerability reporting for this repository. Include the affected route or collection, the expected boundary, and a minimal reproduction without real personal data.

## Deployment responsibilities

- Keep the original family repository private; creating this fresh repository avoids publishing sensitive Git history.
- Put function secrets in Firebase Secret Manager and deployment-specific web configuration in local/hosting environment values.
- Enter private content only through the admin UI or Firebase console.
- Run Firestore rules tests after every rules change.
- Grant admin access with custom claims; do not maintain client-side email allowlists.
- Enable budget alerts, function log alerts, and TTL cleanup for `rate_limits.expiresAt`.
- Review Storage objects separately before making a repository or project public.

Firebase web configuration is an identifier, not an authorization secret. Firestore/Storage rules and callable authorization remain the security boundary.
