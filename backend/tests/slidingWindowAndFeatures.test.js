import http from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_OTP_EMAILS_PER_24_DAYS,
  OTP_VALIDITY_SECONDS,
  SLIDING_WINDOW_DAYS,
  SLIDING_WINDOW_MS,
  consumeEmailOtpSlidingWindow,
  evaluateSlidingWindowTimestamps,
} from '../src/services/otpSlidingWindow.service.js';
import { generateSettlementReceiptPdfBuffer } from '../src/services/pdfReceipt.service.js';
import { Notification } from '../src/models/Notification.model.js';
import { Tenancy } from '../src/models/Tenancy.model.js';
import { Inspection } from '../src/models/Inspection.model.js';
import { createApp } from '../src/app.js';
import { getRedisClient } from '../src/config/redis.js';
import mongoose from 'mongoose';
import { parseMailFrom, sendViaSendGridApi } from '../src/config/mailer.js';
import { checkFixedWindowRateLimit } from '../src/middlewares/rateLimit.middleware.js';
import { AuditHistory } from '../src/models/AuditHistory.model.js';
import { DisputeMediation } from '../src/models/DisputeMediation.model.js';

function createZSetMockRedis() {
  const zsets = new Map();
  return {
    async zremrangebyscore(key, min, max) {
      const entries = zsets.get(key) || [];
      zsets.set(
        key,
        entries.filter((e) => e.score < min || e.score > max)
      );
    },
    async zcard(key) {
      return (zsets.get(key) || []).length;
    },
    async zrange(key, start, stop, withScores) {
      const sorted = [...(zsets.get(key) || [])].sort((a, b) => a.score - b.score);
      const slice = sorted.slice(start, stop === -1 ? undefined : stop + 1);
      if (withScores === 'WITHSCORES') {
        return slice.flatMap((e) => [e.member, String(e.score)]);
      }
      return slice.map((e) => e.member);
    },
    async zadd(key, score, member) {
      const entries = zsets.get(key) || [];
      entries.push({ score, member });
      zsets.set(key, entries);
      return 1;
    },
    async zrem(key, member) {
      const entries = zsets.get(key) || [];
      zsets.set(
        key,
        entries.filter((e) => e.member !== member)
      );
      return 1;
    },
    async expire() {
      return 1;
    },
  };
}

test('OTP validity is 20 minutes and sliding window defaults to 4 sends per 24 days', () => {
  assert.equal(OTP_VALIDITY_SECONDS, 20 * 60);
  assert.equal(SLIDING_WINDOW_DAYS, 24);
  assert.equal(MAX_OTP_EMAILS_PER_24_DAYS, 4);
});

test('Sliding window allows max 4 sends inside 24 days, blocks 5th, and allows after oldest slides past 24 days', async () => {
  const redis = createZSetMockRedis();
  const baseNow = Date.UTC(2026, 0, 1, 10, 0, 0);

  for (let i = 0; i < 4; i++) {
    const res = await consumeEmailOtpSlidingWindow({
      redis,
      scope: 'register',
      identifier: 'user@example.com',
      nowMs: baseNow + i * 25 * 60 * 1000,
    });
    assert.equal(res.allowed, true);
    assert.equal(res.remainingSends, 3 - i);
  }

  // 5th attempt inside 24 days must reject with OTP_SLIDING_WINDOW_LIMIT
  await assert.rejects(
    () =>
      consumeEmailOtpSlidingWindow({
        redis,
        scope: 'register',
        identifier: 'user@example.com',
        nowMs: baseNow + 24 * 60 * 60 * 1000, // Day 1
      }),
    (err) => err.code === 'OTP_SLIDING_WINDOW_LIMIT' && err.statusCode === 429
  );

  // Pure evaluator check: once Day 0 send slides > 24 days in the past, 5th send is permitted
  const after24Days = baseNow + SLIDING_WINDOW_MS + 1000;
  const evalAfter = evaluateSlidingWindowTimestamps(
    [baseNow, baseNow + 1500000, baseNow + 3000000, baseNow + 4500000],
    { nowMs: after24Days }
  );
  assert.equal(evalAfter.allowed, true);
  assert.equal(evalAfter.remainingSends, 0);
});

