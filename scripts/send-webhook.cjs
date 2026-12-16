#!/usr/bin/env node
'use strict';
const { Buffer } = require('node:buffer');
const { createHmac, randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { parseArgs } = require('node:util');

async function main() {
  const { values } = parseArgs({
    options: {
      body: { type: 'string' },
      url: {
        type: 'string',
        default: 'http://localhost:3001/api/webhooks/gateway',
      },
      type: { type: 'string', default: 'payment.captured' },
      'order-id': { type: 'string' },
      'payment-id': { type: 'string' },
      amount: { type: 'string' },
      'event-id': { type: 'string' },
      repeat: { type: 'string', default: '1' },
      parallel: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) {
    console.log(
      'Usage: node --env-file-if-exists=.env scripts/send-webhook.cjs --body event.json [--repeat 10 --parallel]\nOr supply --order-id ID --payment-id ID --amount PAISE [--type payment.captured] [--event-id ID]. Set WEBHOOK_SECRET.',
    );
    return;
  }
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret || secret.length < 32)
    throw new Error(
      'Set WEBHOOK_SECRET to the API webhook secret (at least 32 characters)',
    );
  const repeat = Number(values.repeat);
  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 100)
    throw new Error('--repeat must be between 1 and 100');
  let raw;
  if (values.body) raw = await readFile(values.body);
  else {
    if (
      !/^[a-f0-9]{24}$/i.test(values['order-id'] || '') ||
      !/^[a-f0-9]{24}$/i.test(values['payment-id'] || '')
    ) {
      throw new Error('Provide valid --order-id and --payment-id, or --body');
    }
    const amount = Number(values.amount);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000)
      throw new Error('Invalid amount in paise');
    if (
      !['payment.captured', 'payment.failed', 'refund.processed'].includes(
        values.type,
      )
    )
      throw new Error('Invalid event type');
    raw = Buffer.from(
      JSON.stringify({
        eventId: values['event-id'] || randomUUID(),
        type: values.type,
        orderId: values['order-id'],
        paymentId: values['payment-id'],
        amount,
        currency: 'INR',
        occurredAt: new Date().toISOString(),
      }),
    );
  }
  if (raw.length > 65536) throw new Error('Webhook body exceeds 64 KiB');
  const signature = createHmac('sha256', secret).update(raw).digest('hex');
  const send = async () => {
    const start = Date.now();
    const response = await fetch(values.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-gateway-signature': signature,
      },
      body: raw,
      signal: globalThis.AbortSignal.timeout(10000),
    });
    await response.arrayBuffer();
    return { status: response.status, ms: Date.now() - start };
  };
  const results = [];
  if (values.parallel)
    results.push(...(await Promise.all(Array.from({ length: repeat }, send))));
  else for (let i = 0; i < repeat; i++) results.push(await send());
  console.log(JSON.stringify({ deliveries: results.length, results }, null, 2));
  if (results.some((result) => result.status !== 200)) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
