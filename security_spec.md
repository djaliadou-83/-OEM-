# OEM — Objectif Examens Mali : Security Specification

## 1. Data Invariants
1. **Role Integrity**: No user may self-assign `role: 'admin'` or write to `admins/{uid}` unless already an authenticated, verified admin (`isAdmin()`).
2. **Answer Key Isolation**: Correct answers (`exams/{examId}/private/answerKey`) are stored separately from public exam questions (`exams/{examId}`) and are readable/writable only by the owning teacher or an admin.
3. **Participation Uniqueness & Anti-Impersonation**: Starting an exam atomically creates both `submissions/{trackingCode}` and `examLocks/{lockId}`. A student cannot overwrite another student's submission without the matching `sessionToken`.
4. **Terminal State Locking**: Once a student copy reaches `submitted` or `graded`, the student can no longer modify answers or scores. Only the owning teacher or an admin may grade it.
5. **Server-Controlled Closing Time**: Submissions and auto-saves are bounded by Firestore server `request.time <= exam.endAt + 120s`.
6. **PII Isolation**: User profiles (`users/{uid}`) containing emails are readable only by the owner or an admin.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Self-promotion to admin in `users/{uid}` (`role: 'admin'`). -> Denied (`role == 'teacher'` enforced on create).
2. Modifying `role` or `status` in `users/{uid}` as a non-admin. -> Denied (`affectedKeys().hasOnly(['displayName', 'schoolName', 'updatedAt'])`).
3. Unverified email trying to create an exam (`email_verified: false`). -> Denied (`isVerifiedUser()`).
4. Ghost field injection (`isVerified: true`) on `exams/{examId}` or `submissions/{id}`. -> Denied (`keys().hasOnly(...)` + `affectedKeys().hasOnly(...)`).
5. Reading another teacher's `exams/{examId}/private/answerKey`. -> Denied (`teacherId == request.auth.uid || isAdmin()`).
6. Student listing all `submissions` (`getDocs(collection(db, 'submissions'))`). -> Denied (`resource.data.teacherId == request.auth.uid || isAdmin()`).
7. Student modifying a `submitted` copy back to `in_progress`. -> Denied (`existing().status == 'in_progress'`).
8. Student tampering with `score` or `teacherComment` during exam auto-save. -> Denied (`affectedKeys().hasOnly(['answers', 'status', 'submittedAt', 'updatedAt', 'timeSpentSeconds'])`).
9. Student submitting after exam `endAt` + grace window. -> Denied (`request.time <= exam.endAt + duration.value(120, 's')`).
10. Creating an orphaned `submission` for a non-existent `examId`. -> Denied (`exists(/databases/$(database)/documents/exams/$(incoming().examId))`).
11. Oversized 1MB ID string in `exams/{examId}`. -> Denied (`isValidId(examId)`).
12. Client-spoofed `createdAt` or `updatedAt` timestamp. -> Denied (`== request.time`).
