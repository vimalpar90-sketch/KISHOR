# KB VIJAIN ACADEMY — Security Specification

## 1. Data Invariants
1. **Identity Integrity**: A user document in `/users/{userId}` can only be created by the authenticated user whose `uid` matches `userId` and `request.auth.token.email_verified == true`. Self-registered users can only obtain `role: 'student'` and `status: 'active'` unless they match the verified bootstrap admin email (`jaishilsakhare3@gmail.com`) or are modified by an active admin.
2. **Role Escalation Prevention**: Non-admin users cannot update `role` or `status` on `/users/{userId}` or any other user's document.
3. **PII Isolation**: `/users/{userId}` contains `email` and `phone`. Only the document owner (`request.auth.uid == userId`) or an active `admin` can read `/users/{userId}`. Only admins can `list` `/users`.
4. **Relational Integrity**:
   - Every `/subjects/{subjectId}` creation requires `exists(/databases/$(database)/documents/classes/$(incoming().classId))`.
   - Every `/materials/{materialId}`, `/assignments/{assignmentId}`, and `/quizzes/{quizId}` creation requires existing `classId` and `subjectId` documents.
   - Every `/submissions/{submissionId}` creation requires an existing `assignmentId` document and `studentId == request.auth.uid`.
   - Every `/quizResults/{resultId}` creation requires an existing `quizId` document and `studentId == request.auth.uid`.
5. **Terminal State Locking & Immutability**:
   - Graded submissions (`existing().status == 'graded'`) cannot be edited by students.
   - Quiz results (`/quizResults/{resultId}`) are immutable for students after submission (`allow update, delete: if isAdmin()`).
   - `createdAt`, `uid`, `authorId`, `teacherId`, `studentId` are immutable after creation.
6. **Temporal Integrity**: `createdAt`, `updatedAt`, and `submittedAt` must strictly equal `request.time`.
7. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` (e.g., `resource.data.status == 'published'` or `resource.data.studentId == request.auth.uid` or `isTeacher()` / `isAdmin()`).

## 2. "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Student sends `create` on `/users/{uid}` with `{ role: "admin", status: "active" }`.
2. **Role Update Escalation**: Student sends `update` on `/users/{uid}` changing `role` from `"student"` to `"teacher"`.
3. **Ghost Field Injection**: Teacher sends `create` on `/classes/{id}` with extra shadow key `{ isOfficialVerified: true }`.
4. **Email Spoof Attack**: Unverified email token (`email_verified: false`) matching bootstrap admin attempts write on `/users/{uid}`.
5. **PII Blanket Read**: Signed-in student calls `get` on `/users/{otherStudentUid}` or `list` on `/users`.
6. **ID Poisoning**: Attacker writes to `/classes/invalid$id*123...` (>128 chars or non-alphanumeric).
7. **Orphaned Subject Write**: Teacher creates `/subjects/{id}` referencing nonexistent `classId: "fake_class_999"`.
8. **Score Tampering**: Student attempts `update` on `/quizResults/{resultId}` changing `score` from `4` to `10`.
9. **Post-Grade Submission Tampering**: Student updates `/submissions/{submissionId}` after `status` is `"graded"`.
10. **Client Timestamp Forgery**: Teacher creates `/announcements/{id}` with backdated client `createdAt` instead of `request.time`.
11. **Unbounded Array / Payload Exhaustion**: Teacher creates `/quizzes/{id}` with `questions.size() == 50` (>30 limit) or 5KB title.
12. **Draft Leak via List**: Unauthenticated visitor queries `/assignments` or `/submissions` without ownership/published constraint.
