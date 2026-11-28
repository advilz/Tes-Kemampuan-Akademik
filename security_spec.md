# Security Specification: TKA Kelas 6 CAT & Admin Portal

## 1. Data Invariants
1. **Admin-Only Grade Recap & Keys**: Only verified admins (`adevilzaid@gmail.com` or active emails in `/adminEmails/{emailId}`) may read, list, create, update, or delete `/gradeRecords/{submissionId}` and `/examKeys/{examId}`. Students can never read answer keys, submissions, or score recaps.
2. **School & Exam Referential Integrity**: Every `/submissions/{submissionId}` document must reference an active `/schools/{schoolId}` and active, unlocked `/exams/{examId}`, and `answers.size()` must equal `exam.questionCount`.
3. **Immutable Submission State**: Once created with `status: 'submitted'` and `submittedAt == request.time`, students cannot read, alter, or delete submissions.
4. **Admin-Controlled Master Data & Student Roster**: Only admins can create, update, or delete `/schools/{schoolId}`, `/students/{studentId}`, and `/exams/{examId}`; only Super Admin may manage `/adminEmails/{emailId}`. Student PII in `/students/{studentId}` and `/examSessions/{sessionId}` is strictly isolated to verified admins (`isAdmin()`). Active schools and public question stems are readable on the Pusmendik student login & CAT screen.
5. **Strict Key & Size Guards**: Every document enforces exact `hasAll`/`hasOnly` key allowlists, string size limits, array size limits (`<= 60`), bounded `isValidAnswerEntry` checks (`int` or `{kind, values}` map), and `isValidId`/`isValidEmailId` path checks.
6. **Realtime Session Progress Lifecycle**: `/examSessions/{sessionId}` starts at `status: 'logged_in'`, transitions through `'in_progress'` with bounded progress counters and server timestamps (`lastActivityAt == request.time`), and locks terminally at `status: 'submitted'` atomically alongside `/submissions/{submissionId}`. Non-admins can never read or list `/examSessions`.
7. **Student Login Credential Isolation**: Plaintext `examPassword` is stored exclusively inside admin-only `/students/{studentId}` for exam card printing and password generation. Unauthenticated CAT login reads only a single targeted `/studentLogins/{participantNumber}` document containing a SHA-256 `passwordHash` (`list` is strictly admin-only).
8. **Single-Session Deduplication & PII-Free Draft Recovery**: `/examSessions/{sessionId}` uses deterministic IDs (`ses_{examId}_{studentUid}`) so a student has at most one active/completed session per exam without duplicates. In-progress answers and timer state are persisted in `/examDrafts/{sessionId}` with zero student PII (`allow list: if isAdmin()`), locked once `status == 'submitted'`.

## 2. The "Dirty Dozen" Payloads (All Must Yield PERMISSION_DENIED)
1. **Student reading `/gradeRecords/{id}`**: Non-admin attempts `getDoc` or `getDocs` on `/gradeRecords`.
2. **Student reading `/examKeys/{id}`**: Non-admin attempts `getDoc` on `/examKeys`.
3. **Student creating `/schools/{id}`**: Non-admin attempts to insert a manual school entry.
4. **Student creating `/exams/{id}`**: Non-admin attempts to publish or alter an exam.
5. **Inactive School Submission**: Submission references an inactive or non-existent `schoolId`.
6. **Inactive Exam Submission**: Submission references an inactive or non-existent `examId`.
7. **Shadow Field Injection**: Submission payload includes extra ghost field `score: 100` or `isAdmin: true`.
8. **Timestamp Forgery**: Client sends backdated `submittedAt` instead of `request.time`.
9. **Path ID Poisoning**: Client writes to `/submissions/` with a 200-char invalid ID containing spaces/slashes.
10. **Submission List/Read Snooping**: Non-admin attempts `getDoc` or `list` on `/submissions`.
11. **Post-Submit Tampering**: Non-admin attempts `updateDoc` or `deleteDoc` on `/submissions/{id}`.
12. **Unverified Email Spoof**: User with `email_verified: false` attempts to access admin resources.
