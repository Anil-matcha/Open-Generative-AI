import test from 'node:test';
import assert from 'node:assert/strict';
import {
    appendReferenceUrls,
    remainingReferenceSlots,
} from '../packages/studio/src/utils/referenceUrls.js';

test('a drop adds to the images already attached instead of replacing them', () => {
    assert.deepEqual(appendReferenceUrls(['a', 'b'], ['c'], 10), ['a', 'b', 'c']);
});

test('several dropped images are all added when they fit', () => {
    assert.deepEqual(appendReferenceUrls([], ['a', 'b', 'c'], 10), ['a', 'b', 'c']);
});

test('the list stops at the model limit and keeps what was already there', () => {
    assert.deepEqual(appendReferenceUrls(['a', 'b'], ['c', 'd', 'e'], 3), ['a', 'b', 'c']);
});

test('duplicates are not added twice', () => {
    assert.deepEqual(appendReferenceUrls(['a', 'b'], ['b', 'c'], 10), ['a', 'b', 'c']);
});

test('empty values in the upload result are ignored', () => {
    assert.deepEqual(appendReferenceUrls(['a'], [null, '', 'b'], 10), ['a', 'b']);
});

test('a single-image model swaps in the new image', () => {
    assert.deepEqual(appendReferenceUrls(['old'], ['new'], 1), ['new']);
    assert.deepEqual(appendReferenceUrls(['old'], [], 1), ['old']);
});

test('remaining slots count what is already attached', () => {
    assert.equal(remainingReferenceSlots([], 4), 4);
    assert.equal(remainingReferenceSlots(['a', 'b'], 4), 2);
    assert.equal(remainingReferenceSlots(['a', 'b', 'c', 'd'], 4), 0);
    assert.equal(remainingReferenceSlots(['a', 'b', 'c', 'd', 'e'], 4), 0);
});

test('a single-image model always has room for the replacement', () => {
    assert.equal(remainingReferenceSlots(['old'], 1), 1);
    assert.equal(remainingReferenceSlots([], 1), 1);
});
