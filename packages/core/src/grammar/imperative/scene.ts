// The scenes of «Хто перед тобою?»: a flat drawing (viewBox 240×160) of a speaker on the left, the addressee(s) on
// the right and the object between them, with an empty speech bubble. The addressee decides the person (du / ihr /
// Sie), so the drawing never contains German: no <text>, no scripts, no external references.
import type { ImperativeAddressee, ImperativePerson, SceneObject } from '../types';

/** The person of each addressee, its emoji, the rule line and its Ukrainian name (for the alt text). */
export const ADDRESSEE_META: Readonly<Record<ImperativeAddressee, { p: ImperativePerson; emoji: string; ruleUk: string; uk: string }>> = {
  boy: { p: 0, emoji: '👦', ruleUk: 'Одна дитина чи друг → du', uk: 'Хлопчик' },
  girl: { p: 0, emoji: '👧', ruleUk: 'Одна дитина чи друг → du', uk: 'Дівчинка' },
  friend: { p: 0, emoji: '🧑', ruleUk: 'Одна дитина чи друг → du', uk: 'Друг' },
  kids: { p: 1, emoji: '👧👦', ruleUk: 'Кілька дітей чи друзів → ihr', uk: 'Діти' },
  friends: { p: 1, emoji: '🧑‍🤝‍🧑', ruleUk: 'Кілька дітей чи друзів → ihr', uk: 'Друзі' },
  woman: { p: 2, emoji: '👩‍💼', ruleUk: 'Доросла людина, ввічливо → Sie', uk: 'Жінка' },
  man: { p: 2, emoji: '👨‍💼', ruleUk: 'Доросла людина, ввічливо → Sie', uk: 'Чоловік' },
  doctor: { p: 2, emoji: '🧑‍⚕️', ruleUk: 'Доросла людина, ввічливо → Sie', uk: 'Лікарка' },
  teacher: { p: 2, emoji: '👨‍🏫', ruleUk: 'Доросла людина, ввічливо → Sie', uk: 'Вчитель' },
};

/** The object in Ukrainian, for the alt text. */
const OBJECT_UK: Readonly<Record<SceneObject, string>> = {
  water: 'склянка води', phone: 'телефон', room: 'безлад у кімнаті', cat: 'кіт біля миски', book: 'книжка', door: 'двері',
  bread: 'хліб', tv: 'телевізор', window: 'вікно', bike: 'велосипед', chair: 'стілець', food: 'тарілка з їжею', none: '',
};

/** «Хлопчик і склянка води — до кого звертаються?» (Ukrainian only). */
export function sceneAlt(addressee: ImperativeAddressee, object: SceneObject): string {
  const who = ADDRESSEE_META[addressee].uk;
  return object === 'none' ? `${who} — до кого звертаються?` : `${who} і ${OBJECT_UK[object]} — до кого звертаються?`;
}

const INK = '#2b2f3a';
const SKIN = ['#f2c9a0', '#d9a074', '#a86b45'] as const;
const GROUND = 150;

interface FigureStyle {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  /** 'short' | 'long' | 'pigtails' | 'bun' | 'none' */
  hairStyle: 'short' | 'long' | 'pigtails' | 'bun' | 'none';
  extra?: 'tie' | 'tag' | 'coat' | 'book' | 'cap';
}

