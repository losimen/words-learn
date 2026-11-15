// The known wrong answers of a time, with the targeted «why» (decisions «Години» §2.4). The first matching trap wins,
// so the specific ones come first; a trap that normalises to an accepted answer is dropped (the answer is right).
import { GRAMMAR_COPY } from '../copy';
import { normalizeItemAnswer } from '../normalize';
import type { ClockVariant, ItemTrap } from '../types';
import { dayPartOf } from './daypart';
import { germanNumber, hourWordOfficial, numberMisspellings } from './numbers';
import { kurzRangeOf, ordinalUk } from './patterns';
import { clockPhrases, dialOf, digitalOf, formDial, informalForms, informalHourWord, officialMain, renderInformal } from './phrases';

/** A 12-hour display of a time: «10:30»; a kurz phrase stands for a range: «10:56–10:59». */
function display12(h: number, m: number): string {
  const dial = dialOf(h);
  const mm = (x: number): string => String(x).padStart(2, '0');
  const kurz = kurzRangeOf(m);
  if (kurz === null) return `${dial}:${mm(m)}`;
  return `${dial}:${mm(kurz.from)}–${dial}:${mm(kurz.to)}`;
}

/** The informal traps (see the module header for the order). */
function informalTraps(h: number, m: number): ItemTrap[] {
  const forms = informalForms(h, m);
  const phrases = clockPhrases(h, m, 'informal');
  if (forms === null || phrases === null) return [];
  const { main } = phrases;
  const H = dialOf(h);
  const N = dialOf(h + 1);
  const said = forms.filter((form) => form.kind !== 'regional');
  const out: ItemTrap[] = [];

  // regional forms are right: checked first, so no other trap can mask them
  for (const text of phrases.regional) {
    out.push({ text, why: `Так кажуть регіонально (схід і південь Німеччини). Стандарт: ${main}.`, accept: true });
  }
  if (H === 1 && m === 0) out.push({ text: 'eins Uhr', why: 'ein Uhr або eins — але не «eins Uhr».' });

  // the hour + 1 rule: a phrase that needs the NEXT hour, said with the current one
  for (const form of said.filter((f) => f.hour === 'N')) {
    const why = m === 30
      ? `halb = пів на НАСТУПНУ: halb ${informalHourWord(N, false)} — як «пів на ${ordinalUk(N)}».`
      : form.before.includes('halb')
        ? `Тут halb ${informalHourWord(N, false)} — «пів на ${ordinalUk(N)}»: ${main}.`
        : `vor — до НАСТУПНОЇ години: ${main}.`;
    out.push({ text: renderInformal(form, H), why });
  }
  // nach counts from the CURRENT hour
  if (m !== 0) {
    for (const form of said.filter((f) => f.hour === 'H')) {
      out.push({ text: renderInformal(form, N), why: `nach — після ПОТОЧНОЇ години: ${main}.` });
    }
  }
  out.push({ text: officialMain(h, m), why: `Це офіційний формат. Розмовно: ${main}.` });
  // a 24-hour number in the informal register
  for (const form of said.filter((f) => f.hour !== null)) {
    const h24 = form.hour === 'H' ? h : (h + 1) % 24;
    if (h24 < 13 || h24 > 23) continue;
    const word = germanNumber(h24);
    out.push({ text: `${form.before}${word}${form.after}`, why: `Розмовно рахують до 12: ${main}, не ${word}.` });
  }
  // «Uhr» after a minute phrase: optional after kurz, halb and Viertel («um halb acht [Uhr]», Duden), odd elsewhere
  if (m !== 0) {
    for (const form of said) {
      const dial = formDial(form, h);
      if (/^(kurz|halb|Viertel) /u.test(form.before)) {
        out.push({ text: renderInformal({ ...form, after: `${form.after} Uhr` }, dial), why: `Uhr тут необов'язкове: ${main}.`, accept: true });
        if (dial === 1) out.push({ text: `${renderInformal(form, dial)} Uhr`, why: 'ein Uhr або eins — але не «eins Uhr».' });
        continue;
      }
      out.push({ text: `${renderInformal(form, dial)} Uhr`, why: `Після «${form.before.trim()}» Uhr зазвичай не кажуть: ${main}.` });
    }
  }
  // the phrases of the neighbouring times within an hour, nearest first
  const at = h * 60 + m;
  for (let d = 1; d <= 60; d++) {
    for (const t of [at - d, at + d]) {
      const tt = ((t % 1440) + 1440) % 1440;
      const th = Math.floor(tt / 60);
      const tm = tt % 60;
      const other = clockPhrases(th, tm, 'informal');
      if (other === null) continue;
      out.push({ text: other.main, why: `«${other.main}» — це ${display12(th, tm)}. А тут ${digitalOf(h, m)}: ${main}.` });
    }
  }
  return out;
}

/** The official traps (see the module header for the order). */
function officialTraps(h: number, m: number): ItemTrap[] {
  const main = officialMain(h, m);
  const tail = m === 0 ? '' : ` ${germanNumber(m)}`;
  const hour = hourWordOfficial(h);
  const out: ItemTrap[] = [];

  if (h >= 13 || h === 0) {
    const dial = dialOf(h);
    const part = dayPartOf(h);
    const tag = GRAMMAR_COPY.dayPartLabel[part];
    out.push({
      text: `${dial === 1 ? 'ein' : germanNumber(dial)} Uhr${tail}`,
      why: `${tag.emoji} ${part} → ${digitalOf(h, m)}. Офіційно — 24 години: ${main}.`,
    });
  }
  if (m === 0) out.push({ text: `${hour} Uhr null`, why: `Рівна година — без «null»: ${main}.` });
  if (m >= 1 && m <= 9) out.push({ text: `${hour} Uhr null ${germanNumber(m)}`, why: `Хвилини 1–9 без «null»: ${main}.` });
  if (h === 1) out.push({ text: `eins Uhr${tail}`, why: 'ein Uhr / einundzwanzig — без s.' });
  if (h === 21) out.push({ text: `einsundzwanzig Uhr${tail}`, why: 'ein Uhr / einundzwanzig — без s.' });
  // misspelt number words, one word at a time
  const words = main.split(' ');
  words.forEach((word, i) => {
    for (const miss of numberMisspellings(word)) {
      out.push({ text: words.map((w, j) => (j === i ? miss.text : w)).join(' '), why: miss.why });
    }
  });
  const informal = clockPhrases(h, m, 'informal');
  if (informal !== null) out.push({ text: informal.main, why: `Це розмовний формат. Офіційно: ${main}.` });
  return out;
}

/**
 * The traps of h:mm in a variant: specific first, each text once (first wins), and none that normalises to an
 * accepted answer of the time (a right answer is never a trap). Regional forms come back with `accept`.
 */
export function clockTraps(h: number, m: number, variant: ClockVariant): ItemTrap[] {
  const phrases = clockPhrases(h, m, variant);
  if (phrases === null) return [];
  const key = (text: string): string => normalizeItemAnswer('clock-words', text, variant);
  const accepted = new Set([phrases.main, ...phrases.accepted].map(key));
  const seen = new Set<string>();
  const out: ItemTrap[] = [];
  for (const trap of variant === 'informal' ? informalTraps(h, m) : officialTraps(h, m)) {
    const k = key(trap.text);
    if (accepted.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(trap);
  }
  return out;
}
