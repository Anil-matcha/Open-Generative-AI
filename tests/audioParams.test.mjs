import test from 'node:test';
import assert from 'node:assert/strict';

import { getAudioModelById, audioModels } from '../packages/studio/src/models.js';
import {
  getEnumOptions,
  buildAudioPayload,
  createEmptyAudioItem,
  getNumericSpec,
  getSelectedEnumLabel,
  groupAudioModelsByProvider,
  resolveAudioProvider,
  sanitizeParamsForModel,
  validateAudioParams,
} from '../packages/studio/src/utils/audioParams.js';

test('model parameter is initialized and preserved in payload for Suno and Minimax', () => {
  const suno = getAudioModelById('suno-create-music');
  const params = sanitizeParamsForModel(suno, {}, { preserveShared: false });
  assert.equal(params.model, 'V5');

  const payload = buildAudioPayload(suno, {
    ...params,
    style: 'Synthwave',
    prompt: 'Neon night drive',
    persona_id: '',
    negative_tags: '',
  });
  assert.equal(payload.model, 'V5');
  assert.equal(payload.style, 'Synthwave');
  assert.equal(payload.custom_mode, true);
  assert.equal(payload.instrumental, true);
  assert.equal('persona_id' in payload, false);
  assert.equal('negative_tags' in payload, false);
});

test('switching models resets incompatible model/voice/enum fields while keeping shared text', () => {
  const suno = getAudioModelById('suno-create-music');
  const minimaxClone = getAudioModelById('minimax-voice-clone');

  const next = sanitizeParamsForModel(
    minimaxClone,
    {
      prompt: 'Warm audiobook narrator',
      model: 'V5',
      style: 'Pop',
      instrumental: true,
    },
    { preserveShared: true, isSameModel: false, prevInputs: suno.inputs },
  );

  assert.equal(next.model, 'speech-02-hd');
  assert.equal(next.prompt, 'Warm audiobook narrator');
  assert.equal('style' in next, false);
});

test('getNumericSpec supports minimum/maximum and decimal number fields', () => {
  const gemini = getAudioModelById('gemini-3-1-flash-tts');
  const tempSpec = getNumericSpec(gemini.inputs.temperature);
  assert.deepEqual(tempSpec, {
    isNumeric: true,
    isInteger: false,
    min: 0,
    max: 2,
    hasRange: true,
    step: 0.05,
  });

  const sunoExtend = getAudioModelById('suno-extend-music');
  const styleWeightSpec = getNumericSpec(sunoExtend.inputs.style_weight);
  assert.equal(styleWeightSpec.isInteger, false);
  assert.equal(styleWeightSpec.step, 0.05);

  const continueSpec = getNumericSpec(sunoExtend.inputs.continue_at);
  assert.equal(continueSpec.isInteger, true);
  assert.equal(continueSpec.step, 1);
});

test('getSelectedEnumLabel formats zero, false, and object enum options accurately', () => {
  const sunoSpeech = getAudioModelById('suno-speech');
  assert.equal(getSelectedEnumLabel(sunoSpeech.inputs.variety, 0, 'Select option'), '0');

  const eleven = getAudioModelById('elevenlabs-tts-turbo-2-5');
  assert.equal(
    getSelectedEnumLabel(eleven.inputs.voice_id, 'ZQe5CZNOzWyzPSCn5a3c', 'Select option'),
    'James — Husky, Engaging and Bold',
  );
  assert.equal(getSelectedEnumLabel(eleven.inputs.voice_id, '', 'Select option'), 'Select option');
});

test('validateAudioParams and buildAudioPayload handle object arrays and numeric zero', () => {
  const gemini = getAudioModelById('gemini-3-1-flash-tts');
  assert.match(
    validateAudioParams(gemini, { speakers: [], dialogue_turns: [] }),
    /Speakers/i,
  );

  const invalidTurnSpeaker = {
    speakers: [createEmptyAudioItem(gemini.inputs.speakers.items)],
    dialogue_turns: [{ speaker_id: 'Speaker 1', text: '' }],
  };
  assert.match(validateAudioParams(gemini, invalidTurnSpeaker), /Speaker ID|Speaker/i);

  const valid = {
    speakers: [
      {
        speaker_id: 'Speaker 1',
        voice_name: 'Fenrir',
        audio_profile: '',
        accent: 'British (RP)',
        style: 'Deadpan',
        pace: 'Natural',
      },
    ],
    dialogue_turns: [{ speaker_id: 'Speaker 1', text: 'Hello there.' }],
    temperature: 0,
    scene: '',
  };
  assert.equal(validateAudioParams(gemini, valid), null);

  const payload = buildAudioPayload(gemini, valid);
  assert.equal(payload.temperature, 0);
  assert.equal('scene' in payload, false);
  assert.equal('audio_profile' in payload.speakers[0], false);
  assert.equal(payload.dialogue_turns[0].text, 'Hello there.');
});

test('audioModels group cleanly by normalized provider with valid provider metadata', () => {
  assert.equal(resolveAudioProvider(getAudioModelById('suno-create-music')).id, 'suno');
  assert.equal(resolveAudioProvider(getAudioModelById('minimax-speech-2.6-hd')).id, 'minimax');
  assert.equal(resolveAudioProvider(getAudioModelById('lyria-3-pro')).id, 'google');
  assert.equal(resolveAudioProvider(getAudioModelById('gemini-3-1-flash-tts')).id, 'google');
  assert.equal(resolveAudioProvider(getAudioModelById('elevenlabs-v4')).id, 'elevenlabs');

  const grouped = groupAudioModelsByProvider(audioModels);
  const counts = Object.fromEntries(grouped.map((g) => [g.id, g.models.length]));
  assert.equal(counts.suno, 10);
  assert.equal(counts.google, 7);
  assert.equal(counts.minimax, 4);
  assert.equal(counts.elevenlabs, 4);
  assert.equal(grouped.reduce((sum, g) => sum + g.models.length, 0), audioModels.length);
});

test('every default option of an audio model is in its list, so it has a name and is sent', () => {
  for (const model of audioModels) {
    for (const [key, schema] of Object.entries(model.inputs || {})) {
      if (!schema.enum || schema.default === undefined || schema.default === null || schema.default === '') continue;
      assert.ok(getEnumOptions(schema).some((option) => option.value === schema.default), `${model.id}.${key}: ${schema.default}`);
    }
  }
});
