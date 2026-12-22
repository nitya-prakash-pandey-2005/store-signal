/**
 * The privacy layer. Everything that leaves Atlassian for Gemini passes through here first.
 *
 * - Text: email addresses, phone numbers, card numbers and Jira mentions of people are replaced by a label
 *   such as [phone]. Store names, items, amounts and batch codes stay, because the AI needs them.
 * - Photos: the hidden data in JPEG and PNG files is removed: camera, time and GPS position.
 *   The picture itself does not change.
 * Voice notes are sent as they are, because sound cannot be cleaned this way. Their written text is not.
 */

const RULES = [
  ['email', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['mention', /\[~accountid:[^\]]+\]|\[~[^\]]+\]/g],
  // 13 to 19 digits, as on a payment card.
  ['card', /\b(?:\d[ -]?){12,18}\d\b/g],
  // 10 to 12 digits with an optional + and spaces, dots, dashes or brackets between them.
  ['phone', /(?<![\w-])\+?\(?\d(?:[\s().-]{0,2}\d){9,11}(?![\w-])/g],
];

/** Returns the text without personal details, and how many of each kind were removed. */
export function redactText(text = '') {
  const removed = {};
  let clean = String(text);
  for (const [label, pattern] of RULES) {
    clean = clean.replace(pattern, (found) => {
      if (/^\d{4}-\d{2}-\d{2}/.test(found)) return found; // a date such as 2026-12-22, not a phone
      removed[label] = (removed[label] ?? 0) + 1;
      return `[${label}]`;
    });
  }
  return { text: clean, removed };
}

/** JPEG: drop APP1 to APP15 and comments (EXIF, GPS, XMP, maker notes). Keep APP0 and the picture. */
function cleanJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const keep = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    if (marker === 0xda) break; // the picture data starts here
    const size = bytes.readUInt16BE(at + 2);
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) keep.push(bytes.subarray(at, at + 2 + size));
    at += 2 + size;
  }
  keep.push(bytes.subarray(at));
  return Buffer.concat(keep);
}

/** PNG: drop text and EXIF chunks. */
function cleanPng(bytes) {
  const SIGN = '89504e470d0a1a0a';
  if (bytes.subarray(0, 8).toString('hex') !== SIGN) return null;
  const keep = [bytes.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(at);
    const type = bytes.subarray(at + 4, at + 8).toString('latin1');
    if (!['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(type)) keep.push(bytes.subarray(at, at + 12 + size));
    at += 12 + size;
  }
  return Buffer.concat(keep);
}

/** Takes a data: URL of a photo and returns the same photo without its hidden data. */
export function cleanPhoto(url) {
  const match = String(url).match(/^data:([^;,]+);base64,(.+)$/s);
  if (!match) return url;
  const [, type, data] = match;
  const bytes = Buffer.from(data, 'base64');
  const clean = type === 'image/jpeg' ? cleanJpeg(bytes) : type === 'image/png' ? cleanPng(bytes) : null;
  return clean ? `data:${type};base64,${clean.toString('base64')}` : url;
}
