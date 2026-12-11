import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  buildIdempotencyKey,
  idempotencyGuard,
} from '../src/middlewares/idempotency.middleware.js';
import { applyPreAgreedCleaningSplits } from '../src/controllers/refund.controller.js';
import { verifySignupOtpRecord } from '../src/controllers/auth.controller.js';
import { Building } from '../src/models/Building.model.js';

function createMockRedis() {
  const store = new Map();
  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async set(key, value, ...args) {
      if (args.includes('NX') && store.has(key)) {
        return null;
      }
      store.set(key, value);
      return 'OK';
    },
    async ttl() {
      return 600;
    },
    async del(key) {
      store.delete(key);
      return 1;
    },
  };
}

test('Idempotency middleware caches response and replays duplicate requests with same key', async () => {
  const mockRedis = createMockRedis();
  assert.equal(buildIdempotencyKey('u1', 'req-123'), 'idemp:u1:req-123');

  const middleware = idempotencyGuard(() => mockRedis);

  const req1 = {
    headers: { 'idempotency-key': 'abc-key-1' },
    user: { id: 'user-42' },
    ip: '127.0.0.1',
  };

  let firstStatus = 200;
  let firstBody = null;
  const res1 = {
    statusCode: 201,
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      firstStatus = code;
      return this;
    },
    json(payload) {
      firstBody = payload;
      return this;
    },
  };

  let nextCalled = 0;
  await middleware(req1, res1, () => {
    nextCalled += 1;
    res1.status(201).json({ success: true, otpSent: true });
  });

  assert.equal(nextCalled, 1);
  assert.equal(firstStatus, 201);
  assert.deepEqual(firstBody, { success: true, otpSent: true });

  
  let replayStatus = null;
  let replayBody = null;
  const res2 = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      replayStatus = code;
      return this;
    },
    json(payload) {
      replayBody = payload;
      return this;
    },
  };

  await middleware(req1, res2, () => {
    nextCalled += 1;
  });

  assert.equal(nextCalled, 1);
  assert.equal(replayStatus, 201);
  assert.equal(res2.headers['X-Idempotency-Replayed'], 'true');
  assert.deepEqual(replayBody, { success: true, otpSent: true });
});

test('Idempotency middleware returns 409 Conflict for concurrent in-flight duplicate requests', async () => {
  const mockRedis = createMockRedis();
  const middleware = idempotencyGuard(() => mockRedis);

  const req = {
    headers: { 'idempotency-key': 'concurrent-key-99' },
    user: { id: 'user-42' },
    ip: '127.0.0.1',
  };

  const res1 = {
    statusCode: 200,
    headers: {},
    setHeader() {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  };

  
  let nextCount = 0;
  await middleware(req, res1, () => {
    nextCount += 1;
  });
  assert.equal(nextCount, 1);

  
  let conflictStatus = null;
  let conflictBody = null;
  const res2 = {
    status(code) {
      conflictStatus = code;
      return this;
    },
    json(body) {
      conflictBody = body;
      return this;
    },
  };

  await middleware(req, res2, () => {
    nextCount += 1;
  });

  assert.equal(nextCount, 1);
  assert.equal(conflictStatus, 409);
  assert.equal(conflictBody.code, 'IDEMPOTENCY_IN_FLIGHT');
});

test('No-dispute refund calculation automatically deducts preAgreedCleaningCharge proportionally', () => {
  const tenancy = {
    tenants: [
      {
        userId: 't1',
        isPrimary: true,
        depositShareAmount: 20000,
        refundRecord: { refundableAmount: 0, status: 'NOT_INITIATED' },
      },
      {
        userId: 't2',
        isPrimary: false,
        depositShareAmount: 20000,
        refundRecord: { refundableAmount: 0, status: 'NOT_INITIATED' },
      },
    ],
  };

  const unit = {
    securityDepositAmount: 40000,
    preAgreedCleaningCharge: 500,
  };

  applyPreAgreedCleaningSplits(tenancy, unit);

  assert.equal(tenancy.tenants[0].refundRecord.refundableAmount, 19750);
  assert.equal(tenancy.tenants[1].refundRecord.refundableAmount, 19750);
});

test('Sign-up Email OTP verification validates hash, limits 5 wrong attempts, and clears on success', async () => {
  const mockRedis = createMockRedis();
  const email = 'new.tenant@saboot.app';
  const otp = '482910';
  const hash = crypto.createHash('sha256').update(otp).digest('hex');

  await mockRedis.set(`reg_otp:${email}`, JSON.stringify({ hash, attempts: 0 }));

  const bad1 = await verifySignupOtpRecord(mockRedis, email, '111111');
  assert.equal(bad1.valid, false);
  assert.equal(bad1.reason, 'INVALID_OTP');
  assert.equal(bad1.attemptsRemaining, 4);

  const ok = await verifySignupOtpRecord(mockRedis, email, otp);
  assert.equal(ok.valid, true);
  assert.equal(await mockRedis.get(`reg_otp:${email}`), null);

  
  await mockRedis.set(`reg_otp:${email}`, JSON.stringify({ hash, attempts: 4 }));
  const locked = await verifySignupOtpRecord(mockRedis, email, '000000');
  assert.equal(locked.valid, false);
  assert.equal(locked.reason, 'OTP_ATTEMPTS_EXCEEDED');
  assert.equal(await mockRedis.get(`reg_otp:${email}`), null);
});

test('Building model defines case-insensitive compound unique index to prevent duplicate buildings', () => {
  const indexes = Building.schema.indexes();
  const dupGuard = indexes.find(
    ([fields, opts]) =>
      fields.ownerId === 1 &&
      fields.buildingName === 1 &&
      fields['address.pincode'] === 1 &&
      fields['address.street'] === 1 &&
      opts?.unique === true
  );
  assert.ok(dupGuard, 'Case-insensitive compound unique index on Building must exist');
  assert.deepEqual(dupGuard[1].collation, { locale: 'en', strength: 2 });
});
