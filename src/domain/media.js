import { invalid } from './errors.js';

/** A page can send 500 KB at once, and base64 text is a third larger than the file. */
export const MAX_FILE_BYTES = 345 * 1024;

const TYPES = {
  'image/jpeg': 'photo.jpg', 'image/png': 'photo.png', 'image/webp': 'photo.webp',
  'audio/webm': 'voice-note.webm', 'audio/mp4': 'voice-note.m4a', 'audio/ogg': 'voice-note.ogg',
  'audio/mpeg': 'voice-note.mp3', 'audio/wav': 'voice-note.wav',
};

/** Checks a photo or voice note sent by the page and gives it a safe name. */
export function readDataUrl(url) {
  const [, type, data] = String(url ?? '').match(/^data:([\w/+.-]+)(?:;[\w=.,"-]+)*;base64,([A-Za-z0-9+/=]+)$/) ?? [];
  const name = Object.hasOwn(TYPES, type ?? '') ? TYPES[type] : null;
  if (!name) throw invalid('This file type cannot be read. Use a photo or a voice note.');
  const bytes = Buffer.from(data, 'base64');
  if (!bytes.length) throw invalid('This file is empty. Please try again.');
  if (bytes.length > MAX_FILE_BYTES) throw invalid('This file is too large. Record a shorter note or take the photo again.');
  return { type, name, bytes };
}

/** Jira can call a sound recording a video, because both use the same file format. */
export const soundType = (type, name = '') =>
  name.startsWith('voice-note.') ? String(type).replace(/^video\//, 'audio/') : String(type);
