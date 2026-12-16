const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||=
  'mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true';
process.env.MONGODB_DB_NAME = `feedesk_test_${randomUUID().replaceAll('-', '')}`;
process.env.SWAGGER_ENABLED = 'true';
process.env.WEBHOOK_SECRET ||=
  'feedesk-local-development-only-webhook-test-secret-0123456789';
process.env.JWT_SECRET ||=
  'feedesk-local-development-only-test-secret-0123456789abcdef';

require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { getConnectionToken } = require('@nestjs/mongoose');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/app.setup');
const { validateEnvironment } = require('../dist/config/environment');

let app;
let baseUrl;
let connection;

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  baseUrl = await app.getUrl();
  connection = app.get(getConnectionToken());
});

after(async () => {
  if (connection && process.env.MONGODB_DB_NAME.startsWith('feedesk_test_')) {
    await connection.dropDatabase();
  }
  if (app) await app.close();
});

test('liveness and readiness respond with request IDs', async () => {
  for (const path of ['/api/health/live', '/api/health/ready']) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('x-request-id'), /^[a-f0-9-]{36}$/);
    assert.deepEqual(await response.json(), { status: 'ok' });
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('unknown routes use the standard error envelope', async () => {
  const response = await fetch(`${baseUrl}/api/missing`);
  assert.equal(response.status, 404);
  const body = await response.json();
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.equal(typeof body.error.message, 'string');
});

test('Swagger publishes the health contract', async () => {
  const response = await fetch(`${baseUrl}/api/docs-json`);
  assert.equal(response.status, 200);
  const document = await response.json();
  assert.ok(document.paths['/api/health/ready']);
  assert.ok(document.components.schemas.HealthResponseDto);
});

test('MongoDB supports committed and aborted transactions', async () => {
  const collection = connection.db.collection('transaction_probe');
  await collection.insertOne({ _id: 'setup' });
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      await collection.insertOne({ _id: 'committed' }, { session });
    });
    session.startTransaction();
    await collection.insertOne({ _id: 'aborted' }, { session });
    await session.abortTransaction();
    assert.equal(await collection.countDocuments({ _id: 'committed' }), 1);
    assert.equal(await collection.countDocuments({ _id: 'aborted' }), 0);
  } finally {
    await session.endSession();
  }
});

test('invalid environment settings fail fast without exposing values', () => {
  assert.throws(
    () =>
      validateEnvironment({
        MONGODB_URI: 'invalid-secret',
        API_PORT: '0',
        JWT_SECRET:
          'feedesk-local-development-only-test-secret-0123456789abcdef',
      }),
    (error) =>
      !error.message.includes('invalid-secret') &&
      error.message.includes('MONGODB_URI'),
  );
});
