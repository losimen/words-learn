import { describe, expect, it } from 'vitest';
import { computeKeyboardOpen, createBaselineTracker, isEditable } from '../src/env/viewport';

describe('computeKeyboardOpen', () => {
  it('overlay model (iOS, Chrome ≥ 108): the visual viewport shrinks under a focused field', () => {
    expect(computeKeyboardOpen({ baseline: 800, viewportHeight: 480, editableFocused: true })).toBe(true);
  });

  it('resized-webview model (Telegram for Android): the same numbers give the same answer — innerHeight is never consulted', () => {
    const before = window.innerHeight;
    // the host shrank the webview itself: innerHeight follows the viewport, their difference stays 0
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 480 });
    try {
      expect(computeKeyboardOpen({ baseline: 800, viewportHeight: 480, editableFocused: true })).toBe(true);
    } finally {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: before });
    }
  });

  it('is false when no editable element is focused', () => {
    expect(computeKeyboardOpen({ baseline: 800, viewportHeight: 480, editableFocused: false })).toBe(false);
  });

  it('ignores a 100 px change (a browser toolbar)', () => {
    expect(computeKeyboardOpen({ baseline: 800, viewportHeight: 700, editableFocused: true })).toBe(false);
  });

  it('needs more than 150 px', () => {
    expect(computeKeyboardOpen({ baseline: 800, viewportHeight: 650, editableFocused: true })).toBe(false);
    expect(computeKeyboardOpen({ baseline: 800, viewportHeight: 649, editableFocused: true })).toBe(true);
  });
});

describe('createBaselineTracker', () => {
  it('remembers the largest height seen for a width', () => {
    const tracker = createBaselineTracker();
    expect(tracker.observe(390, 700)).toBe(700);
    expect(tracker.observe(390, 760)).toBe(760);
    expect(tracker.observe(390, 420)).toBe(760);
  });

  it('starts over when the width changes (rotation)', () => {
    const tracker = createBaselineTracker();
    tracker.observe(390, 760);
    expect(tracker.observe(844, 340)).toBe(340);
    expect(tracker.observe(844, 390)).toBe(390);
    expect(tracker.observe(390, 300)).toBe(300);
  });

  it('feeds computeKeyboardOpen: keyboard up, keyboard down', () => {
    const tracker = createBaselineTracker();
    tracker.observe(390, 760);
    const open = (height: number): boolean =>
      computeKeyboardOpen({ baseline: tracker.observe(390, height), viewportHeight: height, editableFocused: true });
    expect(open(430)).toBe(true);
    expect(open(760)).toBe(false);
  });
});

describe('isEditable', () => {
  it('recognises inputs, textareas and contenteditable elements', () => {
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    expect(isEditable(document.createElement('input'))).toBe(true);
    expect(isEditable(document.createElement('textarea'))).toBe(true);
    expect(isEditable(editable)).toBe(true);
    expect(isEditable(document.createElement('button'))).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});
