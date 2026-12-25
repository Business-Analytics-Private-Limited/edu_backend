# Module: evaluation (exam types, exams with subjects and marks, marks upload, results)

| | |
|---|---|
| Status | **Built**: part 1 (ADR-0035), part 2 (ADR-0037): syllabus, grades, report cards, overviews, portal results; intermediate (+2) colleges (ADR-0041): exam type patterns, negative marks, optional pass marks, subject ranks; public exams and progress reports (ADR-0042); report cards part 2 (ADR-0043): internal + external exams, consolidated cards, remarks, brand color, signatures, live preview |
| Code | `apps/evaluation/src/modules/evaluation/` (Evaluation service) |
| Tables | `exam_types`, `exam_type_subjects`, `exams`, `exam_subjects`, `exam_marks`, `marks_uploads`, `grading_schemes`, `grading_bands`, `report_card_settings`, `public_exam_types`, `public_exam_papers`, `public_exam_results`, `public_exam_marks`, `exam_parts`, `exam_remarks`, `branch_report_card_images` (and `chapters` in Academic) |
| Decisions | [ADR-0035](../adr/0035-evaluation-exams-and-marks.md), [ADR-0037](../adr/0037-evaluation-syllabus-grades-report-cards.md), [ADR-0041](../adr/0041-evaluation-for-intermediate-colleges.md), [ADR-0042](../adr/0042-public-exams-and-progress-reports.md), [ADR-0043](../adr/0043-report-cards-part-2.md) |
| Switched on by | the super admin, per organization (module key `evaluation`, needs `academic` and `students`) |

## In plain words

- **Exam types:** the organization's kinds of exam (Weekly test, Quarterly, Half-yearly, Grand test …), each with a short code. A type in use can be switched off but not deleted.
- **An exam:**
  - has a type, an academic year, a name (unique in the year) and dates inside the year;
  - is **for a part of the structure**: a year (all its sections), a group, a stream, or one section;
  - is held at **one branch or every branch**;
  - has its **subjects**, each with maximum and pass marks, an optional date and an optional **portion** ("Ch 1-4, Trigonometry").
- **Each section has its own subjects:** those attached to it or to a class above it (Academic → subjects of a class). The New exam form offers the chosen part's subjects, ticked, with where each is attached. A section with no subjects attached takes every subject of the exam; a subject no section has attached is for every section.
- **Who takes part:** the students placed in the exam's sections during the exam dates. A student who changed section counts in the latest one. Each student is expected to have marks in their section's subjects (plus any subject they already have a mark in).
- **Marks:** per student and subject: a number (PRESENT), ABSENT, or EXEMPT (left out of the totals). Each mark keeps the student's section and branch at the time.
  - **By hand:** a section's grid.
  - **By CSV:** `admissionNo` plus one column per subject code; `AB` absent, `EX` exempt, blank or `-` keeps the mark (the template writes `-` for a subject the section doesn't have). Check first, then upload. Valid rows are saved; the rest are listed with reasons in the upload record (MKS-0001 …).
- **Locking:** a locked exam takes no marks until it is unlocked.
- **Results:** total, percentage, PASS / FAIL / INCOMPLETE, and ranks in the section and the whole exam (1, 2, 2, 4 for ties).

## API (`/api/v1`)

| Method | Path | Permission |
|---|---|---|
| GET | `/exam-types` | `evaluation.exam.view` |
| POST / PATCH / DELETE | `/exam-types[/:id]` | `evaluation.settings.update` for the whole organization |
| GET | `/exams?academicYearId=&branchId=&examTypeId=&status=` | `evaluation.exam.view` |
| GET | `/exams/subject-options?classId=&branchId=` | `evaluation.exam.create`: the chosen part's subjects (`sections` having each, `attachedTo`), `otherSubjects`, `sectionsWithoutSubjects` |
| POST | `/exams` | `evaluation.exam.create`: `{ examTypeId, academicYearId, name, classId, branchId?, startsOn, endsOn, subjects: [{ subjectId, maxMarks, passMarks, examDate?, portion? }] }`; for every branch it needs the permission for the whole organization |
| GET | `/exams/:id` | `evaluation.exam.view`: subjects, sections with students and marks entered |
| PATCH | `/exams/:id` | `evaluation.exam.update`: name, type, dates, `subjects` (replaces the list; a subject with marks stays) |
| DELETE | `/exams/:id` | `evaluation.exam.delete`: only without marks |
| POST | `/exams/:id/lock`, `/exams/:id/unlock` | `evaluation.exam.update` |
| GET | `/exams/:id/marks?sectionId=` | `evaluation.marks.view` at the section's branch |
| PUT | `/exams/:id/marks` | `evaluation.marks.enter`: `{ sectionId, entries: [{ studentId, subjectId, status: PRESENT\|ABSENT\|EXEMPT\|CLEAR, marks? }] }` |
| POST | `/exams/:id/marks/upload` | `evaluation.marks.import`: `{ dryRun?, fileName?, rows: [{ heading: value }] }` → counts, rows left out with reasons, `upload` (MKS-0001) |
| GET | `/exams/:id/results?sectionId=&search=&page=&pageSize=` | `evaluation.marks.view`. With `page`, only that page of the students (100, at most 200); `total` = students found, `visibleSections` = every section to choose from. The summary, ranks and class figures never depend on the page or the search |
| GET | `/exams/:id/uploads`, `/marks-uploads/:id` | `evaluation.marks.view` |

## Rules (tested in `test/evaluation.e2e-spec.ts`)

1. **Checked when an exam is created or changed:**
   - the dates lie inside the academic year, and the year isn't closed;
   - pass marks are not above the maximum;
   - a subject's own date (if given) lies inside the exam's dates, also after the exam's dates change;
   - at least one active section takes part.
2. A subject with marks can't be removed from an exam, and its maximum can't go below a mark already entered. An exam with marks can't be deleted.
3. Marks need the permission at the student's or section's branch. In an upload, a row of another branch is left out with the reason.
4. A locked exam takes no marks.
5. **Results:**
   - over the student's subjects only (a subject the section doesn't have shows "n/a");
   - EXEMPT subjects don't count;
   - ABSENT, or below the pass marks, in a subject means FAIL;
   - a subject without marks means INCOMPLETE;
   - ranks are over all students of the exam with complete marks, so every screen shows the same rank.
