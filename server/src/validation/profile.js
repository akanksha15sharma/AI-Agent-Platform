import { deflateSync, inflateSync } from 'node:zlib';
import { HttpError } from '../utils/HttpError.js';

export const MAX_AVATAR_BYTES = 300 * 1024;
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const invalidImage = () => new HttpError(400, 'Upload a valid PNG profile picture no larger than 256 × 256 pixels.');
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, crc]);
}
export function normalizeAvatar(value) {
  if (typeof value !== 'string' || !value.startsWith('data:image/png;base64,')) throw invalidImage();
  const encoded = value.slice(22);
  if (encoded.length > Math.ceil(MAX_AVATAR_BYTES / 3) * 4) throw new HttpError(413, 'Profile picture must be at most 300 KB after resizing.');
  if (!encoded || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalidImage();
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || !bytes.subarray(0, 8).equals(signature)) throw invalidImage();
  let offset = 8, header, ended = false, seenData = false, closedData = false, count = 0;
  const compressed = [];
  while (offset < bytes.length) {
    if (ended || ++count > 100 || offset + 12 > bytes.length) throw invalidImage();
    const length = bytes.readUInt32BE(offset), end = offset + 12 + length;
    if (end > bytes.length) throw invalidImage();
    const name = bytes.subarray(offset + 4, offset + 8).toString('latin1');
    const data = bytes.subarray(offset + 8, end - 4);
    if (!/^[A-Za-z]{4}$/.test(name) || crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) throw invalidImage();
    if (!header && name !== 'IHDR') throw invalidImage();
    if (name === 'IHDR') {
      if (header || length !== 13) throw invalidImage();
      const width = data.readUInt32BE(0), height = data.readUInt32BE(4);
      if (!width || !height || width > 256 || height > 256 || data[8] !== 8 || ![2, 6].includes(data[9]) || data[10] || data[11] || data[12]) throw invalidImage();
      header = data;
    } else if (name === 'IDAT') {
      if (closedData) throw invalidImage();
      seenData = true; compressed.push(data);
    } else {
      if (seenData) closedData = true;
      if (name === 'IEND') { if (length || !seenData) throw invalidImage(); ended = true; }
      else if (/^[A-Z]/.test(name) || ['acTL', 'fcTL', 'fdAT'].includes(name)) throw invalidImage();
      // Strip ancillary metadata; never preserve embedded text or animation data.
    }
    offset = end;
  }
  if (!header || !ended) throw invalidImage();
  const rowSize = header.readUInt32BE(0) * (header[9] === 6 ? 4 : 3) + 1;
  const expected = rowSize * header.readUInt32BE(4);
  let pixels;
  try { pixels = inflateSync(Buffer.concat(compressed), { maxOutputLength: expected + 1 }); } catch { throw invalidImage(); }
  if (pixels.length !== expected) throw invalidImage();
  for (let row = 0; row < pixels.length; row += rowSize) if (pixels[row] > 4) throw invalidImage();
  // Re-encode bounded scanlines instead of serving uploaded bytes verbatim.
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
export function validateProfile(body) {
  if (!body || typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100 || /[\u0000-\u001f\u007f]/.test(body.name)) throw new HttpError(400, 'Name must contain 1–100 characters without control characters.');
  const data = { name: body.name.trim() };
  if (Object.hasOwn(body, 'avatar')) data.avatar = body.avatar === null ? null : normalizeAvatar(body.avatar);
  return data;
}
