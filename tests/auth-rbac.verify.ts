import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

function emailToApprovalId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9_\-]/g, '_').slice(0, 128);
}

test('emailToApprovalId matches Firestore isValidId rules and normalizes case/symbols', () => {
  const cases = [
    'Teacher.One@kbvijain.edu.in',
    '  ADMIN+Staff_01@School.Org ',
    'simple@example.com',
  ];

  for (const raw of cases) {
    const id = emailToApprovalId(raw);
    assert.ok(id.length >= 1 && id.length <= 128, `Expected valid ID length for ${raw}`);
    assert.match(id, /^[a-z0-9_\-]+$/, `Expected valid Firestore ID chars for ${id}`);
  }

  assert.equal(
    emailToApprovalId('Teacher.One@KBVijain.Edu.In'),
    emailToApprovalId('teacher.one@kbvijain.edu.in')
  );
});

test('firestore.rules enforces strict role isolation and admin-only teacher approval', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf-8');

  // Default deny net
  assert.match(rules, /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/);

  // Teacher approvals are admin-only for listing, creating, updating, deleting
  assert.match(
    rules,
    /match \/teacherApprovals\/\{approvalId\}[\s\S]*allow list: if isAdmin\(\);[\s\S]*allow create: if isAdmin\(\)[\s\S]*allow update: if isAdmin\(\)[\s\S]*allow delete: if isValidId\(approvalId\) && isAdmin\(\);/
  );

  // Users cannot self-create teacher accounts without admin approval, nor self-promote via update
  assert.match(rules, /incoming\(\)\.role == 'student'[\s\S]*incoming\(\)\.role == 'teacher'[\s\S]*hasValidTeacherApproval\(\)/);
  assert.match(rules, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rules, /incoming\(\)\.status == existing\(\)\.status/);

  // Approved students can only claim teacher role when Admin created a valid approval record and only touch permitted keys
  assert.match(
    rules,
    /existing\(\)\.role == 'student'[\s\S]*incoming\(\)\.role == 'teacher'[\s\S]*hasValidTeacherApproval\(\)[\s\S]*affectedKeys\(\)\.hasOnly\(\['role', 'teacherRequestStatus', 'updatedAt'\]\)/
  );

  // Active account requirement on teacher/student portal collections & bounds checks
  assert.match(rules, /function isActiveUser\(\)\s*\{\s*return isEmailVerified\(\) && userDocExists\(\) && userDoc\(\)\.status == 'active';/);
  assert.match(rules, /match \/submissions\/\{submissionId\}[\s\S]*existing\(\)\.studentId == request\.auth\.uid \|\| isTeacher\(\)/);
  assert.match(rules, /match \/quizResults\/\{resultId\}[\s\S]*existing\(\)\.studentId == request\.auth\.uid \|\| isTeacher\(\)/);
  assert.match(rules, /data\.grade is number && data\.grade >= 0 && data\.grade <= 1000/);
  assert.match(rules, /data\.score <= data\.totalQuestions/);
});

test('server enforces student materialId scoping on PDF downloads', () => {
  const serverPath = path.resolve(process.cwd(), 'server.ts');
  const serverCode = fs.readFileSync(serverPath, 'utf-8');
  assert.match(
    serverCode,
    /if \(req\.userRole === 'student'\)[\s\S]*if \(!materialId \|\| !req\.rawToken\)[\s\S]*res\.status\(403\)/
  );
});

test('server endpoints enforce authentication and role separation', async () => {
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthBody = (await healthRes.json()) as { ok: boolean; school: string };
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.school, 'KB VIJAIN ACADEMY');

  // Unauthenticated access to protected auth/role, upload, and admin inquiries endpoints must fail with 401
  const unauthRole = await fetch(`${BASE_URL}/api/auth/role`);
  assert.equal(unauthRole.status, 401);

  const unauthUpload = await fetch(`${BASE_URL}/api/materials/upload`, {
    method: 'POST',
    body: new FormData(),
  });
  assert.equal(unauthUpload.status, 401);

  const unauthContacts = await fetch(`${BASE_URL}/api/contact`);
  assert.equal(unauthContacts.status, 401);

  const unauthPdf = await fetch(`${BASE_URL}/api/materials/file/sample-notes-123456.pdf`);
  assert.equal(unauthPdf.status, 401);

  const traversalPdf = await fetch(`${BASE_URL}/api/materials/file/..%2F..%2Fpackage.json`);
  assert.ok([400, 401, 403, 404].includes(traversalPdf.status));

  // Forged Bearer tokens must be rejected with 401
  const forgedHeaders = { Authorization: 'Bearer forged.invalid.jwt' };
  const forgedRole = await fetch(`${BASE_URL}/api/auth/role`, { headers: forgedHeaders });
  assert.equal(forgedRole.status, 401);

  const forgedUpload = await fetch(`${BASE_URL}/api/materials/upload`, {
    method: 'POST',
    headers: forgedHeaders,
    body: new FormData(),
  });
  assert.equal(forgedUpload.status, 401);

  const forgedContacts = await fetch(`${BASE_URL}/api/contact`, { headers: forgedHeaders });
  assert.equal(forgedContacts.status, 401);

  const forgedPdf = await fetch(`${BASE_URL}/api/materials/file/sample-notes-123456.pdf?download=1`, {
    headers: forgedHeaders,
  });
  assert.equal(forgedPdf.status, 401);

  // Public contact endpoint still validates malformed input with 400
  const badContactEmail = await fetch(`${BASE_URL}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Student Tester',
      email: 'not-an-email',
      subject: 'Admission question',
      message: 'Please share admission schedule details.',
    }),
  });
  assert.equal(badContactEmail.status, 400);

  const shortContactMessage = await fetch(`${BASE_URL}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Student Tester',
      email: 'student@example.com',
      subject: 'Hi',
      message: 'Too short',
    }),
  });
  assert.equal(shortContactMessage.status, 400);

  // SPA entry serves cleanly
  const spaRes = await fetch(`${BASE_URL}/`);
  assert.equal(spaRes.status, 200);
});
