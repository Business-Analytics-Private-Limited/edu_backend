# ADR-0041: Evaluation for intermediate (+2) colleges: exam patterns, negative marks, optional pass marks, subject ranks

Status: Accepted
Date: 2026-12-21

Amends ADR-0035 (pass marks are no longer required; marks may be below zero in some exams) and ADR-0037 (report cards show "-" for a subject without pass marks). Everything else of both stays.

## Context

The owner tried the Evaluation module with the mark sheets of an intermediate (+2) college and ran into problems when creating exams and importing marks. The owner's earlier application (a requirements reference only, ADR-0007) shows how such a college works:

- It holds many exams of a few fixed **kinds**: JEE Main (MAINS), JEE Advanced (ADV), EAMCET, NEET, BITSAT, JIPMER, AIIMS, speed tests, and the board-pattern IPE. Each kind always has the same subjects and maximum marks (MAINS: Physics, Chemistry, Maths, 100 each; IPE: English, Sanskrit, Maths A, Maths B, Physics, Chemistry).
- One sheet per exam and batch, for every campus and section at once, keyed by admission number.
- Competitive exams use **negative marking**: a subject or a total below zero is normal.
- Competitive exams have **no pass marks**: students get marks and ranks (total rank, Physics rank, Chemistry rank, Maths rank), never PASS / FAIL. IPE has pass marks.
- The sheets carry extra columns: branch, section, "Physics Out Of", "Physics Rank", total, out of, total rank, percent.

In the current module each exam needs every subject with maximum and pass marks typed again, a negative mark is refused, every student gets PASS or FAIL, there are no subject ranks, and the old sheets' extra columns are reported as unknown.

Schools (primary and high school) work as before; the owner is happy with the module for them.

## Decision

1. **Exam type patterns.** An exam type may keep its usual subjects with maximum and (optional) pass marks (`exam_type_subjects`), and whether its marks may go below zero (`exam_types.negative_marks`). Managed with `evaluation.settings.update`, like the type. Changing a pattern doesn't change exams made before.
2. **An exam from the pattern.** `POST /exams` without `subjects` takes the type's pattern, keeping the subjects the chosen part of the structure has (attached to a section or a class above it; the whole pattern when no section has subjects attached). The web form pre-fills the subjects from the pattern, so the person still sees and may change them. `negativeMarks` is copied from the type unless the request says otherwise.
3. **Negative marks** (`exams.negative_marks`). In such an exam a mark may be below zero, down to minus the subject's maximum, by hand and by upload. Negative marks can't be switched off while a mark below zero is entered. The database check on `exam_marks` no longer requires marks ≥ 0; the service keeps the rule.
4. **Optional pass marks.** `exam_subjects.pass_marks` and `exam_type_subjects.pass_marks` may be empty. A subject without pass marks never fails (absent counts as 0 in the total). A student none of whose subjects has pass marks gets the new result **COMPLETE** (all marks in) instead of PASS; INCOMPLETE stays. The results summary counts `complete`; overviews give no pass percentage for such a subject; report cards show "-" as its pass marks and "Marks complete" as the result.
5. **Subject ranks.** Results give each student's rank in every subject over the whole exam (`subjectRanks`, by subject id), among the students with marks in it, with the same ties rule (1, 2, 2, 4). The total rank stays as before (students with complete marks).
6. **Old mark sheets.** The upload reads `ADM_No` as the admission number, "Physics Marks" as Physics, and ignores without a warning the columns the service works out itself: branch, section, stream, group, student type, batch, a subject's "out of" / "rank", total, out of, total rank, rank, percent, result, grade, mobile. Two columns for one subject are refused.
7. **Scope.** Nothing here is tied to the organization type, so a school may also use patterns; the defaults (no pattern, no negative marks) keep schools exactly as they were.

Left for later, with report cards: the cumulative performance index (a student's average percentage over all exams of a kind in a period). Public examination results (board results imported per hall ticket) stay a separate module.

## Consequences

- An intermediate college creates a weekly MAINS test in one step and uploads its existing sheet as it is.
- `result` may now be `COMPLETE`; the web app, the portal and the report card PDF show it.
- `exam_subjects.pass_marks` is nullable: API clients must accept `passMarks: null`.
- One new table with row security (migration `20261221090000_intermediate_exam_patterns`).

## Alternatives considered

- **A separate "intermediate evaluation" module** with the old sheet's fixed subject columns: rejected. It would duplicate exams, marks and results, and fix the subjects in code; patterns give the same speed with the organization's own subjects.
- **Taking ranks from the sheet** (the OMR software's ranks): rejected. Ranks are worked out from the marks so that every screen, report card and the portal agree; the sheet's rank columns are ignored.
- **A per-exam "pass / fail on or off" switch** instead of optional pass marks: rejected. An exam can mix subjects with and without pass marks, and optional pass marks say it per subject.
