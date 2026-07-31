import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const email = process.argv[2];
const projectId = process.env.FIREBASE_PROJECT_ID;
if (!email || !projectId) {
  console.error(
    "Usage: FIREBASE_PROJECT_ID=your-project node scripts/grant-admin.mjs you@example.com",
  );
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), projectId });
const user = await getAuth().getUserByEmail(email);
await getAuth().setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
console.log(`Admin claim granted to ${email}. Sign out and back in to refresh the token.`);
