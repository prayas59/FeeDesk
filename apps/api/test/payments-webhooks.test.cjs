const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHmac } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||=
  'mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true';
process.env.MONGODB_DB_NAME = `feedesk_test_${randomUUID().replaceAll('-', '')}`;
process.env.JWT_SECRET ||=
  'feedesk-local-development-only-test-secret-0123456789abcdef';
process.env.WEBHOOK_SECRET ||=
  'feedesk-local-development-only-webhook-test-secret-0123456789';
process.env.SWAGGER_ENABLED = 'true';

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
const {
  GatewayWorker,
} = require('../dist/payments/services/gateway-worker.service');

let app,
  db,
  worker,
  base,
  schoolA,
  schoolB,
  admin,
  parent1,
  parent2,
  other,
  adminB,
  student;

async function api(path, { who, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(who
        ? { authorization: `Bearer ${who.token}`, 'x-school-id': who.school }
        : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

function signature(raw) {
  return createHmac('sha256', process.env.WEBHOOK_SECRET)
    .update(raw)
    .digest('hex');
}
function event(order, type, amount = order.amount, eventId = randomUUID()) {
  return {
    eventId,
    type,
    orderId: order.orderId,
    paymentId: order.paymentId,
    amount,
    currency: 'INR',
    occurredAt: new Date().toISOString(),
  };
}
async function webhook(payload, sig) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const response = await fetch(`${base}/api/webhooks/gateway`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-gateway-signature': sig ?? signature(raw),
    },
    body: raw,
  });
  return { status: response.status, body: await response.json() };
}
async function invoice(amount = 100, who = admin, studentId = student.id) {
  const draft = await api('/invoices', {
    who,
    method: 'POST',
    body: {
      studentId,
      lineItems: [{ description: 'Fee', amountPaise: amount }],
      dueDate: '2099-01-01',
    },
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  const issued = await api(`/invoices/${draft.body.id}/issue`, {
    who,
    method: 'POST',
  });
  assert.equal(issued.status, 200);
  return issued.body.id;
}
async function order(invoiceId, amount, who = parent1) {
  const result = await api(`/invoices/${invoiceId}/payment-orders`, {
    who,
    method: 'POST',
    body: { amount },
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  const detail = await api(`/gateway/orders/${result.body.orderId}`, { who });
  assert.equal(detail.status, 200);
  return detail.body;
}
async function capture(o) {
  assert.equal((await webhook(event(o, 'payment.captured'))).status, 200);
  await worker.runOnce();
}
async function balance(id) {
  const response = await api(`/invoices/${id}`, { who: admin });
  assert.equal(response.status, 200);
  const sum = response.body.ledgerEntries.reduce(
    (total, entry) => total + entry.signedPaise,
    0,
  );
  assert.equal(sum, response.body.paidPaise);
  assert.ok(sum >= 0 && sum <= response.body.totalPaise);
  return response.body;
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(getConnectionToken()).db;
  worker = app.get(GatewayWorker);
  schoolA = String(new Types.ObjectId());
  schoolB = String(new Types.ObjectId());
  await db.collection('schools').insertMany(
    [schoolA, schoolB].map((id) => ({
      _id: new Types.ObjectId(id),
      name: id,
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
    return { id: String(user._id), token, school };
  }
  admin = await identity('admin', schoolA, UserRole.SchoolAdmin);
  adminB = await identity('admin-b', schoolB, UserRole.SchoolAdmin);
  parent1 = await identity('parent-1', schoolA, UserRole.Parent);
  parent2 = await identity('parent-2', schoolA, UserRole.Parent);
  other = await identity('other', schoolB, UserRole.Parent);
  const a = await api('/students', {
    who: admin,
    method: 'POST',
    body: {
      name: 'Student A',
      class: 'Class 1',
      rollNumber: '1',
      parentIds: [parent1.id, parent2.id],
    },
  });
  const b = await api('/students', {
    who: adminB,
    method: 'POST',
    body: {
      name: 'Student B',
      class: 'Class 1',
      rollNumber: '1',
      parentIds: [other.id],
    },
  });
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  student = a.body;
});

after(async () => {
  if (app) {
    const connection = app.get(getConnectionToken());
    if (connection && process.env.MONGODB_DB_NAME.startsWith('feedesk_test_'))
      await connection.dropDatabase();
    await app.close();
  }
});

test('two parents racing for a full invoice create one order', async () => {
  const id = await invoice();
  const results = await Promise.all(
    [parent1, parent2].map((who) =>
      api(`/invoices/${id}/payment-orders`, {
        who,
        method: 'POST',
        body: { amount: 100 },
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(
    await db
      .collection('payment_orders')
      .countDocuments({ invoiceId: new Types.ObjectId(id) }),
    1,
  );
  assert.equal(
    (
      await api(`/invoices/${id}/payment-orders`, {
        who: other,
        method: 'POST',
        body: { amount: 1 },
      })
    ).status,
    404,
  );
});

test('raw signature, parallel duplicate delivery and out-of-order failure apply once', async () => {
  const id = await invoice(30);
  const o = await order(id, 10);
  const payload = event(o, 'payment.captured');
  const raw = JSON.stringify(payload, null, 2);
  const bad = await webhook(raw, '0'.repeat(64));
  assert.equal(bad.status, 401);
  assert.equal(
    await db
      .collection('gateway_inbox')
      .countDocuments({ eventId: payload.eventId }),
    0,
  );
  const responses = await Promise.all(
    Array.from({ length: 10 }, () => webhook(raw)),
  );
  assert.ok(responses.every((r) => r.status === 200));
  await worker.runOnce();
  let result = await balance(id);
  assert.equal(result.paidPaise, 10);
  assert.equal(result.status, 'partially_paid');
  assert.equal(result.ledgerEntries.length, 1);
  assert.equal((await webhook(event(o, 'payment.failed'))).status, 200);
  assert.equal((await webhook(event(o, 'payment.captured'))).status, 200);
  await worker.runOnce();
  result = await balance(id);
  assert.equal(result.paidPaise, 10);
  assert.equal(result.ledgerEntries.length, 1);
  const second = await order(id, 20);
  await capture(second);
  result = await balance(id);
  assert.equal(result.paidPaise, 30);
  assert.equal(result.status, 'paid');
  assert.equal(result.ledgerEntries.length, 2);
  assert.equal(
    (await api(`/payments/${o.paymentId}/receipt`, { who: parent1 })).status,
    200,
  );
  assert.equal(
    (await api(`/payments/${o.paymentId}/receipt`, { who: other })).status,
    404,
  );
});

test('a capture supersedes an earlier failure within the order deadline', async () => {
  const id = await invoice();
  const o = await order(id, 100);
  assert.equal((await webhook(event(o, 'payment.failed'))).status, 200);
  await worker.runOnce();
  assert.equal(
    (await api(`/gateway/orders/${o.orderId}`, { who: parent1 })).body.state,
    'failed',
  );
  await capture(o);
  assert.equal((await balance(id)).paidPaise, 100);
});

test('signed malformed and conflicting event bodies do not change money', async () => {
  assert.equal((await webhook('{bad json')).status, 400);
  const id = await invoice();
  const o = await order(id, 100);
  const payload = event(o, 'payment.captured');
  assert.equal((await webhook(payload)).status, 200);
  assert.equal((await webhook({ ...payload, amount: 99 })).status, 409);
  await worker.runOnce();
  assert.equal((await balance(id)).paidPaise, 100);
  const invalid = event(o, 'payment.captured', 99);
  assert.equal((await webhook(invalid)).status, 200);
  await worker.runOnce();
  const quarantined = await db
    .collection('gateway_inbox')
    .findOne({ eventId: invalid.eventId });
  assert.equal(quarantined.state, 'quarantined');
});

test('refund reservations prevent parallel over-refunds and restore invoice status', async () => {
  const id = await invoice(100);
  const o = await order(id, 100);
  await capture(o);
  const results = await Promise.all(
    [1, 2].map(() =>
      api(`/payments/${o.paymentId}/refunds`, {
        who: admin,
        method: 'POST',
        body: { amount: 100, reason: 'Correction' },
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [202, 409]);
  await worker.runOnce();
  const result = await balance(id);
  assert.equal(result.paidPaise, 0);
  assert.equal(result.status, 'issued');
  assert.deepEqual(
    result.ledgerEntries.map((e) => e.signedPaise).sort((a, b) => a - b),
    [-100, 100],
  );
  assert.equal(
    (await api(`/invoices/${id}/cancel`, { who: admin, method: 'POST' }))
      .status,
    409,
  );
  assert.equal(
    (
      await api(`/payments/${o.paymentId}/refunds`, {
        who: adminB,
        method: 'POST',
        body: { amount: 1, reason: 'No' },
      })
    ).status,
    404,
  );
});

test('refund idempotency and partial refund preserve exact paise', async () => {
  const id = await invoice(30);
  const o = await order(id, 30);
  await capture(o);
  const options = {
    who: admin,
    method: 'POST',
    body: { amount: 10, reason: 'Partial' },
    headers: { 'idempotency-key': 'refund-intent-123' },
  };
  const results = await Promise.all([
    api(`/payments/${o.paymentId}/refunds`, options),
    api(`/payments/${o.paymentId}/refunds`, options),
  ]);
  assert.ok(
    results.every((r) => r.status === 202),
    JSON.stringify(results),
  );
  assert.equal(results[0].body.id, results[1].body.id);
  assert.equal(
    (
      await api(`/payments/${o.paymentId}/refunds`, {
        ...options,
        body: { amount: 20, reason: 'Partial' },
      })
    ).status,
    409,
  );
  await worker.runOnce();
  assert.equal((await balance(id)).paidPaise, 20);
});

test('expired and cancelled orders retain late captures in suspense and can be refunded', async () => {
  for (const mode of ['expired', 'cancelled']) {
    const id = await invoice();
    const o = await order(id, 100);
    if (mode === 'expired') {
      await db
        .collection('payment_orders')
        .updateOne(
          { _id: new Types.ObjectId(o.orderId) },
          { $set: { expiresAt: new Date(Date.now() - 1000) } },
        );
      await worker.runOnce();
      assert.equal(
        (await api(`/gateway/orders/${o.orderId}`, { who: parent1 })).body
          .state,
        'expired',
      );
    } else {
      assert.equal(
        (await api(`/invoices/${id}/cancel`, { who: admin, method: 'POST' }))
          .status,
        200,
      );
    }
    await capture(o);
    assert.equal((await balance(id)).paidPaise, 0);
    if (mode === 'expired') {
      assert.equal(
        (await api(`/invoices/${id}/cancel`, { who: admin, method: 'POST' }))
          .status,
        409,
      );
    }
    const payment = await db
      .collection('payments')
      .findOne({ _id: new Types.ObjectId(o.paymentId) });
    assert.equal(payment.disposition, 'needs_refund');
    const suspense = await db
      .collection('ledger')
      .find({ paymentId: new Types.ObjectId(o.paymentId), invoiceId: null })
      .toArray();
    assert.equal(suspense[0].signedPaise, 100);
    const refund = await api(`/payments/${o.paymentId}/refunds`, {
      who: admin,
      method: 'POST',
      body: { amount: 100, reason: 'Late capture' },
    });
    assert.equal(refund.status, 202);
    await worker.runOnce();
    const entries = await db
      .collection('ledger')
      .find({ paymentId: new Types.ObjectId(o.paymentId), invoiceId: null })
      .toArray();
    assert.equal(
      entries.reduce((sum, e) => sum + e.signedPaise, 0),
      0,
    );
  }
});

test('refund arriving before capture waits and later settles', async () => {
  const id = await invoice(100);
  const o = await order(id, 100);
  const early = event(o, 'refund.processed', 25);
  assert.equal((await webhook(early)).status, 200);
  await worker.runOnce();
  assert.equal(
    (await db.collection('gateway_inbox').findOne({ eventId: early.eventId }))
      .state,
    'waiting',
  );
  await capture(o);
  await db
    .collection('gateway_inbox')
    .updateOne(
      { eventId: early.eventId },
      { $set: { nextAttemptAt: new Date(0) } },
    );
  await worker.runOnce();
  assert.equal((await balance(id)).paidPaise, 75);
});

test('mock gateway duplicate delivery uses HTTP and rejects unlinked parents', async () => {
  const id = await invoice();
  const o = await order(id, 100);
  assert.equal(
    (
      await api(`/gateway/orders/${o.orderId}/actions`, {
        who: parent2,
        method: 'POST',
        body: { action: 'succeed' },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await api(`/gateway/orders/${o.orderId}/actions`, {
        who: parent1,
        method: 'POST',
        body: { action: 'duplicate' },
      })
    ).status,
    202,
  );
  await worker.runOnce();
  assert.equal((await balance(id)).paidPaise, 100);
  const list = await api('/payments', { who: parent1 });
  assert.ok(list.body.items.some((p) => p.id === o.paymentId));
  assert.ok(
    !(await api('/payments', { who: other })).body.items.some(
      (p) => p.id === o.paymentId,
    ),
  );
});

test('capture racing cancellation either allocates or records suspense without loss', async () => {
  const id = await invoice();
  const o = await order(id, 100);
  assert.equal((await webhook(event(o, 'payment.captured'))).status, 200);
  const [cancel] = await Promise.all([
    api(`/invoices/${id}/cancel`, { who: admin, method: 'POST' }),
    worker.runOnce(),
  ]);
  assert.ok([200, 409].includes(cancel.status));
  const result = await balance(id);
  const payment = await db
    .collection('payments')
    .findOne({ _id: new Types.ObjectId(o.paymentId) });
  assert.ok(payment);
  if (cancel.status === 200) {
    assert.equal(result.status, 'cancelled');
    assert.equal(payment.disposition, 'needs_refund');
  } else {
    assert.equal(result.paidPaise, 100);
    assert.equal(payment.disposition, 'invoice');
  }
});

test('dashboard aggregates net collections and reconciliation detects mismatches and suspense', async () => {
  const id = await invoice(100);
  const o = await order(id, 100);
  await capture(o);
  const refund = await api(`/payments/${o.paymentId}/refunds`, {
    who: admin,
    method: 'POST',
    body: { amount: 25, reason: 'Adjustment' },
  });
  assert.equal(refund.status, 202);
  await worker.runOnce();
  const entries = await db
    .collection('ledger')
    .find({
      schoolId: new Types.ObjectId(schoolA),
      kind: { $in: ['capture', 'refund'] },
    })
    .toArray();
  const dashboard = await api('/reports/dashboard', { who: admin });
  assert.equal(dashboard.status, 200, JSON.stringify(dashboard.body));
  assert.equal(
    dashboard.body.collectedPaise,
    entries.reduce((sum, e) => sum + e.signedPaise, 0),
  );
  assert.equal(
    dashboard.body.collectionByClass.reduce(
      (sum, e) => sum + e.collectedPaise,
      0,
    ),
    dashboard.body.collectedPaise,
  );
  assert.equal(
    (await api('/reports/dashboard', { who: adminB })).body.collectedPaise,
    0,
  );
  assert.equal((await api('/reports/dashboard', { who: parent1 })).status, 403);

  const badInvoice = await invoice(100);
  await db
    .collection('invoices')
    .updateOne(
      { _id: new Types.ObjectId(badInvoice) },
      { $set: { paidPaise: 1 } },
    );
  const lateInvoice = await invoice(100);
  const late = await order(lateInvoice, 100);
  await db
    .collection('payment_orders')
    .updateOne(
      { _id: new Types.ObjectId(late.orderId) },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
  await worker.runOnce();
  await capture(late);
  const report = await api('/reports/reconciliation', { who: admin });
  assert.equal(report.status, 200, JSON.stringify(report.body));
  assert.ok(
    report.body.invoiceMismatches.some(
      (m) => m.invoiceId === badInvoice && m.ledgerPaise === 0,
    ),
  );
  assert.ok(
    report.body.needsRefund.some(
      (p) => p.paymentId === late.paymentId && p.remainingPaise === 100,
    ),
  );
  assert.equal(
    (await api('/reports/reconciliation', { who: adminB })).body
      .invoiceMismatches.length,
    0,
  );
  assert.equal(
    (await api('/reports/reconciliation', { who: parent1 })).status,
    403,
  );
  const audit = await api('/audit?limit=100', { who: admin });
  assert.ok(
    audit.body.items.some(
      (e) => e.action === 'refund.processed' && e.metadata.amountPaise === 25,
    ),
  );
});

test('PDF receipts require the same ownership as receipt data', async () => {
  const id = await invoice(125);
  const o = await order(id, 125);
  await capture(o);
  const download = (who) =>
    fetch(`${base}/api/payments/${o.paymentId}/receipt-pdf`, {
      headers: {
        authorization: `Bearer ${who.token}`,
        'x-school-id': who.school,
      },
    });
  const response = await download(parent1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  const pdf = await response.text();
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('INR 1.25'));
  assert.equal((await download(other)).status, 404);
});
