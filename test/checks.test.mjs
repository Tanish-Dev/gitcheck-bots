import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { committedEnvFiles, structureScore, readmeScore, commitStats } from "../src/checks.mjs";
import { rank } from "../src/rank.mjs";
import { parseCsv, screenOne } from "../src/screen.mjs";

function makeRepo(files, commits = 1) {
  const dir = mkdtempSync(join(tmpdir(), "gcb-"));
  const g = (...a) => execFileSync("git", ["-C", dir, ...a], { stdio: "ignore" });
  g("init", "-q");
  g("config", "user.email", "test@example.com");
  g("config", "user.name", "Test");
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  g("add", "-A");
  g("commit", "-q", "-m", "add project files");
  for (let i = 1; i < commits; i++) g("commit", "-q", "--allow-empty", "-m", `feature step ${i}`);
  return dir;
}

const goodReadme = "# App\n\n## Features\nDoes things.\n\n## Setup\nnpm install\n\n## Usage\nnpm start\n\n" + "word ".repeat(120);

test("flags a committed .env but not .env.example", () => {
  const dir = makeRepo({ ".env": "DEMO_TOKEN=not-a-real-value\n", ".env.example": "DEMO_TOKEN=\n" });
  assert.deepEqual(committedEnvFiles(dir), [".env"]);
});

test("structure score rewards a runnable layout", () => {
  const dir = makeRepo({ "package.json": "{}", ".gitignore": "node_modules\n", "src/index.js": "", "test/a.test.js": "" });
  assert.equal(structureScore(dir).score, 9);
});

test("readme score handles missing and good READMEs", () => {
  assert.equal(readmeScore(makeRepo({ "a.txt": "x" })).score, 0);
  assert.ok(readmeScore(makeRepo({ "README.md": goodReadme })).score >= 6);
});

test("commit stats spot a single upload", () => {
  const s = commitStats(makeRepo({ "a.txt": "x" }));
  assert.equal(s.commits, 1);
  assert.equal(s.singleDump, true);
});

test("ranking puts the leaky repo below the clean one", () => {
  const clean = makeRepo({ "README.md": goodReadme, "package.json": "{}", ".gitignore": ".env\n", "src/i.js": "" }, 6);
  const leaky = makeRepo({ "README.md": goodReadme, "package.json": "{}", ".env": "DEMO_TOKEN=not-a-real-value\n", "src/i.js": "" }, 6);
  const ranked = rank([screenOne({ team: "leaky", repo: leaky }, leaky), screenOne({ team: "clean", repo: clean }, clean)]);
  assert.equal(ranked[0].team, "clean");
  assert.match(ranked[1].reasons.join(" "), /committed \.env/);
  const dq = rank([screenOne({ team: "leaky", repo: leaky }, leaky)], { envPolicy: "disqualify" });
  assert.equal(dq[0].total, 0);
});

test("parses the submissions CSV", () => {
  assert.deepEqual(parseCsv("team,repo\nA,https://github.com/a/b\n"), [{ team: "A", repo: "https://github.com/a/b" }]);
});