6. Every change is in the audit log. Another organization sees none of it (row security on all five tables).
7. Students, sections, branches, years and subjects are stored as plain ids, so the module can become its own service (ADR-0024).

## Screens (web app → Evaluation)

- **Exams:** filters by year and type; New exam.
- **New exam**, in two steps:
  1. branch (or every branch) and "For" (a part of the structure or one section);
  2. type, year, name, dates, and that part's subjects (ticked) with maximum and pass marks, date and portion.
- **An exam:**
  - subjects;
  - every section with students and "marks in";
  - Enter marks, Upload marks, Results, Edit (while open), Lock / Unlock, Delete (without marks);
  - the list of marks uploads.
- **Edit exam:** type, name, dates and subjects (maximum and pass marks, date, portion, chapters); where it is held can't change.
- **Marks:** a section's grid (number, AB, EX; empty a box to remove a mark).
- **Upload marks:** download the template (the students, with marks so far), Check the file, Upload marks. The upload record lists the rows left out with their reasons.
- **Results:** summary (passed, failed, incomplete, average), each student's marks, total, %, result, ranks.
- **Exam types:** add, switch off, delete (unused).

## Part 2 (ADR-0037)

- **Syllabus:** each subject's chapters, in order (Academic → a subject → Chapters). An exam ticks the chapters it covers per subject. A ticked chapter can be switched off but not deleted.
- **Grades:** grading schemes ("from 90 % up: A+, grade point 10"). The first scheme is the default; an exam may choose another. Results show a grade per subject, an overall grade and a GPA (when every band has a grade point). ABSENT counts as 0 %; EXEMPT has no grade.
- **Report cards:** settings (title, header line, signatures, footer, logo); a PDF for one student, or one PDF for a section, a branch or everything the user may see.
- **Overviews:** an exam by branch, group and section, per subject, toppers, weakest subjects, grade spread; a year's exams side by side.
- **Portal:** parents and students see LOCKED exams only: marks, total, %, grade, result, section rank, and the report card PDF.

