// Every exercise of modules 5 («Години», in both variants) and 6 («Імператив») played to its end in the chat: a
// wrong answer first, then every prompt answered with its expected answer, until the summary. Each answer gets one
// verdict message and the next prompt comes as a new message (the bot flow of every module), nothing is judged twice
// and the round ends finished in the same service the web reads.
import { M } from '../../src/bot/messages';
import { getGrammarItem } from '@words/core';
import type { GrammarExerciseKind } from '@words/core';
import { describe, expect, it } from 'vitest';
import type { ClockImageRenderer } from '../../src/contracts';
import { USER_ID, createBotHarness } from './support';

const CODES: Partial<Record<GrammarExerciseKind, string>> = {
  'clock-face': 'k', 'set-clock': 'z', register: 'r', timetable: 'b', dialogue: 'd',
  scene: 'h', transform: 'n', 'three-forms': 'v', note: 'e', 'word-order': 'o',
};

const CASES: Array<[string, GrammarExerciseKind, string | null]> = [
  ...(['clock-face', 'set-clock', 'register', 'timetable', 'dialogue'] as const).flatMap(
    (kind) => (['informal', 'official'] as const).map((variant): [string, GrammarExerciseKind, string | null] => ['clock', kind, variant]),
  ),
  ...(['scene', 'transform', 'three-forms', 'note', 'word-order'] as const).map((kind): [string, GrammarExerciseKind, string | null] => ['imperative', kind, null]),
];

/** A renderer that returns a few PNG bytes (the dial goes as a photo). */
const stubRenderer: ClockImageRenderer = { render: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]) };

describe('modules 5 and 6 played to the end in the chat', () => {
  it.each(CASES)('%s / %s (%s)', async (topic, exercise, variant) => {
    const bh = createBotHarness(exercise === 'clock-face' && variant === 'official' ? { clockImage: stubRenderer } : undefined);
    const grammar = bh.h.services.grammar;
    await bh.command('modules');
    if (variant !== null) {
      await bh.press(`g:t:${topic}`);
      await bh.press(`g:vm:${topic}:${variant}`);
      expect(grammar.topic(USER_ID, topic).variant).toBe(variant);
    }
    await bh.press(`g:x:${topic}:${CODES[exercise]!}`);

    let state = grammar.state(USER_ID, 'bot');
    if (state.status !== 'active') throw new Error('expected an active round');
    expect(state.variant).toBe(variant);
    const total = state.progress.total;

    // a wrong answer: one verdict, the prompt is closed, the next prompt (or the same cell at the end) follows
    const first = getGrammarItem(state.current.itemId)!;
    expect(first.variant ?? null).toBe(variant);
    bh.clearCalls();
    // a real time three hours off (digits that are no time, like «99:99», are only a retry)
    const wrongTime = first.exercise === 'set-clock' ? `${String((first.h + 3) % 24).padStart(2, '0')}:${String(first.m).padStart(2, '0')}` : 'xyz';
    await bh.text(wrongTime);
    const wrongTexts = [...bh.api.callsOf('sendMessage'), ...bh.api.callsOf('sendPhoto')].map((c) => String(c.payload.text ?? c.payload.caption));
    expect(wrongTexts.some((t) => t.includes('❌')), wrongTexts.join('\n---\n')).toBe(true);
    expect(grammar.state(USER_ID, 'bot').status).toBe('active');

    for (let step = 0; step < total * 3; step += 1) {
      state = grammar.state(USER_ID, 'bot');
      if (state.status !== 'active') break;
      const item = getGrammarItem(state.current.itemId)!;
      bh.clearCalls();
      await bh.text(item.answer);
      const sent = [...bh.api.callsOf('sendMessage'), ...bh.api.callsOf('sendPhoto')].map((c) => String(c.payload.text ?? c.payload.caption));
      expect(sent.some((t) => t.includes('✅')), `${item.id}: ${sent.join('\n---\n')}`).toBe(true);
    }

    const end = grammar.state(USER_ID, 'bot');
    expect(end.status).toBe('finished');
    if (end.status !== 'finished') return;
    expect(end.summary.exercise).toBe(exercise);
    expect(end.summary.wrong).toBeGreaterThanOrEqual(1);
    expect(bh.lastSent()).toBe(M.gSummary(end.summary, false));
  });
});
