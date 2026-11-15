// The chat on modules 5 («Години») and 6 («Імператив»): the variant row of the menu (the web's setting), the dial
// as a photo (uploaded once, then by its file_id) or described in text, the soft reject that keeps the prompt open,
// and the text of every new prompt.
import { GRAMMAR_COPY, getGrammarItem } from '@words/core';
import type { GrammarRoundState } from '@words/core';
import { describe, expect, it } from 'vitest';
import { M } from '../../src/bot/messages';
import type { ClockImageRenderer } from '../../src/contracts';
import { USER_ID, createBotHarness, dataOf, keyboardOf, stateOf } from './support';
import type { BotHarness } from './support';

function activeOf(state: GrammarRoundState) {
  if (state.status !== 'active') throw new Error(`expected an active grammar round, got ${state.status}`);
  return state;
}

/** A renderer that counts its calls and returns a few PNG bytes. */
function stubRenderer(): ClockImageRenderer & { renders: number } {
  const stub = {
    renders: 0,
    render(svg: string): Uint8Array {
      expect(svg).toMatch(/^<svg /);
      stub.renders += 1;
      return new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    },
  };
  return stub;
}

const current = (bh: BotHarness) => activeOf(bh.h.services.grammar.state(USER_ID, 'bot')).current;

describe('module 5 (clock) in the chat', () => {
  it('the menu shows the variant line and the variant row; a press switches it for the web as well', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const listId = bh.idOf(GRAMMAR_COPY.moduleLabel(5));
    bh.clearCalls();

    await bh.press('g:t:clock', { messageId: listId });
    const menu = String(bh.api.callsOf('editMessageText')[0]!.payload.text);
    expect(menu).toBe(M.gTopic(bh.h.services.grammar.topic(USER_ID, 'clock')));
    expect(menu).toContain('Режим: 💬 розмовний');
    expect(menu).not.toContain('Довідка');
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:e:clock:k', 'g:e:clock:z'],
      ['g:e:clock:r', 'g:e:clock:b'],
      ['g:e:clock:d'],
      ['g:vm:clock:informal', 'g:vm:clock:official'],
      ['g:v:clock'],
      ['g:w:clock:k'],
      ['g:o'],
    ]);
    expect(bh.lastKeyboard()[3]!.map((b) => b.text)).toEqual(['💬 Розмовний ✓', '🕐 Офіційний']);

    bh.clearCalls();
    await bh.press('g:vm:clock:official', { messageId: listId });
    expect(bh.h.services.grammar.topic(USER_ID, 'clock').variant).toBe('official');
    const edited = bh.api.callsOf('editMessageText')[0]!.payload;
    expect(edited).toMatchObject({ message_id: listId });
    expect(String(edited.text)).toContain('Режим: 🕐 офіційний');
    expect(keyboardOf(bh.api.callsOf('editMessageText')[0])[3]!.map((b) => b.text)).toEqual(['💬 Розмовний', '🕐 Офіційний ✓']);
    expect(bh.api.callsOf('answerCallbackQuery').at(-1)!.payload).toMatchObject({ text: 'Режим: офіційний' });

    // a variant the module does not have is a stale button
    bh.clearCalls();
    await bh.press('g:vm:clock:loud', { messageId: listId });
    expect(bh.api.callsOf('editMessageText')).toHaveLength(0);
    expect(bh.h.services.grammar.topic(USER_ID, 'clock').variant).toBe('official');
  });

  it('«Годинник» with a renderer: the dial as a photo with the prompt as its caption; the same dial is sent by its file_id', async () => {
    const renderer = stubRenderer();
    const bh = createBotHarness({ clockImage: renderer });
    await bh.command('modules');
    bh.clearCalls();
    await bh.press('g:x:clock:k');
    const prompt = current(bh);
    if (prompt.exercise !== 'clock-face') throw new Error('expected a clock-face prompt');
    const photos = bh.api.callsOf('sendPhoto');
    expect(photos).toHaveLength(1);
    expect(typeof photos[0]!.payload.photo).toBe('object');
    expect(photos[0]!.payload).toMatchObject({ parse_mode: 'HTML' });
    const caption = String(photos[0]!.payload.caption);
    expect(caption).toContain('<b>Wie spät ist es?</b>');
    expect(caption).toContain(`<tg-spoiler>${prompt.hint}</tg-spoiler>`);
    expect(caption).not.toContain('Годинна стрілка');
    expect(dataOf(keyboardOf(photos[0]))).toEqual([[`g:i:${prompt.itemId}`, 'g:s']]);
    expect(stateOf(bh).grammarItemId).toBe(prompt.itemId);
    expect(renderer.renders).toBe(1);

    // «Не знаю», stop, and the mistakes round asks the same item again: the same dial, no new upload
    await bh.press(`g:i:${prompt.itemId}`);
    await bh.press('g:s');
    bh.clearCalls();
    const rendered = renderer.renders;
    await bh.press('g:m:clock:k');
    expect(current(bh).itemId).toBe(prompt.itemId);
    const again = bh.api.callsOf('sendPhoto');
    expect(again).toHaveLength(1);
    expect(again[0]!.payload.photo).toBe(`photo-${bh.api.sentPhotos[0]!.messageId}`);
    expect(renderer.renders).toBe(rendered);
  });

  it('without a renderer the hands are described in the text prompt', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:clock:k');
    const prompt = current(bh);
    expect(bh.api.callsOf('sendPhoto')).toHaveLength(0);
    expect(bh.lastSent()).toContain('🕰 Годинна стрілка:');
    expect(bh.lastSent()).toContain('<b>Wie spät ist es?</b>');
    expect(dataOf(bh.lastKeyboard())).toEqual([[`g:i:${prompt.itemId}`, 'g:s']]);
  });

  it('a render failure falls back to the text prompt (and is logged)', async () => {
    const bh = createBotHarness({ clockImage: { render: () => { throw new Error('no wasm'); } } });
    await bh.command('modules');
    await bh.press('g:x:clock:k');
    expect(bh.lastSent()).toContain('🕰 Годинна стрілка:');
    expect(bh.logs()).toContain('clock image not sent');
  });

  it('digits in a words answer: «Напиши словами», nothing judged, the prompt stays open for the next text', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:clock:k');
    const prompt = current(bh);
    const promptMessage = stateOf(bh).grammarMessageId;
    bh.clearCalls();

    await bh.text('10:30');
    expect(bh.lastSent()).toBe(`✍️ ${GRAMMAR_COPY.writeInWords}`);
    expect(bh.api.callsOf('editMessageReplyMarkup')).toHaveLength(0);
    expect(stateOf(bh)).toMatchObject({ grammarItemId: prompt.itemId, grammarMessageId: promptMessage });
    expect(bh.h.services.stats.get(USER_ID).grammar).toBeUndefined();

    await bh.text(getGrammarItem(prompt.itemId)!.answer);
    expect(bh.sent().some((text) => text.startsWith('✅ <b>Правильно</b>'))).toBe(true);
    // «Чому» after every answer of «Годинник», and the time in both registers
    const verdict = bh.sent().find((text) => text.startsWith('✅'))!;
    expect(verdict).toContain(`<i>${GRAMMAR_COPY.why}:</i>`);
    expect(verdict).toMatch(/🕐 \d{2}:\d{2} · /);
  });

  it('«Постав годинник»: the sentence, the ask in digits without the umlaut footer; the verdict is the dial of the right time', async () => {
    const renderer = stubRenderer();
    const bh = createBotHarness({ clockImage: renderer });
    await bh.command('modules');
    await bh.press('g:x:clock:z');
    const prompt = current(bh);
    if (prompt.exercise !== 'set-clock') throw new Error('expected a set-clock prompt');
    const text = bh.lastSent();
    expect(text).toContain(`🕰 <b>${prompt.de}</b>`);
    expect(text).toContain(`${GRAMMAR_COPY.setClockAsk}: <i>14:35</i>`);
    expect(text).not.toContain('ü можна');
    expect(bh.api.callsOf('sendPhoto')).toHaveLength(0);

    await bh.text('halb acht');
    expect(bh.lastSent()).toBe(`✍️ ${GRAMMAR_COPY.writeInDigits}`);
    bh.clearCalls();
    await bh.text(getGrammarItem(prompt.itemId)!.answer);
    const photo = bh.api.callsOf('sendPhoto')[0]!;
    expect(String(photo.payload.caption)).toMatch(/^✅ <b>Правильно<\/b>/);
  });

  it('timetable, dialogue: the document as a monospace block, the lines of the dialogue', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:clock:b');
    const table = current(bh);
    if (table.exercise !== 'timetable') throw new Error('expected a timetable prompt');
    expect(bh.lastSent()).toContain(`<b>${table.doc.title}</b>\n<pre>`);
    expect(bh.lastSent()).toContain(`❓ ${table.question}`);
    await bh.text(getGrammarItem(table.itemId)!.answer);
    // the verdict names the row of the answer
    const tableItem = getGrammarItem(table.itemId)!;
    if (tableItem.exercise !== 'timetable') throw new Error('expected a timetable item');
    expect(bh.sent().find((t) => t.startsWith('✅'))!).toContain(table.doc.rows[tableItem.row]!.join(' · '));

    await bh.press('g:s');
    await bh.press('g:x:clock:d');
    const dialogue = current(bh);
    if (dialogue.exercise !== 'dialogue') throw new Error('expected a dialogue prompt');
    for (const line of dialogue.lines) expect(bh.lastSent()).toContain(`${line.who} ${line.de}`);
    expect(bh.lastSent()).toContain(`❓ <b>${dialogue.question}</b>`);
    await bh.press(`g:i:${dialogue.itemId}`);
    const item = getGrammarItem(dialogue.itemId)!;
    if (item.exercise !== 'dialogue') throw new Error('expected a dialogue item');
    const revealed = bh.sent().find((t) => t.startsWith('🤷'))!;
    expect(revealed).toContain(`<b>${item.lines[item.decisive]!.de}</b>`);
    if (item.distractors.length > 0) expect(revealed).toContain(GRAMMAR_COPY.trapsLine(item.distractors));
  });
});

