import { downloadFile } from "./downloadFile.js";

const IMAGE_EXTENSION_BY_MIME_TYPE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function getImageDownloadFilename(filename, mimeType) {
  const extension = IMAGE_EXTENSION_BY_MIME_TYPE[mimeType];
  if (!extension) return filename;

  const extensionIndex = filename.lastIndexOf(".");
  const basename = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
  return `${basename}.${extension}`;
}

export function downloadImage(url, filename) {
  return downloadFile(url, (blob) => getImageDownloadFilename(filename, blob.type));
}
