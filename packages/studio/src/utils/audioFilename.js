const EXTENSION_BY_MIME_TYPE = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/wave": "wav",
  "audio/x-wav": "wav",
  "audio/vnd.wave": "wav",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
  "audio/ogg": "ogg",
  "audio/opus": "opus",
  "audio/aac": "aac",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
};
const AUDIO_EXTENSION = /\.(mp3|wav|flac|ogg|opus|aac|m4a|pcm)$/i;

// Names a download after the format that came back. The link decides when the
// server sends no audio type, as storage often answers application/octet-stream.
export function getAudioDownloadFilename(title, url, mimeType = "") {
  const type = mimeType.split(";")[0].trim().toLowerCase();
  const path = String(url || "").split(/[?#]/)[0];
  const extension =
    EXTENSION_BY_MIME_TYPE[type] || AUDIO_EXTENSION.exec(path)?.[1].toLowerCase() || "mp3";
  const name = title ? title.replace(/\s+/g, "_") : "generated_audio";
  return `${name}.${extension}`;
}