/** One standing figure: centre x, height h (feet on the ground line). */
function figure(x: number, h: number, s: FigureStyle): string {
  const r = h * 0.14;
  const headY = GROUND - h + r;
  const neck = headY + r;
  const bodyH = h * 0.42;
  const bodyW = h * 0.32;
  const legTop = neck + bodyH;
  const legW = h * 0.1;
  const f = (n: number): string => String(Math.round(n * 10) / 10);
  const parts: string[] = [];
  // legs, arms, body
  parts.push(`<rect x="${f(x - bodyW / 2 + 1)}" y="${f(legTop - 2)}" width="${f(legW)}" height="${f(GROUND - legTop + 2)}" rx="2" fill="${s.pants}"/>`);
  parts.push(`<rect x="${f(x + bodyW / 2 - legW - 1)}" y="${f(legTop - 2)}" width="${f(legW)}" height="${f(GROUND - legTop + 2)}" rx="2" fill="${s.pants}"/>`);
  const shirt = s.extra === 'coat' ? '#f4f6f8' : s.shirt;
  parts.push(`<rect x="${f(x - bodyW / 2 - legW * 0.8)}" y="${f(neck + 3)}" width="${f(legW * 0.8)}" height="${f(bodyH * 0.8)}" rx="3" fill="${shirt}"/>`);
  parts.push(`<rect x="${f(x + bodyW / 2)}" y="${f(neck + 3)}" width="${f(legW * 0.8)}" height="${f(bodyH * 0.8)}" rx="3" fill="${shirt}"/>`);
  parts.push(`<rect x="${f(x - bodyW / 2)}" y="${f(neck + 1)}" width="${f(bodyW)}" height="${f(bodyH)}" rx="${f(bodyW * 0.25)}" fill="${shirt}"${s.extra === 'coat' ? ` stroke="#c9d1d9"` : ''}/>`);
  if (s.extra === 'coat') {
    parts.push(`<rect x="${f(x - bodyW * 0.18)}" y="${f(neck + 2)}" width="${f(bodyW * 0.36)}" height="${f(bodyH * 0.35)}" fill="${s.shirt}"/>`);
    parts.push(`<path d="M${f(x - bodyW * 0.3)} ${f(neck + 3)}Q${f(x - bodyW * 0.3)} ${f(neck + bodyH * 0.6)} ${f(x)} ${f(neck + bodyH * 0.6)}" fill="none" stroke="${INK}" stroke-width="1.6"/>`);
    parts.push(`<circle cx="${f(x)}" cy="${f(neck + bodyH * 0.6 + 2)}" r="2.4" fill="${INK}"/>`);
  }
  if (s.extra === 'tie') {
    parts.push(`<path d="M${f(x)} ${f(neck + 2)}l-3 4 3 ${f(bodyH * 0.45)} 3-${f(bodyH * 0.45)}z" fill="#b8333a"/>`);
  }
  if (s.extra === 'tag') parts.push(`<rect x="${f(x + bodyW * 0.05)}" y="${f(neck + bodyH * 0.2)}" width="${f(bodyW * 0.32)}" height="${f(bodyH * 0.16)}" rx="1.5" fill="#ffffff" stroke="${INK}" stroke-width="0.8"/>`);
  if (s.extra === 'book') parts.push(`<rect x="${f(x + bodyW / 2 - 2)}" y="${f(neck + bodyH * 0.45)}" width="${f(bodyW * 0.5)}" height="${f(bodyH * 0.38)}" rx="1.5" fill="#3d6fb6" stroke="${INK}" stroke-width="0.8"/>`);
  // head, hair, face
  // long hair falls on both sides of the face (not under the chin)
  if (s.hairStyle === 'long') parts.push(`<rect x="${f(x - r * 1.2)}" y="${f(headY - r * 0.95)}" width="${f(r * 2.4)}" height="${f(r * 1.85)}" rx="${f(r * 0.9)}" fill="${s.hair}"/>`);
  if (s.hairStyle === 'pigtails') {
    parts.push(`<circle cx="${f(x - r * 1.15)}" cy="${f(headY + r * 0.2)}" r="${f(r * 0.45)}" fill="${s.hair}"/>`);
    parts.push(`<circle cx="${f(x + r * 1.15)}" cy="${f(headY + r * 0.2)}" r="${f(r * 0.45)}" fill="${s.hair}"/>`);
  }
  if (s.hairStyle === 'bun') parts.push(`<circle cx="${f(x)}" cy="${f(headY - r * 1.05)}" r="${f(r * 0.45)}" fill="${s.hair}"/>`);
  parts.push(`<circle cx="${f(x)}" cy="${f(headY)}" r="${f(r)}" fill="${s.skin}"/>`);
  if (s.hairStyle !== 'none') parts.push(`<path d="M${f(x - r)} ${f(headY)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(headY)}Q${f(x)} ${f(headY - r * 0.45)} ${f(x - r)} ${f(headY)}z" fill="${s.hair}"/>`);
  if (s.extra === 'cap') parts.push(`<path d="M${f(x - r)} ${f(headY - r * 0.2)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(headY - r * 0.2)}h${f(r * 0.6)}z" fill="#e0703a"/>`);
  parts.push(`<circle cx="${f(x - r * 0.38)}" cy="${f(headY + r * 0.1)}" r="${f(Math.max(1, r * 0.11))}" fill="${INK}"/>`);
  parts.push(`<circle cx="${f(x + r * 0.38)}" cy="${f(headY + r * 0.1)}" r="${f(Math.max(1, r * 0.11))}" fill="${INK}"/>`);
  parts.push(`<path d="M${f(x - r * 0.35)} ${f(headY + r * 0.45)}Q${f(x)} ${f(headY + r * 0.7)} ${f(x + r * 0.35)} ${f(headY + r * 0.45)}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>`);
  if (s.extra === 'coat') parts.push(`<path d="M${f(x - bodyW * 0.3)} ${f(neck + 3)}Q${f(x + bodyW * 0.3)} ${f(neck + bodyH * 0.5)} ${f(x + bodyW * 0.3)} ${f(neck + 3)}" fill="none" stroke="${INK}" stroke-width="1.4"/>`);
  return parts.join('');
}

