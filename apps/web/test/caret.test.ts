import { describe, expect, it } from 'vitest';
import { insertAtCaret } from '../src/lib/caret';

function field(value: string, start: number, end = start): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value;
  document.body.append(input);
  input.setSelectionRange(start, end);
  return input;
}

describe('insertAtCaret', () => {
  it('inserts into an empty field', () => {
    const input = field('', 0);
    expect(insertAtCaret(input, 'ä')).toBe('ä');
    expect(input.value).toBe('ä');
    expect(input.selectionStart).toBe(1);
  });

  it('inserts at a caret in the middle and leaves the caret after the inserted text', () => {
    const input = field('Hnde', 1);
    expect(insertAtCaret(input, 'ü')).toBe('Hünde');
    expect(input.selectionStart).toBe(2);
    expect(input.selectionEnd).toBe(2);
  });

  it('replaces a selection', () => {
    const input = field('Strasse', 4, 6);
    expect(insertAtCaret(input, 'ß')).toBe('Straße');
    expect(input.selectionStart).toBe(5);
    expect(input.selectionEnd).toBe(5);
  });

  it('appends at a caret at the end', () => {
    const input = field('gro', 3);
    expect(insertAtCaret(input, 'ß')).toBe('groß');
    expect(input.selectionStart).toBe(4);
  });

  it('works on a textarea as well', () => {
    const area = document.createElement('textarea');
    area.value = 'schn --- гарний';
    area.setSelectionRange(3, 3);
    expect(insertAtCaret(area, 'ö')).toBe('schön --- гарний');
  });
});
