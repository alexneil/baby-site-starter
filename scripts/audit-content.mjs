import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const include = ["src", "functions/src", "public", "docs", "README.md"];
const extensions = new Set([".ts", ".tsx", ".js", ".mjs", ".md", ".html", ".json", ".css"]);
const files = [];

function walk(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    files.push(target);
    return;
  }
  for (const entry of fs.readdirSync(target)) walk(path.join(target, entry));
}
for (const target of include) walk(path.join(root, target));

const localTermsPath = path.join(root, ".sensitive-terms.local");
const localTerms = fs.existsSync(localTermsPath)
  ? fs
      .readFileSync(localTermsPath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  : [];
const rules = [
  { label: "private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: "Google API key", pattern: /AIza[0-9A-Za-z_-]{30,}/ },
  { label: "Resend key", pattern: /re_[0-9A-Za-z_-]{20,}/ },
  ...localTerms.map((term) => ({
    label: `local sensitive term: ${term}`,
    pattern: new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
  })),
];

const hits = [];
for (const file of files.filter((file) => extensions.has(path.extname(file)))) {
  const content = fs.readFileSync(file, "utf8");
  for (const rule of rules)
    if (rule.pattern.test(content)) hits.push(`${path.relative(root, file)}: ${rule.label}`);
}
if (hits.length) {
  console.error(`Sensitive-content audit failed:\n${hits.join("\n")}`);
  process.exit(1);
}
console.log(`Sensitive-content audit passed (${files.length} files inspected).`);
