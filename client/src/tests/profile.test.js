import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareProfilePicture, profileNameError, MAX_PROFILE_FILE_BYTES } from '../features/settings/profileLogic.js';

test('profile names reject empty/long/control values and allow international names', () => {
  for (const value of ['', ' ', 'a'.repeat(101), 'bad\nname']) assert.ok(profileNameError(value));
  for (const value of ['  Alex Example  ', 'आकांक्षा', 'Zoë']) assert.equal(profileNameError(value), '');
});
test('picture preparation validates type/size before decoding and rejects corrupt input', async () => {
  let calls = 0;
  const decode = async () => { calls++; throw new Error('decoder details'); };
  for (const file of [{ type: 'image/svg+xml', size: 100 }, { type: 'image/png', size: 0 }, { type: 'image/jpeg', size: MAX_PROFILE_FILE_BYTES + 1 }]) await assert.rejects(prepareProfilePicture(file, { decode }));
  assert.equal(calls, 0);
  await assert.rejects(prepareProfilePicture({ type: 'image/webp', size: 100 }, { decode }), /Could not process/);
});
test('picture preparation center-crops to bounded PNG and releases decoded image resources', async () => {
  let closed = false, draw, outputType;
  const bitmap = { width: 800, height: 600, close() { closed = true; } };
  const canvas = { getContext: () => ({ drawImage(...args) { draw = args; } }), toDataURL(type) { outputType = type; return 'data:image/png;base64,fixture'; } };
  const result = await prepareProfilePicture({ type: 'image/jpeg', size: 100 }, { decode: async () => bitmap, createCanvas: () => canvas });
  assert.deepEqual(draw.slice(1), [100, 0, 600, 600, 0, 0, 256, 256]);
  assert.equal(canvas.width, 256); assert.equal(canvas.height, 256); assert.equal(outputType, 'image/png'); assert.ok(closed);
  assert.equal(result, 'data:image/png;base64,fixture');
  closed = false;
  await assert.rejects(prepareProfilePicture({ type: 'image/png', size: 100 }, { decode: async () => bitmap, createCanvas: () => ({ getContext: () => null }) }), /Could not process/);
  assert.ok(closed);
});
