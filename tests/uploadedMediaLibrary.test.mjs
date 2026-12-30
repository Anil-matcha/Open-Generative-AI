import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteUploadedMedia,
  loadUploadedMediaLibrary,
  recordUploadedMedia,
} from "../packages/studio/src/utils/uploadedMediaLibrary.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => map.set(key, String(val)),
  };
}

test("recordUploadedMedia stores deduplicated entries by media kind and apiKey scope", () => {
  const storage = createMemoryStorage();
  recordUploadedMedia("key-1", "image", "https://cdn.example/a.png", "a.png", storage);
  recordUploadedMedia("key-1", "images", "https://cdn.example/b.png", "b.png", storage);
  recordUploadedMedia("key-1", "image", "https://cdn.example/a.png", "a-renamed.png", storage);
  recordUploadedMedia("key-1", "video", "https://cdn.example/clip.mp4", "clip.mp4", storage);
  recordUploadedMedia("key-1", "audio", "https://cdn.example/voice.mp3", "voice.mp3", storage);

  const lib = loadUploadedMediaLibrary("key-1", storage);
  assert.equal(lib.images.length, 2);
  assert.equal(lib.images[0].url, "https://cdn.example/a.png");
  assert.equal(lib.images[0].name, "a-renamed.png");
  assert.equal(lib.videos.length, 1);
  assert.equal(lib.audio.length, 1);

  const other = loadUploadedMediaLibrary("key-2", storage);
  assert.equal(other.images.length, 0);
  assert.equal(other.videos.length, 0);
  assert.equal(other.audio.length, 0);
});

test("deleteUploadedMedia removes only matching URL in target bucket", () => {
  const storage = createMemoryStorage();
  recordUploadedMedia("key-1", "videos", "https://cdn.example/v1.mp4", "v1.mp4", storage);
  recordUploadedMedia("key-1", "videos", "https://cdn.example/v2.mp4", "v2.mp4", storage);
  recordUploadedMedia("key-1", "images", "https://cdn.example/img.png", "img.png", storage);

  deleteUploadedMedia("key-1", "video", "https://cdn.example/v1.mp4", storage);
  const lib = loadUploadedMediaLibrary("key-1", storage);
  assert.deepEqual(
    lib.videos.map((v) => v.url),
    ["https://cdn.example/v2.mp4"],
  );
  assert.equal(lib.images.length, 1);
});
