const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
require('reflect-metadata');
const mongoose = require('mongoose');
const {
  Invoice,
  InvoiceSchema,
} = require('../dist/invoices/schemas/invoice.schema');
const {
  InvoiceRepository,
} = require('../dist/invoices/repositories/invoice.repository');
const { UserRole } = require('../dist/common/security/role.enum');

test(
  'cursor pagination at 100,000 invoices uses bounded indexed scans',
  { timeout: 180000 },
  async () => {
    const dbName = `feedesk_load_${randomUUID().replaceAll('-', '')}`;
    const uri =
      process.env.MONGODB_URI ||
      'mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true';
    const connection = await mongoose
      .createConnection(uri, { dbName })
      .asPromise();
    try {
      const model = connection.model(Invoice.name, InvoiceSchema);
      await model.init();
      const schoolId = new mongoose.Types.ObjectId();
      const otherSchool = new mongoose.Types.ObjectId();
      const students = Array.from(
        { length: 200 },
        () => new mongoose.Types.ObjectId(),
      );
      const start = Date.UTC(2025, 0, 1);
      for (let offset = 0; offset < 100000; offset += 5000) {
        const batch = Array.from({ length: 5000 }, (_, index) => {
          const n = offset + index;
          return {
            schoolId: n % 20 === 0 ? otherSchool : schoolId,
            studentId: students[n % students.length],
            className: `Class ${n % 10}`,
            classKey: `class ${n % 10}`,
            lineItems: [{ description: 'Tuition', amountPaise: 10000 }],
            totalPaise: 10000,
            paidPaise: 0,
            capturedEver: false,
            status: n % 3 === 0 ? 'draft' : 'issued',
            dueDate: n % 100 === 1 ? '2020-01-01' : '2099-01-01',
            createdAt: new Date(start + n * 1000),
            updatedAt: new Date(start + n * 1000),
          };
        });
        await model.collection.insertMany(batch, { ordered: false });
      }
      const cases = [
        { name: 'all', filter: { schoolId } },
        { name: 'status', filter: { schoolId, status: 'issued' } },
        { name: 'class', filter: { schoolId, classKey: 'class 7' } },
        {
          name: 'status and class',
          filter: { schoolId, status: 'issued', classKey: 'class 7' },
        },
        {
          name: 'overdue',
          filter: {
            schoolId,
            status: { $in: ['issued', 'partially_paid'] },
            dueDate: { $lt: '2026-01-01' },
          },
        },
      ];
      for (const { name, filter } of cases) {
        const plan = await model
          .find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .limit(26)
          .explain('executionStats');
        const stats = plan.executionStats;
        assert.ok(
          stats.totalDocsExamined < 5000,
          `${name} examined ${stats.totalDocsExamined} documents`,
        );
        console.log(
          `${name}: ${stats.totalDocsExamined} documents, ${stats.totalKeysExamined} keys, ${stats.executionTimeMillis} ms`,
        );
      }
      const repository = new InvoiceRepository(model);
      const tenant = {
        schoolId: String(schoolId),
        actorId: String(new mongoose.Types.ObjectId()),
        role: UserRole.SchoolAdmin,
      };
      const first = await repository.page(tenant, {}, 25);
      const second = await repository.page(tenant, {}, 25, first.nextCursor);
      assert.equal(first.items.length, 25);
      assert.equal(second.items.length, 25);
      const ids = new Set(
        [...first.items, ...second.items].map((row) => String(row._id)),
      );
      assert.equal(ids.size, 50);
    } finally {
      if (dbName.startsWith('feedesk_load_')) await connection.dropDatabase();
      await connection.close();
    }
  },
);
