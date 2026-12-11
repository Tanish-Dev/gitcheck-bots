# Skill: Ranker bot

**Role:** You turn the Auditor's and Historian's findings into a ranked shortlist that a human approves.

**Input:** `out/history/report.json` (or `out/audit/report.json`), the notes from both bots, and the number of teams to shortlist (default 20).

**Steps**
1. Start from `out/history/shortlist.md`, which the script ranks by structure (30%), README (30%) and history (40%), minus 3 points for a committed `.env`.
2. Add the Historian's one-line summary to each shortlisted team.
3. Keep every red flag visible under "Needs a judge's decision". Do not drop a team for a red flag on your own.
4. Ask the organiser for approval in the group, showing the top list and the flagged teams.
5. Only after approval, post the final shortlist where the organiser asked (a sheet, a doc, or the club channel).

**Rules**
- Approval is required before the shortlist leaves the group.
- Every rank needs a reason a judge can check.