/** The addressee group on the right half. */
function addressees(a: ImperativeAddressee): string {
  switch (a) {
    case 'boy':
      return figure(190, 66, { skin: SKIN[0], shirt: '#4f9d69', pants: '#34507a', hair: '#7a4b2a', hairStyle: 'short', extra: 'cap' });
    case 'girl':
      return figure(190, 64, { skin: SKIN[1], shirt: '#e57a9a', pants: '#5b4a8a', hair: '#3a2a1e', hairStyle: 'pigtails' });
    case 'friend':
      return figure(192, 96, { skin: SKIN[2], shirt: '#f0a531', pants: '#3b4a60', hair: '#1f1a17', hairStyle: 'short' });
    case 'kids':
      return (
        figure(170, 60, { skin: SKIN[0], shirt: '#e57a9a', pants: '#5b4a8a', hair: '#c58b3a', hairStyle: 'pigtails' }) +
        figure(196, 66, { skin: SKIN[2], shirt: '#4f9d69', pants: '#34507a', hair: '#1f1a17', hairStyle: 'short' }) +
        figure(220, 56, { skin: SKIN[1], shirt: '#f0a531', pants: '#3b4a60', hair: '#7a4b2a', hairStyle: 'short' })
      );
    case 'friends':
      return (
        figure(178, 94, { skin: SKIN[1], shirt: '#f0a531', pants: '#3b4a60', hair: '#3a2a1e', hairStyle: 'long' }) +
        figure(212, 98, { skin: SKIN[0], shirt: '#4f9d69', pants: '#34507a', hair: '#7a4b2a', hairStyle: 'short' })
      );
    case 'woman':
      return figure(194, 100, { skin: SKIN[0], shirt: '#46557a', pants: '#2f3646', hair: '#5a3a24', hairStyle: 'bun', extra: 'tag' });
    case 'man':
      return figure(194, 104, { skin: SKIN[1], shirt: '#3e4a5e', pants: '#262c38', hair: '#8a8f99', hairStyle: 'short', extra: 'tie' });
    case 'doctor':
      return figure(194, 102, { skin: SKIN[2], shirt: '#7fb0d6', pants: '#2f3646', hair: '#1f1a17', hairStyle: 'long', extra: 'coat' });
    case 'teacher':
      return figure(194, 104, { skin: SKIN[0], shirt: '#8a5a44', pants: '#2f3646', hair: '#c9c9c9', hairStyle: 'short', extra: 'book' });
  }
}

