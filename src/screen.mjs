#!/usr/bin/env node
// gitcheck-bots: clone each submitted repo, run the deterministic checks,
// and write report.json plus a ranked shortlist.md for the Ranker bot.
//
// Usage: node src/screen.mjs <repos.csv> [--out out] [--top 20]
//        [--since 2026-12-01] [--until 2026-12-03] [--env-policy flag|disqualify]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { committedEnvFiles, structureScore, readmeScore, commitStats } from "./checks.mjs";
import { rank } from "./rank.mjs";

function parseArgs(argv) {
  const opts = { out: "out", top: 20, envPolicy: "flag" };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") opts.out = argv[++i];
    else if (a === "--top") opts.top = Number(argv[++i]);
    else if (a === "--since") opts.since = argv[++i];
    else if (a === "--until") opts.until = argv[++i];
    else if (a === "--env-policy") opts.envPolicy = argv[++i];
    else rest.push(a);
  }
  opts.csv = rest[0];
  return opts;
}

export function parseCsv(text) {
  const [header, ...rows] = text.trim().split(/\r?\n/);
  const cols = header.split(",").map((c) => c.trim().toLowerCase());
  const ti = cols.indexOf("team"), ri = cols.indexOf("repo");
  if (ri === -1) throw new Error("CSV needs a 'repo' column (and optionally 'team')");
  return rows.filter((r) => r.trim()).map((r, i) => {
    const cells = r.split(",").map((c) => c.trim());
    return { team: ti >= 0 ? cells[ti] : `team-${i + 1}`, repo: cells[ri] };
  });
}

function fetchRepo(repo, workDir, slug) {
  if (!/^https?:\/\//.test(repo)) return resolve(repo); // local path, for tests and dry runs
  const dest = join(workDir, slug);
  rmSync(dest, { recursive: true, force: true });
  execFileSync("git", ["clone", "--quiet", "--depth", "300", repo, dest], { stdio: "ignore", timeout: 120_000 });
  return dest;
}

export function screenOne(entry, dir, opts = {}) {
  return {
    team: entry.team,
    repo: entry.repo,
    envFiles: committedEnvFiles(dir),
    structure: structureScore(dir),
    readme: readmeScore(dir),
    history: commitStats(dir, { since: opts.since, until: opts.until }),
  };
}

export function shortlistMarkdown(ranked, { top, envPolicy }) {
  const lines = [`# Shortlist (top ${Math.min(top, ranked.length)} of ${ranked.length})`, "", `Env policy: ${envPolicy}. Draft for human approval.`, ""];
  ranked.slice(0, top).forEach((r, i) => {
    lines.push(`${i + 1}. **${r.team}** (${r.total}/10): ${r.reasons.join("; ")}. ${r.repo}`);
  });
  const flagged = ranked.filter((r) => r.envFiles.length);
  if (flagged.length) {
    lines.push("", "## Needs a judge's decision", "");
    flagged.forEach((r) => lines.push(`- **${r.team}**: committed ${r.envFiles.join(", ")}`));
  }
  const failed = ranked.filter((r) => r.error);
  if (failed.length) {
    lines.push("", "## Could not be screened", "");
    failed.forEach((r) => lines.push(`- **${r.team}**: ${r.error}`));
  }
  return lines.join("\n") + "\n";
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.csv) {
    console.error("Usage: node src/screen.mjs <repos.csv> [--out out] [--top 20] [--since DATE] [--until DATE] [--env-policy flag|disqualify]");
    process.exit(1);
  }
  const entries = parseCsv(readFileSync(opts.csv, "utf8"));
  const workDir = process.env.GITCHECK_WORKDIR ? resolve(process.env.GITCHECK_WORKDIR) : join(tmpdir(), "gitcheck-bots-work");
  mkdirSync(workDir, { recursive: true });
  mkdirSync(opts.out, { recursive: true });

  const results = [];
  for (const [i, entry] of entries.entries()) {
    const slug = `${i}-${entry.team.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}`;
    process.stdout.write(`screening ${entry.team} ... `);
    try {
      const dir = fetchRepo(entry.repo, workDir, slug);
      if (!existsSync(dir)) throw new Error("path not found");
      results.push(screenOne(entry, dir, opts));
      console.log("done");
    } catch (err) {
      console.log("failed");
      results.push({ ...entry, error: err.message.split("\n")[0], envFiles: [], structure: { score: 0, signals: {} }, readme: { score: 0, found: false, words: 0, sections: [] }, history: { score: 0, commits: 0, activeDays: 0, authors: 0, singleDump: true } });
    }
  }

  const ranked = rank(results, opts);
  writeFileSync(join(opts.out, "report.json"), JSON.stringify(ranked, null, 2));
  writeFileSync(join(opts.out, "shortlist.md"), shortlistMarkdown(ranked, opts));
  console.log(`\nWrote ${join(opts.out, "shortlist.md")} and report.json`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("screen.mjs")) {
  main();
}
