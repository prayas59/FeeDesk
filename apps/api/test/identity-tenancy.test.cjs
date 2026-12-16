const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const { Buffer } = require('node:buffer');
const { randomUUID, createHmac } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||=
  'mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true';
process.env.MONGODB_DB_NAME = `feedesk_test_${randomUUID().replaceAll('-', '')}`;
process.env.JWT_SECRET ||=
  'feedesk-local-development-only-test-secret-0123456789abcdef';
process.env.WEB_ORIGIN = 'http://localhost:3000';
process.env.SWAGGER_ENABLED = 'true';
process.env.WEBHOOK_SECRET ||=
  'feedesk-local-development-only-webhook-test-secret-0123456789';

require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { getConnectionToken } = require('@nestjs/mongoose');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/app.setup');
const { PasswordService } = require('../dist/auth/services/password.service');
const {
  IdentityRepository,
} = require('../dist/users/repositories/identity.repository');
const {
  TenantUserRepository,
} = require('../dist/users/repositories/tenant-user.repository');
const { UserRole } = require('../dist/common/security/role.enum');

const password = 'Initial-password-123!';
const newPassword = 'Changed-password-456!';
let app,
  connection,
  baseUrl,
  platform,
  schoolA,
  schoolB,
  adminA,
  adminB,
  parentToken;
let adminALogin;

async function request(
  path,
  { method = 'GET', token, school, body, headers = {} } = {},
) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(school ? { 'x-school-id': school } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    headers: response.headers,
  };
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  baseUrl = await app.getUrl();
  connection = app.get(getConnectionToken());
  const hash = await app.get(PasswordService).hash(password);
  await app.get(IdentityRepository).create({
    name: 'Platform Admin',
    normalizedEmail: 'platform@example.com',
    passwordHash: hash,
    role: UserRole.PlatformAdmin,
    mustChangePassword: false,
  });
  const login = await request('/auth/login', {
    method: 'POST',
    body: { email: 'PLATFORM@example.com', password },
  });
  assert.equal(login.status, 200);
  platform = login.body.token;
  async function createSchool(name, email) {
    const result = await request('/schools', {
      method: 'POST',
      token: platform,
      body: { name, timezone: 'Asia/Kolkata', admin: { email, password } },
    });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    return result.body;
  }
  schoolA = await createSchool('School A', 'admin-a@example.com');
  schoolB = await createSchool('School B', 'admin-b@example.com');
  adminALogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'admin-a@example.com', password },
  });
  const loginB = await request('/auth/login', {
    method: 'POST',
    body: { email: 'admin-b@example.com', password },
  });
  assert.equal(adminALogin.status, 200);
  assert.equal(loginB.status, 200);
  const changedB = await request('/auth/change-password', {
    method: 'POST',
    token: loginB.body.token,
    body: { currentPassword: password, newPassword },
  });
  assert.equal(changedB.status, 200);
  adminB = changedB.body.token;
  await app.get(IdentityRepository).create({
    name: 'Parent A',
    normalizedEmail: 'parent-a@example.com',
    passwordHash: hash,
    role: UserRole.Parent,
    schoolId: schoolA.id,
    mustChangePassword: false,
  });
  const parent = await request('/auth/login', {
    method: 'POST',
    body: { email: 'parent-a@example.com', password },
  });
  assert.equal(parent.status, 200);
  parentToken = parent.body.token;
});

after(async () => {
  if (connection && process.env.MONGODB_DB_NAME.startsWith('feedesk_test_'))
    await connection.dropDatabase();
  if (app) await app.close();
});

test('temporary credentials cannot access school data; cookie password changes require CSRF', async () => {
  const blocked = await request('/school', {
    token: adminALogin.body.token,
    school: schoolA.id,
  });
  assert.equal(blocked.status, 403);
  const cookies = adminALogin.headers
    .getSetCookie()
    .map((value) => value.split(';')[0]);
  const csrf = cookies
    .find((value) => value.startsWith('feedesk_csrf='))
    .split('=')[1];
  const cookie = cookies.join('; ');
  const payload = { currentPassword: password, newPassword };
  const denied = await request('/auth/change-password', {
    method: 'POST',
    body: payload,
    headers: { cookie },
  });
  assert.equal(denied.status, 403);
  const changed = await request('/auth/change-password', {
    method: 'POST',
    body: payload,
    headers: { cookie, origin: 'http://localhost:3000', 'x-csrf-token': csrf },
  });
  assert.equal(changed.status, 200);
  adminA = changed.body.token;
  const old = await request('/auth/me', { token: adminALogin.body.token });
  assert.equal(old.status, 401);
});

