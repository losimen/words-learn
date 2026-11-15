import { describe, expect, it } from 'vitest';
import { S } from '../src/strings';

/** Sample arguments for every function of S, by its path. A new function without a sample fails the test. */
const SAMPLES: Record<string, unknown[]> = {
  'landing.signedIn': ['Оля'],
  'modules.tableCell': ['du'],
  'train.idleTotal': [12],
  'train.inputPlaceholder': ['de'],
  'train.insertLetter': ['ä'],
  'train.summaryLine': [7],
  'words.count': [21],
  'words.shown': [30, 64],
  'words.nothingFound': ['hund'],
  'words.undoBanner': [3],
  'words.undone': [2],
  'add.foreignLabel': ['de'],
  'add.nativeLabel': ['uk'],
  'add.addedOne': ['der Hund', 'собака'],
  'card.level': [3],
  'card.added': ['15.11.2023'],
  'stats.todayAnswers': [5],
  'stats.streakValue': [4],
  'stats.allTimeValue': [120],
  'stats.accuracy': [87],
  'stats.mode': ['Випадково'],
  'settings.openBot': ['words_bot'],
  'modules.addAll': [3],
  'modules.wordsCardLine': [12, 42],
  'modules.wordAdd': ['können'],
  'settings.account': ['Оля', 'olia'],
};

interface Leaf {
  path: string;
  value: unknown;
}

function leaves(node: unknown, path: string): Leaf[] {
  if (Array.isArray(node)) return node.flatMap((item, index) => leaves(item, `${path}[${index}]`));
  if (typeof node === 'object' && node !== null) {
    return Object.entries(node).flatMap(([key, value]) => leaves(value, path === '' ? key : `${path}.${key}`));
  }
  return [{ path, value: node }];
}

const all = leaves(S, '');

describe('strings', () => {
  it('has a healthy number of leaves', () => {
    expect(all.length).toBeGreaterThan(100);
  });

  it.each(all.filter((leaf) => typeof leaf.value !== 'function'))('$path is a non-empty string', ({ value }) => {
    expect(typeof value).toBe('string');
    expect((value as string).trim()).not.toBe('');
  });

  it.each(all.filter((leaf) => typeof leaf.value === 'function'))('$path returns a non-empty string', ({ path, value }) => {
    const sample = SAMPLES[path];
    expect(sample, `no sample arguments for S.${path}`).toBeDefined();
    const text = (value as (...args: unknown[]) => unknown)(...(sample ?? []));
    expect(typeof text).toBe('string');
    expect((text as string).trim()).not.toBe('');
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  });

  it('has a sample for every function and no stale samples', () => {
    const functions = all.filter((leaf) => typeof leaf.value === 'function').map((leaf) => leaf.path);
    expect(Object.keys(SAMPLES).sort()).toEqual([...functions].sort());
  });

  it('words the edge cases of the builders', () => {
    expect(S.landing.signedIn('')).toContain('користувач');
    expect(S.settings.account('', null)).toBe('Користувач');
    expect(S.settings.account('Оля', null)).toBe('Оля');
    expect(S.settings.account('Оля', 'olia')).toBe('Оля (@olia)');
    expect(S.stats.streakValue(0)).toBe('ще не почалась');
    expect(S.stats.streakValue(1)).toBe('1 день поспіль');
    expect(S.train.idleTotal(1)).toBe('Усього: 1 картка');
    expect(S.train.idleTotal(5)).toBe('Усього: 5 карток');
    expect(S.train.inputPlaceholder('uk')).toBe('Напиши українською…');
    expect(S.card.level(0)).toBe('рівень 0/5');
  });
});
