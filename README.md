# gitcheck-bots

A team of three Grok Bots that takes the first pass on hackathon submissions:

- **Auditor:** clones each repo, flags committed `.env` files and checks the project structure.
- **Historian:** reads the README and commit history, inside the event's coding window.
- **Ranker:** turns both into a ranked shortlist with a reason for every rank, and waits for a human to approve it.

The bots do the reading and the writing. The scoring itself is a small, deterministic Node script, so every number can be explained. It grew out of GitCheck, the screening tool our college tech club uses for its hackathons.

Built for a community demo at the Grok Bot Meetup Pune, 19 Dec 2026.

## Run the screening script yourself

Needs Node 20+ and git. No dependencies.

```bash
node src/screen.mjs demo/repos.sample.csv --out out --top 20
# optional: --since 2026-12-01 --until 2026-12-03 --env-policy disqualify
```

Input is a CSV with `team,repo` columns. Output:

- `out/shortlist.md`: the ranked list with reasons, plus teams that need a judge's decision
- `out/report.json`: every check, per team

## Scoring

| Part | Weight | What counts |
| --- | --- | --- |
| Structure | 30% | dependency manifest, `.gitignore`, source folder, tests, licence |
| README | 30% | length and whether it covers setup, usage, features, demo |
| History | 40% | number of commits, active days, authors, real commit messages |

A committed `.env` costs 3 points, or scores 0 with `--env-policy disqualify`. The bots never open its contents.

## Set up the bots

1. Create three bots in one Grok Bot group: Auditor, Historian, Ranker.
2. Give each the matching skill from `skills/`.
3. Turn on approval for anything that posts outside the group.
4. Drop a submissions CSV in the group and ask the Auditor to start.

The live demo plan is in `demo/RUN-SHEET.md`.

## Tests

```bash
npm test
```
