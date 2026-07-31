import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { stdin, stdout } from "node:process";

const root = path.resolve(import.meta.dirname, "..");
const prompt = readline.createInterface({ input: stdin, output: stdout });
const has = (command) => spawnSync(command, ["--version"], { stdio: "ignore" }).status === 0;

console.log("\nBaby Site Starter setup\n");
console.log(
  "This command creates local deployment configuration only. Family names, addresses, photos, and event details belong in the admin UI after deployment.\n",
);

const mode = (await prompt.question("Data mode [demo/firebase] (demo): ")).trim() || "demo";
if (!new Set(["demo", "firebase"]).has(mode)) throw new Error("Choose demo or firebase.");

const lines = [`VITE_DATA_MODE=${mode}`];
if (mode === "firebase") {
  const fields = [
    ["VITE_FIREBASE_API_KEY", "Firebase web API key"],
    ["VITE_FIREBASE_AUTH_DOMAIN", "Firebase auth domain"],
    ["VITE_FIREBASE_PROJECT_ID", "Firebase project ID"],
    ["VITE_FIREBASE_STORAGE_BUCKET", "Firebase storage bucket"],
    ["VITE_FIREBASE_MESSAGING_SENDER_ID", "Firebase messaging sender ID"],
    ["VITE_FIREBASE_APP_ID", "Firebase app ID"],
  ];
  for (const [key, label] of fields)
    lines.push(`${key}=${(await prompt.question(`${label}: `)).trim()}`);
  const projectId = lines
    .find((line) => line.startsWith("VITE_FIREBASE_PROJECT_ID="))
    ?.split("=")[1];
  fs.writeFileSync(
    path.join(root, ".firebaserc"),
    `${JSON.stringify({ projects: { default: projectId } }, null, 2)}\n`,
  );
}

fs.writeFileSync(path.join(root, ".env.local"), `${lines.join("\n")}\n`);
await prompt.close();

console.log("\nLocal configuration created.");
console.log(
  has("firebase")
    ? "✓ Firebase CLI found"
    : "! Install the Firebase CLI: npm install -g firebase-tools",
);
console.log(
  has("vercel")
    ? "✓ Vercel CLI found"
    : "! Install the Vercel CLI or connect the repository in the Vercel dashboard",
);
console.log("\nNext steps:");
console.log("1. npm run dev");
if (mode === "firebase") {
  console.log(
    "2. Set SITE_PASSWORD, RESEND_API_KEY, PARENT_EMAILS, RESEND_FROM, SITE_URL, and SITE_NAME with firebase functions:secrets:set",
  );
  console.log(
    "3. Grant the runtime service account Token Creator and Datastore User roles (docs/DEPLOYMENT.md)",
  );
  console.log("4. npm --prefix scripts install && node scripts/grant-admin.mjs you@example.com");
  console.log(
    "5. firebase deploy --only firestore:rules,firestore:indexes,storage:rules,functions",
  );
  console.log("6. Deploy the static app with Vercel and add the same VITE_* values there");
}
