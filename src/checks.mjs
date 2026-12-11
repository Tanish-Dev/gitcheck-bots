// Deterministic checks the Auditor and Historian bots run on a cloned repo.
// No network, no LLM: every number here can be explained line by line.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP_DIRS = new Set([".git", "node_modules", "vendor", "dist", "build", ".next", "venv", ".venv", "__pycache__"]);
const ENV_ALLOWED = /\.(example|sample|template|dist)$/i;

function walk(dir, root = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, root, out);
    else out.push(relative(root, full));
  }
  return out;
}

function git(dir, args) {
  return execFileSync("git", ["-c", "safe.directory=*", "-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

/** Committed .env files are a red flag. Only tracked files count. */
export function committedEnvFiles(dir) {
  let tracked;
  try {
    tracked = git(dir, ["ls-files"]).split("\n").filter(Boolean);
  } catch {
    tracked = walk(dir);
  }
  return tracked.filter((p) => {
    const base = p.split("/").pop();
    return /^\.env(\..+)?$/i.test(base) && !ENV_ALLOWED.test(base);
  });
}

/** 0-10: does the repo look like a project someone can run? */
export function structureScore(dir) {
  const files = walk(dir);
  const has = (re) => files.some((f) => re.test(f));
  const signals = {
    manifest: has(/(^|\/)(package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|pom\.xml|build\.gradle)$/),
    gitignore: existsSync(join(dir, ".gitignore")),
    sourceDir: has(/^(src|app|lib|server|client|backend|frontend)\//),
    tests: has(/(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[a-z]+$/),
    license: has(/^LICEN[CS]E/i),
  };
  const weights = { manifest: 3, gitignore: 2, sourceDir: 2, tests: 2, license: 1 };
  const score = Object.entries(signals).reduce((s, [k, v]) => s + (v ? weights[k] : 0), 0);
  return { score, signals, fileCount: files.length };
}

/** 0-10: is there a README a judge can use? */
export function readmeScore(dir) {
  const name = readdirSync(dir).find((f) => /^readme(\.md|\.markdown|\.rst|\.txt)?$/i.test(f));
  if (!name) return { score: 0, found: false, words: 0, sections: [] };
  const text = readFileSync(join(dir, name), "utf8");
  const words = text.split(/\s+/).filter(Boolean).length;
  const lower = text.toLowerCase();
  const sections = ["install", "usage", "setup", "run", "demo", "screenshot", "architecture", "tech stack", "features"]
    .filter((s) => lower.includes(s));
  let score = 2;
  if (words >= 80) score += 2;
  if (words >= 250) score += 2;
  score += Math.min(sections.length, 4);
  return { score: Math.min(score, 10), found: true, words, sections };
}

/** Commit history inside an optional window (ISO dates). */
export function commitStats(dir, { since, until } = {}) {
  const args = ["log", "--pretty=format:%H|%an|%aI|%s"];
  if (since) args.push(`--since=${since}`);
  if (until) args.push(`--until=${until}`);
  let lines = [];
  try {
    lines = git(dir, args).split("\n").filter(Boolean);
  } catch {
    return { commits: 0, authors: 0, activeDays: 0, lowEffortMessages: 0, singleDump: false, score: 0 };
  }
  const commits = lines.map((l) => {
    const [hash, author, date, ...msg] = l.split("|");
    return { hash, author, date, message: msg.join("|") };
  });
  const authors = new Set(commits.map((c) => c.author)).size;
  const activeDays = new Set(commits.map((c) => c.date.slice(0, 10))).size;
  const lowEffortMessages = commits.filter((c) => /^(update|fix|wip|changes?|commit|\.|initial commit|first commit)?$/i.test(c.message.trim())).length;
  const singleDump = commits.length <= 2;
  let score = 0;
  if (commits.length >= 5) score += 3;
  if (commits.length >= 15) score += 2;
  if (activeDays >= 2) score += 2;
  if (authors >= 2) score += 1;
  if (commits.length && lowEffortMessages / commits.length < 0.5) score += 2;
  return { commits: commits.length, authors, activeDays, lowEffortMessages, singleDump, score: Math.min(score, 10) };
}
