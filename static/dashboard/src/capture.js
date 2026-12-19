/** The page can send 500 KB at once. Base64 text is a third larger than the file. */
const MAX_BYTES = 340 * 1024;
const MAX_SECONDS = 60;

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('This file could not be read. Please try again.'));
    reader.readAsDataURL(blob);
  });

/** Makes a phone photo small enough to send, but still sharp enough to read a label. */
export async function shrinkPhoto(file) {
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('This photo could not be opened. Please take it again.');
  }
  for (const [size, quality] of [[1600, 0.8], [1280, 0.75], [1280, 0.55], [960, 0.5]]) {
    const scale = Math.min(1, size / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_BYTES) return toDataUrl(blob);
  }
  throw new Error('This photo is too large. Please take it again.');
}

/** Records until stopped, or until the note is as large as the page can send. */
export async function recordVoice({ onTick, onDone, onError }) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new Error('This browser cannot record. Please type a few words.');
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error('The microphone is blocked. Allow it in the browser, or type a few words.');
  }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24_000 });
  const parts = [];
  let bytes = 0;
  let seconds = 0;
  const stop = () => recorder.state !== 'inactive' && recorder.stop();
  const timer = setInterval(() => {
    seconds += 1;
    onTick(seconds);
    if (seconds >= MAX_SECONDS) stop();
  }, 1000);
  recorder.ondataavailable = ({ data }) => {
    // A part that would make the file too large is left out.
    if (!data.size || bytes + data.size > MAX_BYTES) return bytes && stop();
    parts.push(data);
    bytes += data.size;
    return undefined;
  };
  recorder.onstop = async () => {
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    if (!bytes) return onError(new Error('Nothing was recorded. Please try again.'));
    try {
      const blob = new Blob(parts, { type: (recorder.mimeType || type || 'audio/webm').split(';')[0] });
      return onDone({ file: await toDataUrl(blob), seconds });
    } catch (error) {
      return onError(error);
    }
  };
  recorder.start(1000);
  return stop;
}
