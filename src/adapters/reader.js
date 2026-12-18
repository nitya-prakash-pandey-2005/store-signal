import { READING_INSTRUCTIONS, READING_SCHEMA, cleanReading } from '../domain/reading.js';

const ENDPOINT = 'https://api.openai.com/v1/responses';
const DEFAULT_MODEL = 'gpt-6.1-terra';
const TIME_LIMIT_MS = 35_000;

const withTimeLimit = (work) => {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('The AI took too long')), TIME_LIMIT_MS);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

const answerText = (body) =>
  (body.output ?? []).flatMap((o) => o.content ?? []).find((c) => c.type === 'output_text')?.text;

const SPEECH_ENDPOINT = 'https://api.openai.com/v1/audio/transcriptions';
const EXTENSIONS = {
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a',
  'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/flac': 'flac',
};

export const isVoiceNote = (type) => Object.hasOwn(EXTENSIONS, String(type).split(';')[0]);

/** Builds the upload by hand, so it does not depend on browser form objects. */
function upload({ bytes, type }, model) {
  const mime = type.split(';')[0];
  const boundary = `store-signal-${bytes.length}-${Date.now()}`;
  const head =
    `--${boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\n${model}\r\n` +
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="note.${EXTENSIONS[mime]}"\r\n` +
    `Content-Type: ${mime}\r\n\r\n`;
  return {
    type: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat([Buffer.from(head), bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]),
  };
}

/** Reads photos, messages and voice notes with OpenAI. Without a key, only a simple text parser is used. */
export function createReader({ fetch, env = process.env }) {
  async function read({ text, photos }) {
    if (!env.OPENAI_API_KEY || (!photos.length && !text.trim())) return null;
    try {
      const response = await withTimeLimit(
        fetch(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: env.OPENAI_MODEL || DEFAULT_MODEL,
            store: false,
            instructions: READING_INSTRUCTIONS,
            input: [
              {
                role: 'user',
                content: [
                  { type: 'input_text', text: `Ticket text:\n${text.slice(0, 4000)}` },
                  ...photos.map((url) => ({ type: 'input_image', image_url: url })),
                ],
              },
            ],
            text: { format: { type: 'json_schema', name: 'ticket', strict: true, schema: READING_SCHEMA } },
          }),
        }),
      );
      if (!response.ok) throw new Error(`OpenAI returned ${response.status}`);
      return cleanReading(JSON.parse(answerText(await response.json())));
    } catch (error) {
      // A ticket must still work when AI is not available.
      console.error('AI reading failed', error.message);
      return null;
    }
  }

  /** Turns a voice note into text. Returns an empty text when that fails. */
  async function transcribe(note) {
    if (!env.OPENAI_API_KEY || !isVoiceNote(note.type)) return '';
    try {
      const { type, body } = upload(note, env.OPENAI_SPEECH_MODEL || 'gpt-transcribe');
      const response = await withTimeLimit(
        fetch(SPEECH_ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': type },
          body,
        }),
      );
      if (!response.ok) throw new Error(`OpenAI returned ${response.status}`);
      return String((await response.json()).text ?? '').trim().slice(0, 2000);
    } catch (error) {
      console.error('Voice note failed', error.message);
      return '';
    }
  }

  return { read, transcribe };
}
