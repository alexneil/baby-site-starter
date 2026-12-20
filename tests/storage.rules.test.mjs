import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const rules = fs.readFileSync(path.join(dirname, "..", "storage.rules"), "utf8");
const env = await initializeTestEnvironment({
  projectId: "rules-test",
  storage: { rules, host: "127.0.0.1", port: 9199 },
});

const image = new Uint8Array([1, 2, 3]);
const meta = { contentType: "image/webp" };
await env.withSecurityRulesDisabled(async (context) => {
  const storage = context.storage();
  await uploadBytes(ref(storage, "milestones/one.webp"), image, meta);
  await uploadBytes(ref(storage, "milestones/two.webp"), image, meta);
  await uploadBytes(ref(storage, "registry-items/gift.webp"), image, meta);
});

const anon = env.unauthenticatedContext().storage();
const guest = env.authenticatedContext("guest", { guest: true }).storage();
const admin = env.authenticatedContext("admin", { admin: true }).storage();

await assertSucceeds(getBytes(ref(anon, "registry-items/gift.webp")));
await assertFails(getBytes(ref(anon, "milestones/one.webp")));
await assertSucceeds(getBytes(ref(guest, "milestones/one.webp")));
await assertFails(uploadBytes(ref(guest, "milestones/new.webp"), image, meta));
await assertFails(
  uploadBytes(ref(admin, "milestones/doc.pdf"), image, { contentType: "application/pdf" }),
);
await assertSucceeds(uploadBytes(ref(admin, "milestones/new.webp"), image, meta));
await assertFails(deleteObject(ref(anon, "milestones/one.webp")));
await assertFails(deleteObject(ref(guest, "milestones/one.webp")));
await assertSucceeds(deleteObject(ref(admin, "milestones/one.webp")));
await assertSucceeds(deleteObject(ref(admin, "registry-items/gift.webp")));

await env.cleanup();
console.log("Storage security rules passed.");
