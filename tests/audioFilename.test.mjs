import test from 'node:test';
import assert from 'node:assert/strict';
import { getAudioDownloadFilename as name } from '../packages/studio/src/utils/audioFilename.js';

test('the extension follows the audio type that came back', () => {
  assert.equal(name('My song', 'https://x.test/a', 'audio/mpeg'), 'My_song.mp3');
  assert.equal(name('My song', 'https://x.test/a.mp3', 'audio/wav'), 'My_song.wav');
  assert.equal(name('My song', 'https://x.test/a', 'audio/flac; charset=binary'), 'My_song.flac');
});

test('without an audio type the link decides', () => {
  assert.equal(name('a', 'https://x.test/a.WAV?sig=1.mp3', 'application/octet-stream'), 'a.wav');
  assert.equal(name('a', 'https://x.test/a.pcm#t=1', ''), 'a.pcm');
});

test('unknown formats and missing titles keep the old defaults', () => {
  assert.equal(name('', 'https://x.test/result', ''), 'generated_audio.mp3');
  assert.equal(name(undefined, undefined), 'generated_audio.mp3');
});
