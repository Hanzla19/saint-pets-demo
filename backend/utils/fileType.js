/**
 * Identify a file from its actual bytes. The browser-supplied name and MIME type are attacker-controlled,
 * so they are never trusted: a script renamed to bill.jpg is rejected here.
 */
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const HEIC_BRANDS = /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/;

function detectFileType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(PNG)) return { ext: 'png', mime: 'image/png' };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (buf.toString('latin1', 0, 5) === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
  if (buf.toString('latin1', 4, 8) === 'ftyp' && HEIC_BRANDS.test(buf.toString('latin1', 8, 12))) return { ext: 'heic', mime: 'image/heic' };
  return null;
}
module.exports = { detectFileType };