describe('module 6 (imperative) in the chat', () => {
  it('the menu: five exercises, no variant row, no reference', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:t:imperative', { messageId: bh.idOf(GRAMMAR_COPY.moduleLabel(6)) });
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:e:imperative:h', 'g:e:imperative:n'],
      ['g:e:imperative:v', 'g:e:imperative:e'],
      ['g:e:imperative:o'],
      ['g:v:imperative'],
      ['g:w:imperative:v'],
      ['g:o'],
    ]);
  });

  it('a scene: the emoji and the addressee, the command, the hint behind a spoiler', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:imperative:h');
    const prompt = current(bh);
    if (prompt.exercise !== 'scene') throw new Error('expected a scene prompt');
    expect(bh.lastSent()).toContain(`${prompt.emoji} <b>${prompt.label}</b>`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.sceneAsk} <b>${prompt.uk}</b>`);
    expect(bh.lastSent()).toContain(`<tg-spoiler>${prompt.hint}</tg-spoiler>`);
  });

  it('a scene with a renderer: the drawing as a photo with the prompt as its caption, sent once per scene', async () => {
    const renderer = stubRenderer();
    const bh = createBotHarness({ clockImage: renderer });
    await bh.command('modules');
    bh.clearCalls();
    await bh.press('g:x:imperative:h');
    const prompt = current(bh);
    if (prompt.exercise !== 'scene') throw new Error('expected a scene prompt');
    const photos = bh.api.callsOf('sendPhoto');
    expect(photos).toHaveLength(1);
    const caption = String(photos[0]!.payload.caption);
    expect(caption).toContain(`${prompt.emoji} <b>${prompt.label}</b>`);
    expect(caption).toContain(`${GRAMMAR_COPY.sceneAsk} <b>${prompt.uk}</b>`);
    expect(dataOf(keyboardOf(photos[0]))).toEqual([[`g:i:${prompt.itemId}`, 'g:s']]);
    expect(stateOf(bh).grammarItemId).toBe(prompt.itemId);
    expect(renderer.renders).toBe(1);
  });

  it('a scene whose drawing cannot be rendered falls back to the text prompt (and is logged)', async () => {
    const bh = createBotHarness({ clockImage: { render: () => { throw new Error('no wasm'); } } });
    await bh.command('modules');
    await bh.press('g:x:imperative:h');
    const prompt = current(bh);
    if (prompt.exercise !== 'scene') throw new Error('expected a scene prompt');
    expect(bh.lastSent()).toContain(`${prompt.emoji} <b>${prompt.label}</b>`);
    expect(bh.logs()).toContain('scene image not sent');
  });

  it('a transform: the statement in code', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:imperative:n');
    const prompt = current(bh);
    if (prompt.exercise !== 'transform') throw new Error('expected a transform prompt');
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.transformAsk}\n<b><code>${prompt.statement}</code></b>`);
  });

  it('three forms: the card with its three lines; an answered cell shows its command', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:imperative:v');
    const prompt = current(bh);
    if (prompt.exercise !== 'three-forms') throw new Error('expected a three-forms prompt');
    expect(bh.lastSent()).toContain(`<b>${prompt.cue}</b> (${prompt.uk})\n▶ du → ___\n   ihr → \n   Sie → `);
    const answer = getGrammarItem(prompt.itemId)!.answer;
    await bh.text(answer);
    expect(bh.lastSent()).toContain(`du → ✅ ${answer}\n▶ ihr → ___`);
  });

  it('a note: a quote with the greeting, the gaps and the signature; word order: the tiles in code', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:imperative:e');
    const note = current(bh);
    if (note.exercise !== 'note') throw new Error('expected a note prompt');
    expect(bh.lastSent()).toContain(`<blockquote>${note.greeting}\n`);
    expect(bh.lastSent()).toContain(`${note.signature}</blockquote>`);
    expect(bh.lastSent()).toContain('▶ ___ (');

    await bh.press('g:s');
    await bh.press('g:x:imperative:o');
    const order = current(bh);
    if (order.exercise !== 'word-order') throw new Error('expected a word-order prompt');
    expect(bh.lastSent()).toContain(order.tiles.map((tile) => `<code>${tile}</code>`).join(' '));
    expect(bh.lastSent()).toContain(`<i>${order.uk}</i>`);
  });
});
