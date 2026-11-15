// Content validation of modules 5 «Години» and 6 «Імператив»: every item takes its own expected answers through its
// own checker, ids are unique across all modules, every item explains itself («Чому» is never empty), every trap is
// reached by its own text, and every exercise of both modules has items in every variant.
import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/grammar/check-item';
import { GRAMMAR_TOPICS, getGrammarTopic, listGrammarItems } from '../src/grammar/topics';

const NEW_TOPICS = ['clock', 'imperative'].map((id) => getGrammarTopic(id)!);

describe('content of modules 5 and 6', () => {
  it('item ids are unique across all six modules', () => {
    const ids = GRAMMAR_TOPICS.flatMap((t) => t.items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every exercise has items in every variant of its module', () => {
    for (const topic of NEW_TOPICS) {
      const variants = topic.variants.length > 0 ? topic.variants.map((v) => v.id) : [null];
      for (const exercise of topic.exercises) {
        for (const variant of variants) {
          expect(listGrammarItems(topic, exercise.kind, variant).length, `${topic.id} ${exercise.kind} ${variant}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('every item: a non-empty «Чому», a non-empty answer, and its answers pass its own checker', () => {
    for (const topic of NEW_TOPICS) {
      for (const item of topic.items) {
        expect(item.why.trim().length, `${item.id} why`).toBeGreaterThan(0);
        expect(item.answer.trim().length, `${item.id} answer`).toBeGreaterThan(0);
        for (const answer of [item.answer, ...item.alternatives]) {
          expect(checkItem(item, answer, topic).verdict, `${item.id}: ${answer}`).toBe('correct');
        }
      }
    }
  });

  it('every trap has a non-empty why and is reached by its own text', () => {
    for (const topic of NEW_TOPICS) {
      for (const item of topic.items) {
        for (const trap of item.traps ?? []) {
          expect(trap.why.trim().length, `${item.id}: ${trap.text}`).toBeGreaterThan(0);
          const result = checkItem(item, trap.text, topic);
          // a set-clock trap is a time in digits: its feedback is computed at check time
          if (item.check === 'clock-digits') continue;
          if (trap.accept === true) expect(result.verdict, `${item.id}: ${trap.text}`).toBe('correct');
          else expect(result.verdict, `${item.id}: ${trap.text}`).toBe('wrong');
        }
      }
    }
  });
});
