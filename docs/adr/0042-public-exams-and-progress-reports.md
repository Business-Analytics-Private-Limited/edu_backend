# ADR-0042: Public exams, progress reports with the CPI, and marks reports

Status: Accepted
Date: 2026-12-23

Adds to ADR-0035, ADR-0037 and ADR-0041; replaces nothing. The report card of one exam (ADR-0037) stays as it is and stays the report card of schools.

## Context

The owner's earlier application (a requirements reference only, ADR-0007) gives an intermediate (+2) college three things the Evaluation module doesn't have:

- **Public examination results:** Jr / Sr Inter IPE, betterment, JEE, EAMCET. The board or agency holds the exam; the college imports each student's official result (hall ticket, marks per paper, total, grade, rank).
- **A cumulative report card:** every exam of each kind (MAINS, ADV, IPE ...) with marks, subject ranks, total, %, total rank and the **CPI** (Cumulative Performance Index), beside the class average and the five best totals; then public results, the overall percentage of both years, and attendance per month.
- **An exam report of chosen students** (the top rankers): one CSV with every exam between two dates.

One of its calculations was wrong: the overall percentage was `((sr + jr) / 20) * 10`, which isn't a percentage (1000 of 1000 gave 500).

## Decision

1. **Public exam types** (`public_exam_types`, `public_exam_papers`): the organization's own list, each with a stage (first year, first-year betterment, second year, entrance) and its papers with maximums. Papers aren't Academic subjects: the board's papers (Maths 1A, Physics practical) differ from what a section studies. `POST /public-exam-types/usual` adds the common ones in one step. Their maximums follow the long-standing 1000-mark scheme; **boards change it, so the college checks and edits them**.
2. **Results** (`public_exam_results`, `public_exam_marks`): one per student, exam and academic year; uploading again replaces it. Uploaded from a sheet keyed by admission number, checked first like the marks upload. The section and branch are the student's own in that year, not typed. What the sheet says for total, maximum and percentage wins (it is the official memo; JEE's percentage is a percentile); otherwise they are worked out from the papers written. No upload record is kept: the counts are in the audit log, and the rows left out are returned with their reasons.
3. **Overall percentage** = (first year total + second year total) / (their maximums) × 100, shown once both are there. A betterment total counts only when it is higher.
4. **Progress report** (`/progress-reports`): per exam type, the student's exams in the period, oldest first. **CPI after an exam = the average percentage of the student's exams of that type so far**, leaving out exams with a total of 0 (missed) or with marks still missing. Class average and top five are over the students with complete marks who wrote at least one paper. Marks and ranks come from the same calculation as the results screen. Attendance is per month from the Attendance service, left out when the module is off or doesn't answer.
5. **Marks report** (`POST /marks-report`): chosen students × every exam of chosen types between two days, with how many they wrote and missed. The web app writes the CSV.
6. **Permissions:** the existing ones: `evaluation.settings.update` for types, `evaluation.marks.import` to upload and delete results, `evaluation.marks.view` to see results and reports, at the student's branch.
7. **Scope:** nothing is tied to the organization type; an organization that adds no public exam types sees no change.

## Consequences

- Four new tables with row security (migration `20261223070000_public_exams`).
- `GET /exams/:id/results` also gives `classFigures` (class average total, five best totals).
- The Evaluation service now calls the Attendance service (reading only).
- EAMCET sheets need an admission number column; the old ones had only the application number.
- Not in the student portal yet.

## Alternatives considered

- **Public exams as ordinary exams:** rejected. They have hall tickets, grades and state ranks, no schedule or lock, and papers that no section studies.
- **Fixed columns per public exam** (the old application): rejected. Every change by a board would need a code change.
- **Storing the CPI:** rejected. It depends on the period chosen and changes with every corrected mark; it is worked out when shown.