| Method | Path | Permission |
|---|---|---|
| GET / POST | `/subjects/:id/chapters` | `academic.subject.view` / `.update` |
| PUT | `/subjects/:id/chapters/order` | `academic.subject.update` |
| PATCH / DELETE | `/chapters/:id` | `academic.subject.update` (delete only if no exam ticked it) |
| GET | `/grading-schemes` | `evaluation.exam.view` |
| POST / PATCH / DELETE | `/grading-schemes[/:id]` | `evaluation.settings.update` (delete only if unused) |
| GET / PUT | `/report-card-settings` | `evaluation.exam.view` / `evaluation.settings.update` |
| GET / PUT / DELETE | `/report-card-settings/logo` | view / `evaluation.settings.update` (PNG or JPG, 5 MB) |
| GET | `/exams/:id/report-cards?sectionId=&branchId=` | `evaluation.marks.view` (PDF, only branches the user may see) |
| GET | `/exams/:id/report-cards/:studentId` | `evaluation.marks.view` at the student's branch (PDF) |
| GET | `/exams/:id/overview` | `evaluation.marks.view` |
| GET | `/exam-overview?academicYearId=` | `evaluation.marks.view` |
| GET | `/portal/students/:id/exams[/:examId[/report-card]]` | portal login linked to the student |

Rules tested in `test/evaluation-part2.e2e-spec.ts`.

## Intermediate (+2) colleges (ADR-0041)

- **Exam type patterns:** an exam type may keep its usual subjects with maximum and optional pass marks (MAINS = Physics, Chemistry, Maths, 100 each, no pass marks) and whether marks may be below zero. A new exam without a subject list takes the pattern, keeping the subjects the chosen part has; the New exam form pre-fills from it.
- **Negative marks:** in such an exam a mark may be below zero, down to minus the maximum. Can't be switched off while a mark below zero is entered.
- **Optional pass marks:** a subject without pass marks never fails (absent = 0). A student with no subject that has pass marks gets **COMPLETE** instead of PASS (summary: `complete`).
- **Subject ranks:** results give `subjectRanks` (subject id -> rank over the whole exam, ties 1, 2, 2, 4).
- **Old mark sheets:** `ADM_No`, "Physics Marks" are understood; branch, section, stream, student type, a subject's "out of" / "rank", total, out of, total rank, percent ... are ignored without a warning.

| Method | Path | What changed |
|---|---|---|
| GET | `/exam-types` | each type has `negativeMarks` and `subjects` (its pattern: `subjectId`, `code`, `name`, `maxMarks`, `passMarks`) |
| POST / PATCH | `/exam-types[/:id]` | accept `negativeMarks` and `subjects: [{ subjectId, maxMarks, passMarks? }]` (PATCH replaces the list) |
| POST | `/exams` | `subjects` optional (from the pattern), `negativeMarks` optional (from the type); `passMarks` optional per subject |
| PATCH | `/exams/:id` | `negativeMarks` |
| GET | `/exams/:id/results` | `result` may be `COMPLETE`; `subjectRanks` per student; `summary.complete` |

Rules tested in `test/evaluation-intermediate.e2e-spec.ts` and `exams.spec.ts`.

## Public exams, progress reports and marks reports (ADR-0042)

- **Public exam types:** the board and entrance exams results are kept of (Jr / Sr Inter IPE, betterment, JEE, EAMCET, NEET), each with its papers and maximums. "Add the usual ones" adds the common +2 ones; **check their maximums**, because boards change them.
- **Results:** a CSV per exam and academic year. Columns: admission number, hall ticket, application no, one per paper (code or name; `AB` = absent), total, out of, percentage, grade, result, rank, category rank, category, mode. Check first, then upload; the rows left out come back with reasons. Uploading again replaces a student's result.
- **Overall percentage:** (first year + second year) / their maximums. A betterment counts only when it is higher.
- **Progress report** (the +2 report card): per exam type, every exam with marks, subject ranks, total, %, total rank and CPI, the class average and the five best totals; public results; attendance per month. One student (screen or PDF) or a whole section (one PDF).
- **CPI (Cumulative Performance Index):** the average percentage of the student's exams of that type so far in the period, leaving out exams with a total of 0 or incomplete marks. Example: 80 %, then 60 % gives 80, then 70.
- **Marks report:** chosen students and every exam of some types between two days, for a CSV (top rankers).