/** The object, centred around x = 118 on the ground line. */
function objectSvg(o: SceneObject): string {
  switch (o) {
    case 'water':
      return `<path d="M108 118h20l-3 32h-14z" fill="#d8ecf7" stroke="${INK}" stroke-width="1.5"/><path d="M109.5 128h17l-2 21h-13z" fill="#6fb3e0"/>`;
    case 'phone':
      return `<rect x="108" y="116" width="20" height="34" rx="4" fill="${INK}"/><rect x="111" y="120" width="14" height="24" rx="1.5" fill="#8fd0f2"/>`;
    case 'room':
      return `<rect x="96" y="128" width="26" height="22" fill="#c7925a" stroke="${INK}" stroke-width="1.2"/><path d="M96 128l6-6h26l-6 6" fill="#e0b07a" stroke="${INK}" stroke-width="1.2"/><circle cx="132" cy="145" r="5" fill="#e05a5a"/><rect x="124" y="146" width="16" height="4" rx="2" fill="#5a8ad6" transform="rotate(-15 132 148)"/><path d="M88 150l8-6 6 6z" fill="#f0c43a"/>`;
    case 'cat':
      return `<ellipse cx="114" cy="140" rx="14" ry="9" fill="#e09a4a"/><circle cx="103" cy="129" r="7" fill="#e09a4a"/><path d="M97 126l1-8 5 5zM104 123l5-5 1 8z" fill="#e09a4a"/><path d="M128 138q8-6 6-14" fill="none" stroke="#e09a4a" stroke-width="3" stroke-linecap="round"/><circle cx="101" cy="128" r="1" fill="${INK}"/><circle cx="105" cy="128" r="1" fill="${INK}"/><path d="M122 150h22l-3-7h-16z" fill="#b8333a"/>`;
    case 'book':
      return `<rect x="104" y="124" width="28" height="22" rx="2" fill="#3d6fb6" stroke="${INK}" stroke-width="1.4"/><path d="M118 124v22" stroke="#ffffff" stroke-width="1.5"/><rect x="104" y="146" width="28" height="4" fill="#f4f1e8" stroke="${INK}" stroke-width="1"/>`;
    case 'door':
      return `<rect x="102" y="76" width="34" height="74" rx="2" fill="#a8693a" stroke="${INK}" stroke-width="1.5"/><rect x="107" y="82" width="24" height="26" rx="1.5" fill="#bd8050"/><rect x="107" y="114" width="24" height="30" rx="1.5" fill="#bd8050"/><circle cx="130" cy="114" r="2.4" fill="#f0c43a"/>`;
    case 'bread':
      return `<ellipse cx="118" cy="141" rx="20" ry="10" fill="#d9a35c" stroke="${INK}" stroke-width="1.3"/><path d="M106 136l4 6M115 134l4 6M124 134l4 6" stroke="#8a5a2a" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'tv':
      return `<rect x="96" y="104" width="44" height="30" rx="3" fill="${INK}"/><rect x="99.5" y="107.5" width="37" height="23" rx="1.5" fill="#7fc4e8"/><path d="M118 134v8M106 150l12-8 12 8" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case 'window':
      return `<rect x="98" y="62" width="40" height="44" rx="2" fill="#bfe3f5" stroke="${INK}" stroke-width="2"/><path d="M118 62v44M98 84h40" stroke="${INK}" stroke-width="2"/><rect x="94" y="106" width="48" height="4" rx="1" fill="#c9c9c9"/>`;
    case 'bike':
      return `<circle cx="102" cy="138" r="11" fill="none" stroke="${INK}" stroke-width="2.4"/><circle cx="136" cy="138" r="11" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="M102 138l12-16h16l6 16M114 122l6 16h-18M128 116h6" fill="none" stroke="#d64545" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    case 'chair':
      return `<path d="M106 102v48M106 126h26v24M106 126v-24" stroke="#8a5a2a" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="104" y="122" width="30" height="6" rx="2" fill="#a8693a"/>`;
    case 'food':
      return `<rect x="96" y="132" width="44" height="4" fill="#c9a27a"/><ellipse cx="118" cy="130" rx="18" ry="5" fill="#ffffff" stroke="${INK}" stroke-width="1.3"/><circle cx="112" cy="126" r="4" fill="#e05a5a"/><ellipse cx="122" cy="126" rx="6" ry="3.5" fill="#d9a35c"/><path d="M98 136v14M138 136v14" stroke="#8a6a4a" stroke-width="3"/>`;
    case 'none':
      return '';
  }
}

/**
 * The drawing of a scene: one <svg> element (viewBox 0 0 240 160), flat style like the emotion pictures. The speaker
 * on the left, an empty speech bubble towards the addressee(s), the object between them.
 */
export function sceneSvg(addressee: ImperativeAddressee, object: SceneObject): string {
  const speaker = figure(42, 100, { skin: SKIN[1], shirt: '#6a7a8c', pants: '#3a4252', hair: '#4a3426', hairStyle: 'short' });
  const bubble =
    `<path d="M62 22h52a10 10 0 0 1 10 10v14a10 10 0 0 1-10 10h-38l-10 9 2-9h-6a10 10 0 0 1-10-10v-14a10 10 0 0 1 10-10z" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>` +
    `<circle cx="78" cy="39" r="3" fill="${INK}"/><circle cx="90" cy="39" r="3" fill="${INK}"/><circle cx="102" cy="39" r="3" fill="${INK}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">` +
    `<rect width="240" height="160" rx="12" fill="#f6f1e7"/>` +
    `<rect y="${GROUND}" width="240" height="${160 - GROUND}" fill="#e3d6bf"/>` +
    objectSvg(object) +
    speaker +
    addressees(addressee) +
    bubble +
    `</svg>`
  );
}