test('Final Settlement Receipt PDF generator outputs valid PDF header buffer', async () => {
  const buf = await generateSettlementReceiptPdfBuffer({
    tenancy: {
      _id: '507f1f77bcf86cd799439011',
      status: 'SETTLED_CLOSED',
      moveInDate: new Date('2026-01-01'),
      leaseDetails: { monthlyRent: 18000, noticePeriodDays: 30 },
      tenants: [
        {
          userId: { fullName: 'Aarav Sharma', email: 'aarav@example.com' },
          isPrimary: true,
          depositShareAmount: 20000,
          refundRecord: {
            refundableAmount: 19750,
            utrNumber: 'UTR999111',
            verifiedAt: new Date(),
          },
        },
      ],
    },
    unit: { unitNumber: 'Flat 101', securityDepositAmount: 20000, preAgreedCleaningCharge: 250 },
    building: {
      buildingName: 'Shanti Residency',
      address: { street: '12th Main', city: 'Bengaluru', state: 'Karnataka', pincode: '560034' },
    },
    owner: { fullName: 'Vikram Mehta', email: 'owner@example.com' },
    moveIn: { cryptographicProof: { masterSealHash: 'a'.repeat(64) } },
    moveOut: null,
    dispute: null,
  });

  assert.ok(Buffer.isBuffer(buf));
  assert.ok(buf.length > 500);
  assert.equal(buf.subarray(0, 4).toString('utf8'), '%PDF');
});

test('Notification model and Tenancy leaseDetails schema validate cleanly', () => {
  const notif = new Notification({
    userId: '507f1f77bcf86cd799439011',
    type: 'REFUND_OTP_SENT',
    title: 'Refund Proof Sent',
    message: 'Enter your 20-minute Email OTP.',
    link: '/tenancies/507f1f77bcf86cd799439012',
  });
  assert.equal(notif.validateSync(), undefined);

  const tenancy = new Tenancy({
    buildingId: '507f1f77bcf86cd799439013',
    unitId: '507f1f77bcf86cd799439014',
    ownerId: '507f1f77bcf86cd799439015',
    leaseDetails: {
      monthlyRent: 22000,
      noticePeriodDays: 30,
      agreementUrl: 'https://res.cloudinary.com/demo/image/upload/lease.pdf',
    },
  });
  assert.equal(tenancy.validateSync(), undefined);
});

test('Public verify and health routes do NOT require auth while protected routes return 401', async () => {
  const originalFindOne = Inspection.findOne;
  const sampleHash = 'b'.repeat(64);

  Inspection.findOne = (query) => {
    const isSampleQuery = Boolean(query?.['cryptographicProof.masterSealHash']?.$exists);
    const result = isSampleQuery
      ? { cryptographicProof: { masterSealHash: sampleHash }, type: 'MOVE_IN' }
      : null;
    return {
      read() {
        return this;
      },
      sort() {
        return this;
      },
      select() {
        return this;
      },
      async lean() {
        return result;
      },
    };
  };

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthData = await healthRes.json();
    assert.equal(healthData.success, true);

    const protectedRes = await fetch(`${baseUrl}/buildings`);
    assert.equal(protectedRes.status, 401);
    const protectedData = await protectedRes.json();
    assert.equal(protectedData.code, 'UNAUTHORIZED');

    const sampleRes = await fetch(`${baseUrl}/public/sample-seal`);
    assert.equal(sampleRes.status, 200);
    const sampleData = await sampleRes.json();
    assert.equal(sampleData.success, true);
    assert.equal(sampleData.masterSealHash, sampleHash);

    const verifyRes = await fetch(`${baseUrl}/public/verify/${'c'.repeat(64)}`);
    assert.equal(verifyRes.status, 404);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.code, 'SEAL_NOT_FOUND');
  } finally {
    Inspection.findOne = originalFindOne;
    await new Promise((resolve) => server.close(resolve));
    try {
      getRedisClient().disconnect();
    } catch {
      // ignore if not connected
    }
  }
});

