# Deployment guide

## Firebase project

Create a Firebase web app, enable email/password Authentication, Firestore, Storage, and Functions, then run `npm run setup`. The generated `.env.local` and `.firebaserc` are ignored.

Set runtime secrets:

```bash
firebase functions:secrets:set SITE_PASSWORD
firebase functions:secrets:set RESEND_API_KEY
firebase functions:secrets:set PARENT_EMAILS
firebase functions:secrets:set RESEND_FROM
firebase functions:secrets:set SITE_URL
firebase functions:secrets:set SITE_NAME
```

The Functions runtime service account needs `roles/iam.serviceAccountTokenCreator` for guest custom tokens and `roles/datastore.user` for gate/rate-limit transactions. Enable a Firestore TTL policy on `rate_limits.expiresAt`.

Install script dependencies and grant the first admin:

```bash
npm --prefix scripts install
FIREBASE_PROJECT_ID=your-project node scripts/grant-admin.mjs you@example.com
```

Deploy the backend:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage:rules,functions
```

## Vercel

Connect the repository, use `npm run build`, publish `dist`, and add the `VITE_FIREBASE_*` values from `.env.local`. `vercel.json` supplies the SPA fallback for all four routes.

The fictional portfolio demo should use `VITE_DATA_MODE=demo` and does not need Firebase configuration. Set `VITE_SOURCE_URL` to the public repository URL when it is available.

## Live-site migration

1. Create a staging Firebase project and deploy this backend there.
2. Exercise guest, registry, RSVP, email, address, and admin flows against a preview deployment.
3. Take a managed Firestore export of production.
4. Run `FIREBASE_PROJECT_ID=... node scripts/migrate-production.mjs` for a dry-run count.
5. Rerun with `--apply`, verify quantity aggregates and token hashes, then deploy the new web client.
6. Confirm old client writes have stopped, deploy the restrictive rules, and monitor function/email logs.
7. Keep the former repository private and archived after the rollback window.