test('roles and tenant headers restrict own-school reads', async () => {
  for (const [token, id] of [
    [adminA, schoolA.id],
    [adminB, schoolB.id],
    [parentToken, schoolA.id],
  ]) {
    const own = await request('/school', { token, school: id });
    assert.equal(own.status, 200);
    assert.equal(own.body.id, id);
    const missing = await request('/school', { token });
    assert.equal(missing.status, 404);
  }
  const foreign = await request('/school', {
    token: adminA,
    school: schoolB.id,
  });
  assert.equal(foreign.status, 404);
  assert.equal(foreign.body.error.code, 'NOT_FOUND');
  const forbidden = await request('/schools', {
    token: adminA,
    school: schoolA.id,
  });
  assert.equal(forbidden.status, 403);
  const parentCreate = await request('/schools', {
    method: 'POST',
    token: parentToken,
    school: schoolA.id,
    body: {},
  });
  assert.equal(parentCreate.status, 403);
  assert.equal((await request('/school', { token: platform })).status, 403);
});

test('central repository scopes reads and writes even when a foreign school is supplied', async () => {
  const repository = app.get(TenantUserRepository);
  const tenant = {
    schoolId: schoolA.id,
    actorId: schoolA.adminId,
    role: UserRole.SchoolAdmin,
  };
  const own = await repository.findById(tenant, schoolA.adminId);
  assert.ok(own);
  const created = await repository.create(tenant, {
    name: 'Scoped Parent',
    normalizedEmail: 'scoped-parent@example.com',
    passwordHash: 'test-only-placeholder',
    role: UserRole.Parent,
    schoolId: schoolB.id,
  });
  assert.equal(String(created.schoolId), schoolA.id);
  assert.equal(await repository.findById(tenant, schoolB.adminId), null);
  assert.equal(
    await repository.updateById(tenant, schoolB.adminId, { name: 'Changed' }),
    null,
  );
  const rows = await repository.find(tenant, { schoolId: schoolB.id });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => String(row.schoolId) === schoolA.id));
  assert.throws(() =>
    repository.updateById(tenant, schoolA.adminId, { schoolId: schoolB.id }),
  );
});

test('school creation validates nested DTOs and rolls back duplicate identities', async () => {
  const invalid = await request('/schools', {
    method: 'POST',
    token: platform,
    body: { name: 'Invalid' },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  const beforeCount = await connection.collection('schools').countDocuments();
  const duplicate = await request('/schools', {
    method: 'POST',
    token: platform,
    body: {
      name: 'Duplicate',
      admin: { email: 'ADMIN-A@example.com', password },
    },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(
    await connection.collection('schools').countDocuments(),
    beforeCount,
  );
  assert.equal(
    await connection
      .collection('audit')
      .countDocuments({ action: 'school.created' }),
    beforeCount,
  );
});

test('parallel school provisioning creates one identity and no orphan school', async () => {
  const beforeCount = await connection.collection('schools').countDocuments();
  const payload = {
    name: 'Concurrent School',
    admin: { email: 'race@example.com', password },
  };
  const results = await Promise.all(
    [1, 2].map(() =>
      request('/schools', { method: 'POST', token: platform, body: payload }),
    ),
  );
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(
    await connection.collection('schools').countDocuments(),
    beforeCount + 1,
  );
  assert.equal(
    await connection
      .collection('users')
      .countDocuments({ normalizedEmail: 'race@example.com' }),
    1,
  );
});

test('platform directory uses validated cursor pagination', async () => {
  const first = await request('/schools?limit=1', { token: platform });
  assert.equal(first.status, 200);
  assert.equal(first.body.items.length, 1);
  assert.ok(first.body.nextCursor);
  const second = await request(
    `/schools?limit=1&cursor=${first.body.nextCursor}`,
    { token: platform },
  );
  assert.equal(second.status, 200);
  assert.notEqual(first.body.items[0].id, second.body.items[0].id);
  assert.equal(
    (await request('/schools?cursor=invalid', { token: platform })).status,
    400,
  );
  assert.equal(
    (await request('/schools?limit=101', { token: platform })).status,
    400,
  );
});

test('invalid, tampered and role-forged tokens are rejected', async () => {
  assert.equal((await request('/auth/me')).status, 401);
  assert.equal(
    (await request('/auth/me', { token: `${adminA}x` })).status,
    401,
  );
  const badLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'missing@example.com', password },
  });
  assert.equal(badLogin.status, 401);
  assert.equal(badLogin.body.error.message, 'Invalid email or password');
  const claims = JSON.parse(
    Buffer.from(adminA.split('.')[1], 'base64url').toString(),
  );
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ ...claims, role: UserRole.PlatformAdmin }),
  ).toString('base64url');
  const signature = createHmac('sha256', process.env.JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  assert.equal(
    (await request('/auth/me', { token: `${header}.${payload}.${signature}` }))
      .status,
    401,
  );
});