| Method | Path | Permission |
|---|---|---|
| GET | `/public-exam-types` | `evaluation.exam.view` |
| POST / PATCH / DELETE | `/public-exam-types[/:id]`, POST `/public-exam-types/usual` | `evaluation.settings.update` for the whole organization (delete only without results) |
| GET | `/public-exam-results?academicYearId=&typeId=&branchId=&search=` | `evaluation.marks.view` (search: admission number or hall ticket) |
| POST | `/public-exam-results/upload` | `evaluation.marks.import`: `{ typeId, academicYearId, dryRun?, fileName?, rows }` |
| DELETE | `/public-exam-results/:id` | `evaluation.marks.import` at the student's branch |
| GET | `/progress-reports/:studentId[/pdf]?from=&to=&examTypeIds=` | `evaluation.marks.view` at the student's branch |
| GET | `/progress-reports?sectionId=&academicYearId=&from=&to=&examTypeIds=` | `evaluation.marks.view` at the section's branch (one PDF) |
| POST | `/marks-report` | `evaluation.marks.view`: `{ studentIds, examTypeIds, from, to }` (students elsewhere are left out) |
| GET | `/exams/:id/results` | also `classFigures`: `students`, `averageTotal`, `topFive` |

Rules tested in `test/public-exams.e2e-spec.ts` and `public-exams.spec.ts`.

## Report cards, part 2 (ADR-0043)

- **Which reports an organization has** (`report-types.ts`; the API refuses the others with 403, the web app hides them; `GET /report-card-settings` gives them as `reports`):

  | Type | Report card | Internal + external | Consolidated | Progress report |
  |---|---|---|---|---|
  | School | yes | yes | yes | yes |
  | Intermediate | yes | no | no | yes (the main one) |
  | Degree, Engineering | yes | yes | no | no |

- **Internal + external:** an exam may name internal exams. Their marks are added to its own, subject by subject, everywhere (results, ranks, overviews, cards, portal). A student must also reach each part's own pass marks; a missing part leaves the result INCOMPLETE. Example: 15 of 20 + 45 of 80 = 60 of 100.
- **Consolidated report card:** an exam may name other exams with a weight in %; the exam itself takes the rest. Each subject is out of 100. Example: FA1 20 % and Annual 80 %, with 80 % and 60 % in Maths = 16 + 48 = 64. With `from` / `to`, only the exams of that period count and their weights are scaled up to 100 %.
- **Rules for the exams chosen:** same academic year, held for every section of this exam, not themselves made of others. An exam is locked after its parts, a part is unlocked after the exams that use it, and an exam in use can't be deleted.
- **Remarks:** one per student and exam, while the exam is open; printed on the report card and the consolidated card.
- **Attendance on the card:** days marked, present, absent and late per month, from the start of the year to the exam's last day (needs the Attendance module).
- **Look:** a brand color, the logo as a pale watermark, and a principal's signature and stamp per branch (PNG or JPG). The preview draws a made-up student with the settings as typed and saves nothing.

| Method | Path | Permission |
|---|---|---|
| POST / PATCH | `/exams[/:id]` | also `internalExamIds: [id]`, `consolidatedExams: [{ examId, weight }]` (an empty list removes them) |
| GET | `/exams`, `/exams/:id` | also `internalExams`, `consolidatedExams` (with `weight`) and `ownWeight` |
| GET | `/exams/:id/consolidated-report-cards[/:studentId]?from=&to=` (all: also `sectionId`, `branchId`) | `evaluation.marks.view` (PDF) |
| GET / PUT | `/exams/:id/remarks` (GET `?sectionId=`; PUT `{ sectionId, entries: [{ studentId, remark }] }`, an empty remark removes it) | `evaluation.marks.view` / `evaluation.marks.enter` at the section's branch |
| PUT | `/report-card-settings` | also `primaryColor` (`#rrggbb`, empty = none) and `watermark` |
| POST | `/report-card-settings/preview` | `evaluation.settings.update`: the settings as typed, `card: REPORT_CARD \| CONSOLIDATED \| PROGRESS`, `branchId?` (PDF) |
| GET | `/report-card-settings/branches` | `evaluation.settings.update`: the branches the user looks after |
| GET / PUT / DELETE | `/report-card-settings/branches/:branchId/signature`, `.../stamp` | `evaluation.settings.update` at the branch |
| GET | `/portal/students/:id/exams/:examId/consolidated-report-card` | portal login linked to the student (LOCKED exams) |

Rules tested in `test/report-cards.e2e-spec.ts` and `report-cards-part-2.spec.ts`.
