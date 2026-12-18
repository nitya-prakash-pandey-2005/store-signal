import { PHOTO_INSTRUCTIONS, PHOTO_SCHEMA, cleanReading } from '../domain/photo.js';

const ENDPOINT = 'https://api.openai.com/v1/responses';
const DEFAULT_MODEL = 'gpt-6.1-terra';
const TIME_LIMIT_MS = 35_000;

const withTimeLimit = (work) => {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Reading the photo took too long')), TIME_LIMIT_MS);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

const answerText = (body) =>
  (body.output ?? []).flatMap((o) => o.content ?? []).find((c) => c.type === 'output_text')?.text;

/** Reads ticket photos with OpenAI. Without a key, the app uses the ticket text only. */
export function createVision({ fetch, env = process.env }) {
  async function read({ text, photos }) {
    if (!env.OPENAI_API_KEY || !photos.length) return null;
    try {
      const response = await withTimeLimit(
        fetch(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: env.OPENAI_MODEL || DEFAULT_MODEL,
            store: false,
            instructions: PHOTO_INSTRUCTIONS,
            input: [
              {
                role: 'user',
                content: [
                  { type: 'input_text', text: `Ticket text:\n${text.slice(0, 4000)}` },
                  ...photos.map((url) => ({ type: 'input_image', image_url: url })),
                ],
              },
            ],
            text: { format: { type: 'json_schema', name: 'ticket_photo', strict: true, schema: PHOTO_SCHEMA } },
          }),
        }),
      );
      if (!response.ok) throw new Error(`OpenAI returned ${response.status}`);
      return cleanReading(JSON.parse(answerText(await response.json())));
    } catch (error) {
      // A ticket must still work when the photo cannot be read.
      console.error('Photo reading failed', error.message);
      return null;
    }
  }

  return { read };
}
