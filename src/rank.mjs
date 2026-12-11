// Turns check results into a score with plain-language reasons.
export const WEIGHTS = { structure: 0.3, readme: 0.3, history: 0.4 };

export function scoreRepo(result, { envPolicy = "flag" } = {}) {
  const { structure, readme, history, envFiles } = result;
  let total = 10 * (WEIGHTS.structure * structure.score / 10 + WEIGHTS.readme * readme.score / 10 + WEIGHTS.history * history.score / 10);
  const reasons = [];
  if (envFiles.length) {
    reasons.push(`committed ${envFiles.join(", ")}`);
    if (envPolicy === "disqualify") total = 0;
    else total -= 3;
  }
  if (!readme.found) reasons.push("no README");
  else if (readme.words < 80) reasons.push(`thin README (${readme.words} words)`);
  else reasons.push(`README covers ${readme.sections.join(", ") || "basics"}`);
  if (history.singleDump) reasons.push(`only ${history.commits} commit(s), looks like one upload`);
  else reasons.push(`${history.commits} commits over ${history.activeDays} day(s) by ${history.authors} author(s)`);
  if (!structure.signals.manifest) reasons.push("no dependency manifest");
  if (structure.signals.tests) reasons.push("has tests");
  return { total: Math.max(0, Math.round(total * 10) / 10), reasons, disqualified: envPolicy === "disqualify" && envFiles.length > 0 };
}

export function rank(results, opts) {
  return results
    .map((r) => ({ ...r, ...scoreRepo(r, opts) }))
    .sort((a, b) => b.total - a.total);
}
