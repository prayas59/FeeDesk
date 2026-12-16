const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||=
  'mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true';
process.env.MONGODB_DB_NAME = `feedesk_test_${randomUUID().replaceAll('-', '')}`;
process.env.JWT_SECRET ||=
  'feedesk-local-development-only-test-secret-0123456789abcdef';
process.env.SWAGGER_ENABLED = 'true';
process.env.WEBHOOK_SECRET ||=
  'feedesk-local-development-only-webhook-test-secret-0123456789';

require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { JwtService } = require('@nestjs/jwt');
const { getConnectionToken } = require('@nestjs/mongoose');
const { Types } = require('mongoose');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/app.setup');
const {
  IdentityRepository,
} = require('../dist/users/repositories/identity.repository');
const { UserRole } = require('../dist/common/security/role.enum');

let app,
  connection,
  baseUrl,
  schoolA,
  schoolB,
  adminA,
  adminB,
  parentA,
  parentA2,
  parentOther,
  parentB;
let studentA, studentOther, studentB, draftA, draftB;

async function request(path, { token, school, method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(school ? { 'x-school-id': school } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

async function scoped(path, who, method = 'GET', body) {
  return request(path, { token: who.token, school: who.school, method, body });
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  baseUrl = await app.getUrl();
  connection = app.get(getConnectionToken());
  schoolA = new Types.ObjectId().toString();
  schoolB = new Types.ObjectId().toString();
  await connection.collection('schools').insertMany(
    [schoolA, schoolB].map((id, i) => ({
      _id: new Types.ObjectId(id),
      name: `School ${i}`,
      timezone: 'Asia/Kolkata',
      createdAt: new Date(),
    })),
  );
  async function identity(name, school, role) {
    const [user] = await app.get(IdentityRepository).create({
      name,
      normalizedEmail: `${name}@example.com`,
      passwordHash: 'fixture-only',
      role,
      schoolId: new Types.ObjectId(school),
      mustChangePassword: false,
    });
    const token = await app
      .get(JwtService)
      .signAsync({ sub: String(user._id), role, schoolId: school, ver: 0 });
    return { id: String(user._id), school, token };
  }
  adminA = await identity('admin-a', schoolA, UserRole.SchoolAdmin);
  adminB = await identity('admin-b', schoolB, UserRole.SchoolAdmin);
  parentA = await identity('parent-a', schoolA, UserRole.Parent);
  parentA2 = await identity('parent-a2', schoolA, UserRole.Parent);
  parentOther = await identity('parent-other', schoolA, UserRole.Parent);
  parentB = await identity('parent-b', schoolB, UserRole.Parent);
});

after(async () => {
  if (connection && process.env.MONGODB_DB_NAME.startsWith('feedesk_test_'))
    await connection.dropDatabase();
  if (app) await app.close();
});

test('students link two same-school parents and enforce normalized roll uniqueness', async () => {
  const result = await scoped('/students', adminA, 'POST', {
    name: 'Student A',
    class: 'Class 8 A',
    rollNumber: ' A-01 ',
    parentIds: [parentA.id, parentA2.id],
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  studentA = result.body;
  assert.equal(studentA.parentIds.length, 2);
  const duplicate = await scoped('/students', adminA, 'POST', {
    name: 'Duplicate',
    class: 'Class 8 A',
    rollNumber: 'a-01',
  });
  assert.equal(duplicate.status, 409);
  const other = await scoped('/students', adminA, 'POST', {
    name: 'Other Student',
    class: 'Class 9',
    rollNumber: 'A-02',
    parentIds: [parentOther.id],
  });
  assert.equal(other.status, 201);
  studentOther = other.body;
  const b = await scoped('/students', adminB, 'POST', {
    name: 'Student B',
    class: 'Class 8 A',
    rollNumber: 'a-01',
    parentIds: [parentB.id],
  });
  assert.equal(b.status, 201);
  studentB = b.body;
  const cross = await scoped(
    `/students/${studentA.id}/parents`,
    adminA,
    'PUT',
    { parentIds: [parentB.id] },
  );
  assert.equal(cross.status, 404);
  const duplicateIds = await scoped(
    `/students/${studentA.id}/parents`,
    adminA,
    'PUT',
    { parentIds: [parentA.id, parentA.id.toUpperCase()] },
  );
  assert.equal(duplicateIds.status, 400);
  const unchanged = await scoped(`/students/${studentA.id}`, adminA);
  assert.deepEqual(
    unchanged.body.parentIds.sort(),
    [parentA.id, parentA2.id].sort(),
  );
});

test('parent creation returns safe fields and validates temporary credentials', async () => {
  const created = await scoped('/parents', adminA, 'POST', {
    name: 'New Parent',
    email: 'NEW-PARENT@example.com',
    password: 'Temporary-password-123!',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.email, 'new-parent@example.com');
  assert.equal(created.body.passwordHash, undefined);
  const login = await request('/auth/login', {
    method: 'POST',
    body: {
      email: 'new-parent@example.com',
      password: 'Temporary-password-123!',
    },
  });
  assert.equal(login.status, 200);
  const me = await request('/auth/me', { token: login.body.token });
  assert.equal(me.body.mustChangePassword, true);
  const duplicate = await scoped('/parents', adminA, 'POST', {
    name: 'Duplicate Parent',
    email: 'new-parent@example.com',
    password: 'Temporary-password-123!',
  });
  assert.equal(duplicate.status, 409);
  const invalid = await scoped('/parents', adminA, 'POST', {
    name: 'Bad',
    email: 'bad',
    password: 'short',
  });
  assert.equal(invalid.status, 400);
});

test('student and parent lists and details remain tenant scoped', async () => {
  const students = await scoped('/students?limit=1', adminA);
  assert.equal(students.status, 200);
  assert.ok(students.body.nextCursor);
  const next = await scoped(
    `/students?limit=1&cursor=${students.body.nextCursor}`,
    adminA,
  );
  assert.equal(next.status, 200);
  assert.notEqual(students.body.items[0].id, next.body.items[0].id);
  assert.equal(
    (
      await scoped(
        `/students?limit=1&cursor=${students.body.nextCursor}`,
        adminB,
      )
    ).status,
    400,
  );
  assert.equal((await scoped(`/students/${studentB.id}`, adminA)).status, 404);
  assert.equal(
    (
      await scoped(`/students/${studentB.id}`, adminA, 'PATCH', {
        name: 'Changed',
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await scoped(`/students/${studentB.id}/parents`, adminA, 'PUT', {
        parentIds: [],
      })
    ).status,
    404,
  );
  assert.equal((await scoped(`/parents/${parentB.id}`, adminA)).status, 404);
  const parents = await scoped('/parents', adminA);
  assert.ok(
    parents.body.items.every(
      (item) => item.id !== parentB.id && !('passwordHash' in item),
    ),
  );
  assert.equal((await scoped('/students', parentA)).status, 403);
  assert.equal(
    (await request('/students', { token: adminA.token, school: schoolB }))
      .status,
    404,
  );
});

test('invoice drafts validate integer totals, dates and student ownership', async () => {
  const payload = {
    studentId: studentA.id,
    lineItems: [
      { description: 'Fee A', amountPaise: 10 },
      { description: 'Fee B', amountPaise: 20 },
    ],
    dueDate: '2000-01-01',
  };
  const result = await scoped('/invoices', adminA, 'POST', payload);
  assert.equal(result.status, 201, JSON.stringify(result.body));
  draftA = result.body;
  assert.equal(draftA.totalPaise, 30);
  assert.equal(draftA.status, 'draft');
  const b = await scoped('/invoices', adminB, 'POST', {
    ...payload,
    studentId: studentB.id,
  });
  assert.equal(b.status, 201);
  draftB = b.body;
  assert.equal(
    (
      await scoped('/invoices', adminA, 'POST', {
        ...payload,
        studentId: studentB.id,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await scoped('/invoices', adminA, 'POST', {
        ...payload,
        lineItems: [{ description: 'Bad', amountPaise: 0.1 }],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await scoped('/invoices', adminA, 'POST', {
        ...payload,
        dueDate: '2025-02-31',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await scoped('/invoices', adminA, 'POST', {
        ...payload,
        lineItems: [
          { description: 'A', amountPaise: 100_000_000 },
          { description: 'B', amountPaise: 1 },
        ],
      })
    ).status,
    400,
  );
  assert.equal((await scoped(`/invoices/${draftA.id}`, parentA)).status, 404);
});

test('issue is atomic, snapshots class and restricts parent visibility', async () => {
  assert.equal(
    (
      await scoped(`/students/${studentA.id}`, adminA, 'PATCH', {
        class: 'Class 8 B',
      })
    ).status,
    200,
  );
  const results = await Promise.all(
    [1, 2].map(() => scoped(`/invoices/${draftA.id}/issue`, adminA, 'POST')),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const issued = results.find((r) => r.status === 200).body;
  assert.equal(issued.class, 'Class 8 B');
  assert.equal((await scoped(`/invoices/${draftA.id}`, parentA)).status, 200);
  assert.equal((await scoped(`/invoices/${draftA.id}`, parentA2)).status, 200);
  assert.equal(
    (
      await scoped(`/students/${studentA.id}/parents`, adminA, 'PUT', {
        parentIds: [parentA.id],
      })
    ).status,
    200,
  );
  assert.equal((await scoped(`/invoices/${draftA.id}`, parentA2)).status, 404);
  assert.equal(
    (
      await scoped(`/students/${studentA.id}/parents`, adminA, 'PUT', {
        parentIds: [parentA.id, parentA2.id],
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await scoped(`/students/${studentA.id}`, adminA, 'PATCH', {
        class: 'Class 8 C',
      })
    ).status,
    200,
  );
  assert.equal(
    (await scoped(`/invoices/${draftA.id}`, adminA)).body.class,
    'Class 8 B',
  );
  assert.equal(
    (await scoped(`/invoices/${draftA.id}`, parentOther)).status,
    404,
  );
  assert.equal((await scoped(`/invoices/${draftA.id}`, parentB)).status, 404);
  assert.equal(
    (
      await scoped(`/invoices/${draftA.id}`, adminA, 'PATCH', {
        dueDate: '2028-01-01',
      })
    ).status,
    409,
  );
  const parentList = await scoped('/invoices', parentOther);
  assert.equal(parentList.body.items.length, 0);
});

test('invoice filters, cursors and cross-school mutations are scoped', async () => {
  const overdue = await scoped(
    '/invoices?status=issued&class=class%208%20b&overdue=true',
    adminA,
  );
  assert.equal(overdue.status, 200);
  assert.deepEqual(
    overdue.body.items.map((i) => i.id),
    [draftA.id],
  );
  const notOverdue = await scoped('/invoices?overdue=false', adminA);
  assert.equal(notOverdue.body.items.length, 0);
  assert.equal((await scoped('/invoices?overdue=maybe', adminA)).status, 400);
  assert.equal((await scoped('/invoices?limit=101', adminA)).status, 400);
  assert.equal((await scoped(`/invoices/${draftB.id}`, adminA)).status, 404);
  for (const action of ['issue', 'cancel']) {
    assert.equal(
      (await scoped(`/invoices/${draftB.id}/${action}`, adminA, 'POST')).status,
      404,
    );
  }
  assert.equal(
    (
      await scoped(`/invoices/${draftB.id}`, adminA, 'PATCH', {
        dueDate: '2028-01-01',
      })
    ).status,
    404,
  );
  assert.equal(
    (await scoped(`/invoices/${draftA.id}/cancel`, parentA, 'POST')).status,
    403,
  );
  const listB = await scoped('/invoices', adminB);
  assert.deepEqual(
    listB.body.items.map((i) => i.id),
    [draftB.id],
  );
  const otherDraft = await scoped('/invoices', adminA, 'POST', {
    studentId: studentOther.id,
    lineItems: [{ description: 'Other', amountPaise: 100 }],
    dueDate: '2099-01-01',
  });
  assert.equal(otherDraft.status, 201);
  const page = await scoped('/invoices?limit=1', adminA);
  assert.ok(page.body.nextCursor);
  assert.equal(
    (
      await scoped(
        `/invoices?limit=1&status=issued&cursor=${page.body.nextCursor}`,
        adminA,
      )
    ).status,
    400,
  );
  const edited = await scoped(
    `/invoices/${otherDraft.body.id}`,
    adminA,
    'PATCH',
    { lineItems: [{ description: 'Updated', amountPaise: 200 }] },
  );
  assert.equal(edited.body.totalPaise, 200);
});

test('cancellation is state guarded and audit is atomic and tenant scoped', async () => {
  assert.equal(
    (await scoped(`/invoices/${draftB.id}/cancel`, adminB, 'POST')).status,
    409,
  );
  const cancelled = await scoped(
    `/invoices/${draftA.id}/cancel`,
    adminA,
    'POST',
  );
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, 'cancelled');
  assert.equal(
    (await scoped(`/invoices/${draftA.id}/cancel`, adminA, 'POST')).status,
    409,
  );
  const auditA = await scoped('/audit', adminA);
  assert.deepEqual(auditA.body.items.map((e) => e.action).sort(), [
    'invoice.cancelled',
    'invoice.issued',
  ]);
  assert.ok(
    auditA.body.items.every(
      (e) => e.actorId === adminA.id && e.entityId === draftA.id,
    ),
  );
  assert.equal((await scoped('/audit', adminB)).body.items.length, 0);
  assert.equal((await scoped('/audit', parentA)).status, 403);
});

test('captured invoices cannot be cancelled even after a full refund', async () => {
  await connection.collection('invoices').updateOne(
    { _id: new Types.ObjectId(draftB.id) },
    {
      $set: { status: 'issued', paidPaise: 0, capturedEver: true },
    },
  );
  assert.equal(
    (await scoped(`/invoices/${draftB.id}/cancel`, adminB, 'POST')).status,
    409,
  );
});

test('CSV import validates each row and enforces school-scoped uniqueness', async () => {
  const imported = await scoped('/students/import', adminA, 'POST', {
    csv: 'name,class,rollNumber\r\n"Student, CSV",Grade 4,CSV-1\r\nDuplicate,Grade 4,csv-1\r\nX,,CSV-2\r\nValid Name,Grade 5,CSV-3',
  });
  assert.equal(imported.status, 201, JSON.stringify(imported.body));
  assert.equal(imported.body.created, 2);
  assert.equal(imported.body.results.filter((row) => row.error).length, 2);
  assert.equal(
    (
      await scoped('/students/import', adminB, 'POST', {
        csv: 'name,class,rollNumber\nOther Student,Grade 4,CSV-1',
      })
    ).body.created,
    1,
  );
  assert.equal(
    (
      await scoped('/students/import', parentA, 'POST', {
        csv: 'name,class,rollNumber',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await scoped('/students/import', adminA, 'POST', {
        csv: 'name,class,rollNumber\n"unterminated',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await scoped('/students/import', adminA, 'POST', {
        csv: 'name,class,rollNumber\n' + 'Student,Grade 4,X\n'.repeat(1001),
      })
    ).status,
    400,
  );
});