test('development platform bootstrap is idempotent and preserves credentials', async () => {
  const run = promisify(execFile);
  const options = {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      SEED_PLATFORM_EMAIL: 'bootstrap@example.com',
      SEED_PLATFORM_PASSWORD: password,
    },
  };
  const first = await run(
    process.execPath,
    ['dist/scripts/seed-platform.js'],
    options,
  );
  assert.match(first.stdout, /Platform admin created/);
  const original = await app
    .get(IdentityRepository)
    .findByEmail('bootstrap@example.com');
  const second = await run(
    process.execPath,
    ['dist/scripts/seed-platform.js'],
    {
      ...options,
      env: { ...options.env, SEED_PLATFORM_PASSWORD: newPassword },
    },
  );
  assert.match(second.stdout, /already exists/);
  const existing = await app
    .get(IdentityRepository)
    .findByEmail('bootstrap@example.com');
  assert.equal(existing.passwordHash, original.passwordHash);
  assert.equal(existing.mustChangePassword, true);
});

test('logout invalidates previously issued sessions', async () => {
  assert.equal(
    (await request('/auth/logout', { method: 'POST', token: adminA })).status,
    204,
  );
  assert.equal((await request('/auth/me', { token: adminA })).status, 401);
});

test('platform can inspect schools and reset only the matching school admin', async () => {
  const detail = await request('/schools/' + schoolA.id, { token: platform });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.admins[0].email, 'admin-a@example.com');
  assert.equal(detail.body.admins[0].passwordHash, undefined);
  assert.equal(
    (
      await request('/schools/' + schoolA.id, {
        token: parentToken,
        school: schoolA.id,
      })
    ).status,
    403,
  );
  const route =
    '/schools/' + schoolA.id + '/admins/' + schoolA.adminId + '/reset-password';
  const body = {
    currentPassword: password,
    temporaryPassword: 'Temporary-reset-789!',
  };
  assert.equal(
    (
      await request(route, {
        method: 'POST',
        token: platform,
        body: { ...body, currentPassword: 'wrong' },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(route, {
        method: 'POST',
        token: parentToken,
        school: schoolA.id,
        body,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        '/schools/' +
          schoolA.id +
          '/admins/' +
          schoolB.adminId +
          '/reset-password',
        { method: 'POST', token: platform, body },
      )
    ).status,
    404,
  );
  const login = await request('/auth/login', {
    method: 'POST',
    body: { email: 'admin-a@example.com', password: newPassword },
  });
  assert.equal(login.status, 200);
  assert.equal(
    (await request(route, { method: 'POST', token: platform, body })).status,
    200,
  );
  assert.equal(
    (await request('/auth/me', { token: login.body.token })).status,
    401,
  );
  const resetLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'admin-a@example.com', password: body.temporaryPassword },
  });
  assert.equal(resetLogin.status, 200);
  const me = await request('/auth/me', { token: resetLogin.body.token });
  assert.equal(me.body.email, 'admin-a@example.com');
  assert.equal(me.body.mustChangePassword, true);
  assert.equal(
    (
      await request('/school', {
        token: resetLogin.body.token,
        school: schoolA.id,
      })
    ).status,
    403,
  );
});

test('offline platform recovery requires opt-in and invalidates sessions', async () => {
  const run = promisify(execFile);
  const options = {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      ALLOW_PLATFORM_PASSWORD_RECOVERY: 'false',
      RECOVERY_PLATFORM_EMAIL: 'bootstrap@example.com',
      RECOVERY_PLATFORM_PASSWORD: newPassword,
    },
  };
  await assert.rejects(
    run(process.execPath, ['dist/scripts/recover-platform.js'], options),
  );
  const before = await app
    .get(IdentityRepository)
    .findByEmail('bootstrap@example.com');
  await run(process.execPath, ['dist/scripts/recover-platform.js'], {
    ...options,
    env: { ...options.env, ALLOW_PLATFORM_PASSWORD_RECOVERY: 'true' },
  });
  const after = await app
    .get(IdentityRepository)
    .findByEmail('bootstrap@example.com');
  assert.equal(after.sessionVersion, before.sessionVersion + 1);
  assert.equal(after.mustChangePassword, true);
  const { PasswordService } = require('../dist/auth/services/password.service');
  assert.equal(
    await app.get(PasswordService).verify(newPassword, after.passwordHash),
    true,
  );
});

test('login rate limit rejects repeated attempts', async () => {
  let limited = false;
  for (let i = 0; i < 11; i++) {
    const response = await request('/auth/login', { method: 'POST', body: {} });
    if (response.status === 429) {
      limited = true;
      assert.equal(response.body.error.code, 'TOO_MANY_REQUESTS');
      break;
    }
  }
  assert.ok(limited);
});
