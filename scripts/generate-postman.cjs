'use strict';
const { writeFileSync } = require('node:fs');
const variable = (key, value = '') => ({ key, value });
const test = (lines) => [
  { listen: 'test', script: { type: 'text/javascript', exec: lines } },
];
const save = (field, name) =>
  test([
    'if (pm.response.code >= 200 && pm.response.code < 300) {',
    '  const body = pm.response.json();',
    '  if (body.' +
      field +
      ') pm.collectionVariables.set("' +
      name +
      '", body.' +
      field +
      ');',
    '}',
  ]);
const request = (name, method, path, body, extra = {}) => ({
  name,
  request: {
    method,
    header: [
      { key: 'Content-Type', value: 'application/json' },
      { key: 'X-School-Id', value: '{{schoolId}}' },
      ...(extra.headers || []),
    ],
    url: '{{baseUrl}}' + path,
    ...(extra.public ? { auth: { type: 'noauth' } } : {}),
    ...(body
      ? {
          body: {
            mode: 'raw',
            raw:
              typeof body === 'string' ? body : JSON.stringify(body, null, 2),
            options: { raw: { language: 'json' } },
          },
        }
      : {}),
  },
  ...(extra.events ? { event: extra.events } : {}),
});
const folder = (name, item) => ({ name, item });
const collection = {
  info: {
    name: 'FeeDesk API',
    schema:
      'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: {
    type: 'bearer',
    bearer: [{ key: 'token', value: '{{token}}', type: 'string' }],
  },
  variable: [
    'baseUrl',
    'token',
    'schoolId',
    'adminId',
    'studentId',
    'parentId',
    'invoiceId',
    'orderId',
    'paymentId',
    'refundKey',
    'webhookSecret',
    'email',
    'password',
    'newPassword',
  ].map((key) =>
    variable(
      key,
      key === 'baseUrl'
        ? 'http://localhost:3001/api'
        : key === 'refundKey'
          ? 'demo-refund-1'
          : '',
    ),
  ),
  item: [
    folder('Authentication', [
      request(
        'Login',
        'POST',
        '/auth/login',
        { email: '{{email}}', password: '{{password}}' },
        {
          public: true,
          events: test([
            'if (pm.response.code === 200) {',
            '  const token = pm.response.json().token;',
            '  pm.collectionVariables.set("token", token);',
            '  const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");',
            '  const claims = JSON.parse(require("crypto-js").enc.Utf8.stringify(require("crypto-js").enc.Base64.parse(base64)));',
            '  pm.collectionVariables.set("schoolId", claims.schoolId || "");',
            '}',
          ]),
        },
      ),
      request('Current user', 'GET', '/auth/me'),
      request(
        'Change temporary password',
        'POST',
        '/auth/change-password',
        { currentPassword: '{{password}}', newPassword: '{{newPassword}}' },
        { events: save('token', 'token') },
      ),
      request('Logout', 'POST', '/auth/logout'),
    ]),
    folder('Schools', [
      request(
        'Create school',
        'POST',
        '/schools',
        {
          name: 'Example School',
          timezone: 'Asia/Kolkata',
          admin: {
            name: 'School Admin',
            email: 'admin@example.test',
            password: '{{password}}',
          },
        },
        { events: save('id', 'schoolId') },
      ),
      request('List schools', 'GET', '/schools'),
      request('School details', 'GET', '/schools/{{schoolId}}'),
      request(
        'Reset school admin password',
        'POST',
        '/schools/{{schoolId}}/admins/{{adminId}}/reset-password',
        {
          currentPassword: '{{password}}',
          temporaryPassword: '{{newPassword}}',
        },
      ),
      request('Own school', 'GET', '/school'),
    ]),
    folder('People', [
      request(
        'Create parent',
        'POST',
        '/parents',
        {
          name: 'Parent Example',
          email: 'parent@example.test',
          password: '{{password}}',
        },
        { events: save('id', 'parentId') },
      ),
      request('List parents', 'GET', '/parents'),
      request('Parent detail', 'GET', '/parents/{{parentId}}'),
      request(
        'Create student',
        'POST',
        '/students',
        {
          name: 'Student Example',
          class: 'Grade 5',
          rollNumber: 'R-001',
          parentIds: ['{{parentId}}'],
        },
        { events: save('id', 'studentId') },
      ),
      request('Import students CSV', 'POST', '/students/import', {
        csv: 'name,class,rollNumber\nExample Student,Grade 5,CSV-01',
      }),
      request('List students', 'GET', '/students'),
      request('Student detail', 'GET', '/students/{{studentId}}'),
      request('Edit student', 'PATCH', '/students/{{studentId}}', {
        class: 'Grade 6',
      }),
      request('Link parents', 'PUT', '/students/{{studentId}}/parents', {
        parentIds: ['{{parentId}}'],
      }),
    ]),
    folder('Invoices', [
      request(
        'Create draft',
        'POST',
        '/invoices',
        {
          studentId: '{{studentId}}',
          lineItems: [{ description: 'Tuition', amountPaise: 125000 }],
          dueDate: '2027-01-31',
        },
        { events: save('id', 'invoiceId') },
      ),
      request('Edit draft', 'PATCH', '/invoices/{{invoiceId}}', {
        dueDate: '2027-02-28',
      }),
      request('Issue', 'POST', '/invoices/{{invoiceId}}/issue'),
      request('Cancel', 'POST', '/invoices/{{invoiceId}}/cancel'),
      request(
        'List with filters',
        'GET',
        '/invoices?status=issued&class=Grade%205&overdue=false&limit=20',
      ),
      request('Detail with ledger', 'GET', '/invoices/{{invoiceId}}'),
      request(
        'Start payment',
        'POST',
        '/invoices/{{invoiceId}}/payment-orders',
        { amount: 125000 },
        { events: save('orderId', 'orderId') },
      ),
    ]),
    folder('Gateway and payments', [
      request(
        'Order details',
        'GET',
        '/gateway/orders/{{orderId}}',
        undefined,
        { events: save('paymentId', 'paymentId') },
      ),
      ...['succeed', 'fail', 'duplicate', 'delay'].map((action) =>
        request(
          'Gateway ' + action,
          'POST',
          '/gateway/orders/{{orderId}}/actions',
          { action },
        ),
      ),
      request('Payment history', 'GET', '/payments'),
      request('Payment detail', 'GET', '/payments/{{paymentId}}'),
      request('Receipt', 'GET', '/payments/{{paymentId}}/receipt'),
      request(
        'Download receipt PDF',
        'GET',
        '/payments/{{paymentId}}/receipt-pdf',
      ),
      request(
        'Refund',
        'POST',
        '/payments/{{paymentId}}/refunds',
        { amount: 100, reason: 'Fee adjustment' },
        { headers: [{ key: 'Idempotency-Key', value: '{{refundKey}}' }] },
      ),
      request('Signed webhook replay', 'POST', '/webhooks/gateway', '{}', {
        public: true,
        events: [
          {
            listen: 'prerequest',
            script: {
              type: 'text/javascript',
              exec: [
                'const secret = pm.collectionVariables.get("webhookSecret");',
                'if (!secret) throw new Error("Set webhookSecret first");',
                'const body = JSON.stringify({eventId: "postman-capture-" + pm.collectionVariables.get("orderId"), type: "payment.captured", orderId: pm.collectionVariables.get("orderId"), paymentId: pm.collectionVariables.get("paymentId"), amount: 125000, currency: "INR", occurredAt: "2026-12-16T00:00:00.000Z"});',
                'pm.request.body.update(body);',
                'pm.request.headers.upsert({key: "X-Gateway-Signature", value: require("crypto-js").HmacSHA256(body, secret).toString()});',
              ],
            },
          },
        ],
      }),
    ]),
    folder('Reports', [
      request('Dashboard', 'GET', '/reports/dashboard'),
      request('Reconciliation', 'GET', '/reports/reconciliation'),
      request('Audit', 'GET', '/audit'),
      request('Readiness', 'GET', '/health/ready', undefined, { public: true }),
    ]),
  ],
};
writeFileSync(
  'postman/FeeDesk.postman_collection.json',
  JSON.stringify(collection, null, 2) + '\n',
);
