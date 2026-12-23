# ADR-0043: Report cards, part 2: internal and consolidated exams, remarks, branding, and reports by organization type

Status: Accepted
Date: 2026-12-23

Adds to ADR-0035, ADR-0037, ADR-0041 and ADR-0042. Replaces ADR-0042 point 7 and ADR-0041 point 7 for reports: which reports an organization has now follows its type.

## Context

The owner checked a list of report card cases against the module and asked for the missing ones: internal marks added to the external exam, a yearly card from several exams with weights, teacher remarks, attendance on the card, a brand color, a watermark, the principal's signature and stamp, a live preview, and reports that follow the type of organization. An intermediate college's main report is the progress report, but the owner wants to keep the report card of one exam there too, because parents and students read it in the portal.

## Decision

1. **Parts of an exam** (`exam_parts`): an exam names other exams, as INTERNAL or CONSOLIDATED with a weight. One table, because the rules for choosing them are the same. The weights are for the other exams; the exam itself takes the rest of 100 %, so the total is always right.
2. **Internal exams are added inside the one calculation of results** (`computeResults`), so the results screen, ranks, overviews, cards and the portal always agree. Passing needs the pass marks of every part, as colleges require. A missing part keeps the result INCOMPLETE; an exempt part is left out.
3. **The consolidated card** gives every subject out of 100: the weighted average of its percentages. It is worked out when shown, never stored. The pass percentage is the main exam's. A period (`from`, `to`) leaves exams out and scales the other weights up.
4. **Locking:** an exam is locked after its parts and a part is unlocked after the exams using it, because parents see the results of a locked exam and they must not change.
5. **Reports by type** (`report-types.ts`): School all; Intermediate the report card and the progress report; Degree and Engineering the report card with internal exams. The API refuses the others; `GET /report-card-settings` tells the web app what to show. Semesters, credits, SGPA / CGPA and new layouts per type wait for the owner's approval of the designs.
6. **Remarks** (`exam_remarks`) are entered by those who may enter marks, while the exam is open.
7. **Signature and stamp per branch** live in the Evaluation service (`branch_report_card_images`, keyed by the branch's id), not on Academic's branch: only report cards use them, and Academic needn't know about them. Images stay PNG or JPG because the PDF library (pdfkit) can't read WebP or GIF.
8. **The preview** draws the real PDF code with a made-up student, so what is seen is what is printed and no real student's marks are shown.

## Consequences

- Three new tables with row security and two new columns on `report_card_settings` (migration `20261223070029_report_cards_part_2`).
- Progress reports of schools keep working; degree and engineering organizations no longer get progress reports (403).
- The default Branch admin role has no evaluation settings, so the organization's admin uploads the signatures, or a role with `evaluation.settings.update` at the branch does.
- Report cards now call the Attendance service, ten students at a time; when it doesn't answer, the card is made without attendance.
- The progress report is still not in the portal.

## Alternatives considered

- **`internalExamIds` and a JSON of weights on the exam:** rejected. The database can't check ids in JSON, and "which exams use this one" (for locking and deleting) would need a scan.
- **Typing every weight, the exam's own included:** rejected. People would have to make the sum right by hand.
- **Suggested colors worked out and stored by the API:** rejected. The browser already has the logo; it reads the colors there and only the chosen one is saved.