test('SendGrid HTTPS v3 mailer parses sender and formats attachment payload for Render free tier', async () => {
  const sender = parseMailFrom('Saboot Witness <sumanmehta8298@gmail.com>');
  assert.deepEqual(sender, { name: 'Saboot Witness', email: 'sumanmehta8298@gmail.com' });

  let capturedUrl = null;
  let capturedInit = null;
  const result = await sendViaSendGridApi({
    apiKey: 'SG.test-key-123',
    fromStr: 'Saboot Witness <sumanmehta8298@gmail.com>',
    to: 'tenant@example.com',
    subject: 'Reset OTP',
    html: '<p>123456</p>',
    attachments: [{ filename: 'cert.pdf', content: Buffer.from('%PDF-1.4'), contentType: 'application/pdf' }],
    fetcher: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return {
        ok: true,
        status: 202,
        headers: new Headers({ 'x-message-id': 'sg-msg-202' }),
      };
    },
  });

  assert.equal(capturedUrl, 'https://api.sendgrid.com/v3/mail/send');
  assert.equal(capturedInit.headers.Authorization, 'Bearer SG.test-key-123');
  const body = JSON.parse(capturedInit.body);
  assert.equal(body.from.email, 'sumanmehta8298@gmail.com');
  assert.equal(body.personalizations[0].to[0].email, 'tenant@example.com');
  assert.equal(body.content[0].type, 'text/html');
  assert.equal(body.attachments[0].filename, 'cert.pdf');
  assert.equal(body.attachments[0].type, 'application/pdf');
  assert.equal(body.attachments[0].content, Buffer.from('%PDF-1.4').toString('base64'));
  assert.equal(result.accepted, true);
  assert.equal(result.status, 202);
  assert.equal(result.messageId, 'sg-msg-202');
});

test('Rate limiter self-heals keys missing TTL (-1) so localhost never permanently locks on 429', async () => {
  const counts = new Map([['rl_auth:127.0.0.1', 30]]);
  const ttls = new Map([['rl_auth:127.0.0.1', -1]]);
  const expireCalls = [];

  const mockRedis = {
    multi() {
      const ops = [];
      return {
        incr(k) {
          ops.push(() => {
            const next = (counts.get(k) || 0) + 1;
            counts.set(k, next);
            return [null, next];
          });
          return this;
        },
        ttl(k) {
          ops.push(() => [null, ttls.has(k) ? ttls.get(k) : -1]);
          return this;
        },
        async exec() {
          return ops.map((fn) => fn());
        },
      };
    },
    async expire(k, seconds) {
      expireCalls.push({ key: k, seconds });
      ttls.set(k, seconds);
      return 1;
    },
  };

  const result = await checkFixedWindowRateLimit({
    redis: mockRedis,
    key: 'rl_auth:127.0.0.1',
    windowSeconds: 60,
    maxRequests: 25,
  });

  assert.equal(result.exceeded, true);
  assert.equal(result.retryAfterSeconds, 60);
  assert.equal(expireCalls.length, 1);
  assert.deepEqual(expireCalls[0], { key: 'rl_auth:127.0.0.1', seconds: 60 });
});

test('AuditHistory and DisputeMediation schemas validate Admin/Mediator history and Tenant counter-evidence', () => {
  const adminAudit = new AuditHistory({
    category: 'ADMIN_KYC_REVIEW',
    actorId: new mongoose.Types.ObjectId(),
    actorName: 'Ananya Iyer',
    actorEmail: 'admin.demo@saboot.app',
    actorRole: 'ADMIN',
    targetUserId: new mongoose.Types.ObjectId(),
    decision: 'VERIFIED',
    summary: 'Approved Owner KYC',
  });
  assert.equal(adminAudit.validateSync(), undefined);

  const mediatorAudit = new AuditHistory({
    category: 'MEDIATOR_RESOLUTION',
    actorId: new mongoose.Types.ObjectId(),
    actorName: 'Justice K. Rao',
    actorEmail: 'mediator.demo@saboot.app',
    actorRole: 'MEDIATOR',
    tenancyId: new mongoose.Types.ObjectId(),
    disputeId: new mongoose.Types.ObjectId(),
    decision: 'RESOLVED',
    summary: 'Approved ₹1200 out of ₹3000',
  });
  assert.equal(mediatorAudit.validateSync(), undefined);

  const dispute = new DisputeMediation({
    tenancyId: new mongoose.Types.ObjectId(),
    claimedDeductions: [
      {
        linkedItemId: 'item-1',
        itemName: 'Wooden Wardrobe',
        reason: 'Broken hinge',
        evidencePhotoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/damage.jpg',
        claimedAmount: 1200,
        tenantStatus: 'DISPUTED',
        tenantCounterNote: 'Hinge was already loose at Move-In',
        tenantEvidencePhotoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/counter.jpg',
      },
    ],
  });
  assert.equal(dispute.validateSync(), undefined);
});
