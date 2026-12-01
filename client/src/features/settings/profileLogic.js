export const MAX_PROFILE_FILE_BYTES = 5 * 1024 * 1024;
export function profileNameError(name) {
  return !name.trim() || name.trim().length > 100 || /[\u0000-\u001f\u007f]/.test(name) ? 'Enter a name with 1–100 characters and no control characters.' : '';
}
export async function prepareProfilePicture(file, {
  decode = (input) => globalThis.createImageBitmap(input), createCanvas = () => document.createElement('canvas'),
} = {}) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (!file.size || file.size > MAX_PROFILE_FILE_BYTES) throw new Error('Choose an image up to 5 MB.');
  let bitmap;
  try {
    bitmap = await decode(file);
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40000000) throw new Error('Image dimensions are too large.');
    const canvas = createCanvas(); canvas.width = 256; canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing unavailable');
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
    const result = canvas.toDataURL('image/png');
    if (!result.startsWith('data:image/png;base64,')) throw new Error('Image processing unavailable');
    return result;
  } catch { throw new Error('Could not process this image. Choose a valid JPEG, PNG or WebP image under 40 megapixels.'); }
  finally { bitmap?.close(); }
}
