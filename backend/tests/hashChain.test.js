import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMasterSealHash,
  hashInspectionMediaSequentially,
  sha256Buffer,
} from '../src/services/cryptoSeal.service.js';
import { evaluatePhotoLocation } from '../src/services/geo.service.js';

test('Sequential SHA-256 hashing computes identical hashes and links MOVE_IN -> MOVE_OUT chain', async () => {
  const mockBytesA = Buffer.from('saboot-original-move-in-photo-bytes');
  const mockBytesB = Buffer.from('saboot-original-move-out-photo-bytes');

  const itemsMoveIn = [
    {
      itemId: 'item-ac-1',
      roomName: 'Bedroom 1',
      itemName: 'Split AC',
      condition: 'GOOD',
      media: [{ rawUrl: 'https://mock.local/a.jpg' }],
    },
  ];

  await hashInspectionMediaSequentially(itemsMoveIn, async (url) =>
    url.endsWith('a.jpg') ? sha256Buffer(mockBytesA) : sha256Buffer(mockBytesB)
  );

  assert.equal(itemsMoveIn[0].media[0].sha256Hash, sha256Buffer(mockBytesA));

  const moveInMasterHash = computeMasterSealHash({
    tenancyId: 'ten-1',
    unitId: 'unit-1',
    type: 'MOVE_IN',
    previousSealHash: 'GENESIS',
    items: itemsMoveIn,
  });

  const itemsMoveOut = [
    {
      itemId: 'item-ac-1',
      roomName: 'Bedroom 1',
      itemName: 'Split AC',
      condition: 'GOOD',
      media: [{ rawUrl: 'https://mock.local/b.jpg' }],
    },
  ];

  await hashInspectionMediaSequentially(itemsMoveOut, async () => sha256Buffer(mockBytesB));

  const moveOutMasterHash = computeMasterSealHash({
    tenancyId: 'ten-1',
    unitId: 'unit-1',
    type: 'MOVE_OUT',
    previousSealHash: moveInMasterHash,
    items: itemsMoveOut,
  });

  assert.equal(moveInMasterHash.length, 64);
  assert.equal(moveOutMasterHash.length, 64);
  assert.notEqual(moveInMasterHash, moveOutMasterHash);

  
  const tamperedHash = computeMasterSealHash({
    tenancyId: 'ten-1',
    unitId: 'unit-1',
    type: 'MOVE_OUT',
    previousSealHash: moveInMasterHash,
    items: [{ ...itemsMoveOut[0], condition: 'DAMAGED' }],
  });
  assert.notEqual(moveOutMasterHash, tamperedHash);
});

test('Authoritative server hashing rejects crafted client sha256Hash mismatch', async () => {
  const realBytes = Buffer.from('real-image-bytes-from-cloudinary');
  const fakeClientHash = '0'.repeat(64);

  const itemsWithFakeHash = [
    {
      itemId: 'item-1',
      roomName: 'Bedroom 1',
      itemName: 'Split AC',
      condition: 'GOOD',
      media: [{ rawUrl: 'https://mock.local/real.jpg', sha256Hash: fakeClientHash }],
    },
  ];

  await assert.rejects(
    async () =>
      hashInspectionMediaSequentially(itemsWithFakeHash, async () => sha256Buffer(realBytes)),
    /CLIENT_SERVER_HASH_MISMATCH/
  );

  
  const matchingItems = [
    {
      itemId: 'item-1',
      roomName: 'Bedroom 1',
      itemName: 'Split AC',
      condition: 'GOOD',
      media: [{ rawUrl: 'https://mock.local/real.jpg', sha256Hash: sha256Buffer(realBytes) }],
    },
  ];
  await hashInspectionMediaSequentially(matchingItems, async () => sha256Buffer(realBytes));
  assert.equal(matchingItems[0].media[0].sha256Hash, sha256Buffer(realBytes));
});

test('Geo evaluator never blocks missing GPS and flags >200m distance', () => {
  const noGps = evaluatePhotoLocation({
    buildingLocation: { lat: 12.9716, lng: 77.5946 },
    photoLocation: null,
  });
  assert.equal(noGps.gpsUnavailableFlag, true);
  assert.equal(noGps.locationMismatchFlag, false);

  const farAway = evaluatePhotoLocation({
    buildingLocation: { lat: 12.9716, lng: 77.5946 },
    photoLocation: { lat: 12.9816, lng: 77.6046 },
  });
  assert.equal(farAway.gpsUnavailableFlag, false);
  assert.equal(farAway.locationMismatchFlag, true);
  assert.ok(farAway.distanceMeters > 200);
});
