// Grammar domain types (no zod, no I/O). Shared by the server and both surfaces through the API DTOs.
import type { GRAMMAR_EXERCISE_KINDS } from './kinds';

/** One kind of exercise; the list itself is GRAMMAR_EXERCISE_KINDS (kinds.ts). */
export type GrammarExerciseKind = (typeof GRAMMAR_EXERCISE_KINDS)[number];

/** The two registers of «Години»: the everyday one (halb, Viertel, vor/nach) and the 24-hour one (zwanzig Uhr vierzig). */
export type ClockVariant = 'informal' | 'official';
/** The part of the day an informal time belongs to (dayPartOf): the 12-hour reading plus it gives the 24-hour time. */
export type DayPart = 'nachts' | 'morgens' | 'vormittags' | 'mittags' | 'nachmittags' | 'abends';
/**
 * How checkItem normalises an answer: 'form' = checkForm (the old kinds), 'sentence' = a whole German sentence
 * (punctuation and commas do not count), 'clock-words' = a time in words, 'clock-digits' = a time in digits.
 */
export type ItemCheckMode = 'form' | 'sentence' | 'clock-words' | 'clock-digits';

/** A known wrong (or accepted-with-a-note) answer of an item, with its targeted feedback. */
export interface ItemTrap {
  /** the answer as the learner would type it; compared after the item's normaliser */
  text: string;
  /** Ukrainian line: why it is wrong (or, with accept, the note) */
  why: string;
  otherForm?: OtherForm;
  /** true: the answer is right (regional form), the why is shown as a note */
  accept?: true;
}

/** A variant (режим) of a module, e.g. «Розмовний» / «Офіційний» of «Години». */
export interface GrammarVariantDef {
  id: string;
  label: string;
  emoji: string;
  /** a short example of the variant, e.g. «Viertel vor zwölf» */
  description: string;
}

/** One verb of a topic's conjugation table: the infinitive, the Ukrainian gloss, the forms by pronoun index. */
export interface GrammarVerbRow {
  /** infinitive */
  inf: string;
  /** Ukrainian gloss */
  uk: string;
  /** Präsens forms, index = p (0..6) */
  forms: readonly string[];
  /** Ukrainian translation of «pronoun + form», index = p (0..6): «я хочу», «ви хотіли б» (see formTranslationOf) */
  formUk: readonly string[];
  /** Ukrainian «Чому» line of the verb, shown on the items of the verb that have no own explanation */
  why: string;
}

/** One sentence of the «Речення» exercise, as the content file keeps it. */
export interface GrammarSentenceRow {
  /** infinitive of the verb to conjugate */
  verb: string;
  /** pronoun index 0..6 */
  p: number;
  /** German sentence with a single gap "___" in place of the conjugated verb */
  de: string;
  /** Ukrainian translation */
  uk: string;
  /** disambiguation hint for sie/Sie, e.g. "sie — вона" */
  hint?: string;
}

/** One sentence of the «Контекст» exercise: the Ukrainian context the learner matches to a verb. */
export interface GrammarContextRow {
  verb: string;
  p: number;
  /** Ukrainian sentence: the context the learner must match to a verb */
  uk: string;
  /** German frame with a single gap "___" */
  de: string;
  /** other infinitives whose form for the same p is also correct */
  accept: readonly string[];
  /** Ukrainian «Чому» line, at most 90 characters */
  why: string;
}

/** One sentence of a topic without a paradigm (the lexicon topics): the word to type, the German sentence with the gap. */
export interface WordSentenceRow {
  /** lexicon word the sentence is about, e.g. "nervös" */
  word: string;
  /** German sentence with a single gap "___" */
  de: string;
  /** the word the gap takes (the lexicon word itself, or the one that belongs to it, e.g. "Durst" for "Durst haben") */
  answer: string;
  /** Ukrainian translation */
  uk: string;
}

/** One picture of the «Картинки» exercise: a drawing of a word, shown as an SVG. */
export interface PictureRow {
  /** lexicon word the picture shows */
  word: string;
  /** Ukrainian translation of the word, shown behind the hint */
  uk: string;
  /** what the drawing shows, in Ukrainian; never contains the word */
  alt: string;
  /** an emoji that stands for the picture in the bot (text only) */
  emoji: string;
  /** the drawing: one <svg> element with a viewBox, no scripts, no external references */
  svg: string;
  /** other words accepted for the picture, e.g. "Durst haben" for "Durst" */
  alternatives: readonly string[];
}

/** One word of the lexicon of a topic without a paradigm: the German word and the «Чому» line of its items. */
export interface LexiconRow {
  word: string;
  /** Ukrainian «Чому» line, at most 90 characters */
  why: string;
}

/** One expected answer: the form of `verb` for pronoun index `p` (0..6), or the word of a lexicon item (p = 0). */
export interface GrammarExpectation {
  verb: string;
  p: number;
  /** other infinitives whose form for the same p is also correct */
  accept?: readonly string[];
  /** every accepted answer, the expected one first; when given, it is the whole list checkForm compares with */
  answers?: readonly string[];
}

interface ItemBase {
  /** stable id, e.g. "mv-s-017" */
  id: string;
  exercise: GrammarExerciseKind;
  verb: string;
  p: number;
  /** "<verb>:<p>", the key of a form; weak forms are computed by it */
  formKey: string;
  /** Ukrainian «Чому» line */
  why: string;
  /** the expected answer: the form (paradigm topics) or the word (lexicon topics) */
  answer: string;
  /** other answers accepted for the item: the forms of the accepted verbs, the other words of a picture */
  alternatives: readonly string[];
  /** the module variant the item belongs to; undefined = every variant */
  variant?: string;
  /** the card an item is a cell of (three-forms: the verb, note: the note index); rounds keep a card together */
  group?: string;
  /** the normaliser of checkItem; undefined = 'form' (checkForm, the old kinds) */
  check?: ItemCheckMode;
  /** known wrong answers with targeted feedback; checked after the accepted answers */
  traps?: readonly ItemTrap[];
}

export interface SentenceItem extends ItemBase {
  exercise: 'sentences';
  /** German sentence with the gap "___" */
  de: string;
  uk: string;
  hint: string | null;
}

export interface ContextItem extends ItemBase {
  exercise: 'context';
  uk: string;
  /** German frame with the gap "___" */
  de: string;
  accept: readonly string[];
}

/** One cell of the table exercise. */
export interface TableItem extends ItemBase {
  exercise: 'table';
}

/** One form asked as "pronoun + verb", e.g. "du · müssen". */
export interface FormItem extends ItemBase {
  exercise: 'forms';
}

/** One picture of the «Картинки» exercise: the drawing and its Ukrainian translation, which is the hint. */
export interface PictureItem extends ItemBase {
  exercise: 'pictures';
  /** Ukrainian translation of the word (behind the hint) */
  uk: string;
  /** what the drawing shows, in Ukrainian */
  alt: string;
  /** the emoji of the picture (the bot shows it as text) */
  emoji: string;
  /** the drawing, one <svg> element */
  svg: string;
}

/** The time of a «Години» item, in its variant: `verb` is the pattern key (clock/patterns.ts), p = 0. */
interface ClockBase extends ItemBase {
  variant: ClockVariant;
  /** hour 0..23 */
  h: number;
  /** minute 0..59 */
  m: number;
}

/** «Годинник»: the dial shows the time, the learner writes it in words. */
export interface ClockFaceItem extends ClockBase {
  exercise: 'clock-face';
  dayPart: DayPart;
}

/** «Постав годинник»: a sentence with the time in words, the learner writes it in digits. */
export interface SetClockItem extends ClockBase {
  exercise: 'set-clock';
  /** the sentence with the phrase, e.g. «Der Bus kommt um halb neun.» */
  de: string;
  /** the tag shown with the sentence; null = none (both 12-hour readings are right) */
  dayPart: DayPart | null;
}

/** «Офіційно ↔ розмовно»: the time in one register, the learner writes it in the other (`variant` = the target). */
export interface RegisterItem extends ClockBase {
  exercise: 'register';
  /** the given sentence, e.g. «Es ist zwanzig Uhr vierzig.» */
  given: string;
  dayPart: DayPart | null;
}

/** «Розклад»: a question about a document (CLOCK_TIMETABLES[doc]), answered with the time of one row in words. */
export interface TimetableItem extends ClockBase {
  exercise: 'timetable';
  doc: number;
  row: number;
  question: string;
  /** the sentence with the gap «___» the time goes in */
  gap: string;
}

/** One line of a dialogue: the speaker emoji and the German line. */
export interface DialogueLine {
  who: string;
  de: string;
}

/** «Діалог з пасткою»: a dialogue mentions several times, the learner writes the final one in words. */
export interface DialogueItem extends ClockBase {
  exercise: 'dialogue';
  dialogue: number;
  lines: readonly DialogueLine[];
  question: string;
  /** index of the line that decides the answer */
  decisive: number;
  /** the other times of the dialogue, 'HH:MM' */
  distractors: readonly string[];
}

/** 0 du, 1 ihr, 2 Sie: the pronoun index of the imperative paradigm. */
export type ImperativePerson = 0 | 1 | 2;
/** Who the command is said to: decides the person (ADDRESSEE_META). */
export type ImperativeAddressee = 'boy' | 'girl' | 'friend' | 'kids' | 'friends' | 'woman' | 'man' | 'doctor' | 'teacher';
/** The object drawn in a scene, between the speaker and the addressee. */
export type SceneObject = 'water' | 'phone' | 'room' | 'cat' | 'book' | 'door' | 'bread' | 'tv' | 'window' | 'bike' | 'chair' | 'food' | 'none';

/** «Хто перед тобою?»: a drawn scene and a Ukrainian command, the learner says it in German to that addressee. */
export interface SceneItem extends ItemBase {
  exercise: 'scene';
  addressee: ImperativeAddressee;
  /** Ukrainian addressee with a detail, e.g. «Максу (8 років)» */
  label: string;
  emoji: string;
  /** the Ukrainian command */
  uk: string;
  /** the drawing, one <svg> element */
  svg: string;
  /** what the drawing shows, in Ukrainian; no German */
  alt: string;
}

/** «Скажи як наказ»: a Präsens statement, the learner turns it into a command. */
export interface TransformItem extends ItemBase {
  exercise: 'transform';
  statement: string;
  /** the particle to put in (mal, doch, bitte), or null */
  particle: string | null;
  /** the topic's own task line («Виправ помилку»); undefined = GRAMMAR_COPY.transformAsk */
  ask?: string;
  /** the Ukrainian translation of the sentence, behind the hint */
  uk?: string;
}

/** «Три форми»: one cell (du, ihr or Sie) of a verb's card; the round asks the cells of a card in order. */
export interface ThreeFormsItem extends ItemBase {
  exercise: 'three-forms';
  group: string;
  /** the cue of the card, e.g. «sehen · mal» */
  cue: string;
  /** the Ukrainian meaning of the cue */
  uk: string;
}

/** «Записка»: one gap of a note; the greeting decides the person. */
export interface NoteItem extends ItemBase {
  exercise: 'note';
  group: string;
  /** index into IMPERATIVE_NOTES */
  note: number;
  /** index of the gap in the note */
  gap: number;
  infinitive: string;
}

/** «Збери наказ»: the words of a command in a shuffled order. */
export interface WordOrderItem extends ItemBase {
  exercise: 'word-order';
  tiles: readonly string[];
  uk: string;
}

/** «Три відмінки» / «Пара»: one gap of a card of sentences that differ in one thing; the round asks the lines in order. */
export interface ContrastItem extends ItemBase {
  exercise: 'contrast';
  group: string;
  /** the noun of the card, with its article: «der Tisch» */
  cue: string;
  /** German sentence with the gap «___» */
  de: string;
  uk: string;
  /** the question the line answers (Wer? Wen? Wem? Wohin? Wo?); shown once the line is answered, it is the point of the card */
  label: string;
}

/** «Картинка»: the drawing decides the preposition, the verb of the sentence decides the case. */
export interface PlaceItem extends ItemBase {
  exercise: 'place';
  /** German sentence with the gap «___», e.g. «Die Katze springt ___.» */
  de: string;
  /** the landmark with its article, e.g. «der Tisch» */
  noun: string;
  uk: string;
  /** what the drawing shows, in Ukrainian */
  alt: string;
  /** the drawing, one <svg> element */
  svg: string;
}

export type GrammarItem =
  | SentenceItem | ContextItem | TableItem | FormItem | PictureItem
  | ClockFaceItem | SetClockItem | RegisterItem | TimetableItem | DialogueItem
  | SceneItem | TransformItem | ThreeFormsItem | NoteItem | WordOrderItem
  | ContrastItem | PlaceItem;

// ── content rows of «Години» (content/clock.ts) ──

export type TimetableKind = 'fahrplan' | 'oeffnungszeiten' | 'kino' | 'arzt' | 'kurs';

export interface ClockTimetable {
  kind: TimetableKind;
  /** the heading printed on the document, German, e.g. 'Köln Hbf — Abfahrt' */
  title: string;
  /** column headers, German, e.g. ['Abfahrt', 'Zug', 'nach', 'Gleis'] */
  columns: readonly string[];
  /** cells as printed; every time is 'HH:MM' (two-digit hour) or a range 'HH:MM–HH:MM' (en dash) */
  rows: readonly (readonly string[])[];
  questions: readonly TimetableQuestion[];
}

export interface TimetableQuestion {
  /** index into rows: the row the answer is in */
  row: number;
  /** the answer, 24-hour 'HH:MM'; must appear literally in that row (alone or as one end of a range) */
  time: string;
  /** the question in German, e.g. 'Wann fährt der ICE nach Hamburg ab?' */
  ask: string;
  /** German sentence with exactly one '___' where the time phrase goes; informal null = the question is official only */
  gap: { official: string; informal: string | null };
  /** Ukrainian, at most 90 characters: where in the document the answer is */
  why: string;
}

export interface ClockDialogue {
  /** the register the dialogue is written in and the answer is typed in */
  variant: ClockVariant;
  /** 3–5 lines; who = one speaker emoji per person */
  lines: readonly DialogueLine[];
  /** the question in German, e.g. 'Wann treffen sie sich?' */
  question: string;
  /** the final answer as 24-hour 'HH:MM' */
  time: string;
  /** index of the line that decides the answer */
  decisive: number;
  /** the OTHER times mentioned in the dialogue (the traps), as 24-hour 'HH:MM'; never equal to time */
  distractors: readonly string[];
  /** Ukrainian, at most 90 characters: why this time */
  why: string;
}

// ── content rows of «Імператив» (content/imperative.ts) ──

export interface ImperativeVerbRow {
  /** 'nehmen', 'aufräumen' */
  inf: string;
  /** short Ukrainian gloss */
  uk: string;
  /** lower-case, WITHOUT the separable prefix: ['nimm', 'nehmt', 'nehmen Sie'] */
  forms: readonly [string, string, string];
  /** other accepted du forms (optional -e of regular verbs): ['räume']; [] for e→i verbs and sein */
  duAlt: readonly string[];
  /** 'auf', 'an', 'fern', 'rein'; null if not separable */
  prefix: string | null;
  /** Präsens du form without prefix: 'nimmst', 'räumst', 'bist' */
  presentDu: string;
  /** Ukrainian: ['візьми', 'візьміть (ви, діти)', 'візьміть (ввічливо)'] */
  formUk: readonly [string, string, string];
  /** the «Три форми» card: frame like '{V} mal!' and its Ukrainian meaning */
  cue: { frame: string; uk: string };
  /** typical WRONG slot forms with a Ukrainian why (≤ 90 chars) */
  traps: readonly { p: ImperativePerson; form: string; why: string }[];
  /** Ukrainian rule of the verb, ≤ 90 chars */
  why: string;
}

export interface ImperativeSceneRow {
  verb: string;
  p: ImperativePerson;
  addressee: ImperativeAddressee;
  /** Ukrainian addressee in the dative with a detail, e.g. 'Максу (8 років)' */
  label: string;
  object: SceneObject;
  /** the Ukrainian command as said in the scene */
  uk: string;
  frame: string;
  also: readonly string[];
}

export interface ImperativeStatementRow {
  verb: string;
  p: ImperativePerson;
  /** German Präsens sentence with the subject pronoun, e.g. 'Du nimmst das Wasser.' */
  statement: string;
  /** 'mal' | 'doch' | 'bitte' to insert, or null; when set, the frame contains it */
  particle: string | null;
  frame: string;
  also: readonly string[];
}

export interface ImperativeNoteRow {
  p: ImperativePerson;
  greeting: string;
  /** the note text with gaps: '[inf]' = one gap for that verb; '[/]' = where the prefix of the preceding separable verb goes */
  body: string;
  signature: string;
}

export interface ImperativeWordOrderRow {
  verb: string;
  p: ImperativePerson;
  frame: string;
  /** Ukrainian meaning */
  uk: string;
  also: readonly string[];
}

// ── content rows of «Прийменники» and «Порівняння» (content/prepositions.ts, content/comparison.ts) ──

/** A known wrong answer of a content row and the Ukrainian why (≤ 90 chars). */
export interface RowTrap {
  text: string;
  why: string;
}

/** One gap of a sentence: the German sentence with a single «___», the answer and the other accepted answers. */
export interface GapRow {
  /** German sentence with exactly one «___» */
  de: string;
  answer: string;
  /** other accepted answers (e.g. «zum» for «zu dem»); [] when none */
  also: readonly string[];
  /** Ukrainian translation of the whole sentence */
  uk: string;
  /** Ukrainian «Чому» line, ≤ 90 chars */
  why: string;
  traps: readonly RowTrap[];
}

/** «Артикль»: the gap takes the article (or the contraction) after the preposition. */
export interface PrepArticleRow extends GapRow {
  /** the preposition the row is about, e.g. 'mit'; the weak-form key */
  prep: string;
  /** the noun with its nominative article, shown as the hint: 'der Freund' */
  noun: string;
}

/** «Прийменник»: the Ukrainian sentence decides the preposition (or the contraction) that takes the gap. */
export interface PrepPickRow extends GapRow {
  prep: string;
}

/** «Виправ помилку»: a sentence with one mistake; the answer is the whole corrected sentence. */
export interface FixRow {
  /** the preposition (prepositions) or the adjective (comparison) the mistake is about; the weak-form key */
  key: string;
  /** comparison only: 0 = Komparativ, 1 = Superlativ; prepositions: 0 */
  p: number;
  /** the German sentence with exactly one mistake */
  wrong: string;
  /** the corrected sentence */
  right: string;
  /** other accepted corrected sentences; [] when none */
  also: readonly string[];
  uk: string;
  why: string;
}

/** One adjective of «Порівняння»: the «Три форми» card (Komparativ, Superlativ). */
export interface AdjectiveRow {
  /** the positive, e.g. 'alt' */
  adj: string;
  uk: string;
  /** 'älter' */
  komparativ: string;
  /** with «am»: 'am ältesten' */
  superlativ: string;
  /** Ukrainian rule of the adjective, ≤ 90 chars */
  why: string;
  /** typical wrong forms: p 0 = Komparativ, 1 = Superlativ */
  traps: readonly { p: 0 | 1; text: string; why: string }[];
}

/** «Порівняй» (German cue in brackets) or «Переклади» (the Ukrainian sentence is the cue): one comparison form in a gap. */
export interface ComparisonGapRow extends GapRow {
  adj: string;
  /** 0 = Komparativ, 1 = Superlativ */
  p: 0 | 1;
}

// ── content rows of «Відмінки» (content/cases.ts) ──

export type GermanCase = 'nom' | 'akk' | 'dat';
export type GermanGender = 'm' | 'f' | 'n' | 'pl';
/** A column of the table: 0 der/die/das, 1 ein/eine, 2 kein/keine, 3 mein/meine. */
export type Determiner = 0 | 1 | 2 | 3;

/** One article gap: case, gender and determiner give the answer (articleOf), so a row cannot disagree with the table. */
export interface CaseGap {
  c: GermanCase;
  g: GermanGender;
  d: Determiner;
  /** the noun in the Nominativ, without its article, e.g. 'Bruder'; the prompt shows it with the determiner: «ein Bruder» */
  noun: string;
}

/** «Артикль»: one gap in a sentence; the verb or the role decides the case. */
export interface CaseSentenceRow extends CaseGap {
  /** German sentence with exactly one «___» */
  de: string;
  uk: string;
  /** Ukrainian «Чому» line, ≤ 90 chars: what decides the case */
  why: string;
}

export interface CaseTrioLine {
  /** German sentence with exactly one «___» */
  de: string;
  uk: string;
  /** Ukrainian «Чому» line, ≤ 90 chars */
  why: string;
}

/** «Три відмінки»: one noun with one determiner in its three roles: who, whom, to whom. */
export interface CaseTrioRow {
  g: GermanGender;
  d: Determiner;
  noun: string;
  nom: CaseTrioLine;
  akk: CaseTrioLine;
  dat: CaseTrioLine;
}

/** «Кому що?»: one sentence with two gaps in two different cases; the answer is both articles, in sentence order. */
export interface CaseDoubleRow {
  /** German sentence with exactly two «___» */
  de: string;
  first: CaseGap;
  second: CaseGap;
  uk: string;
  /** Ukrainian «Чому» line, ≤ 90 chars */
  why: string;
}

// ── content rows of «Wo чи Wohin?» (content/two-way.ts, content/two-way-scenes.ts) ──

/** The nine Wechselpräpositionen. */
export type TwoWayPrep = 'an' | 'auf' | 'hinter' | 'in' | 'neben' | 'über' | 'unter' | 'vor' | 'zwischen';
/** What moves or stands in a drawing. */
export type PlaceMover = 'cat' | 'ball' | 'book' | 'lamp' | 'pendant' | 'picture' | 'bag';
/** What a drawing is about: its noun is the answer of the item (PLACE_LANDMARKS). */
export type PlaceLandmark = 'table' | 'sofa' | 'bed' | 'box' | 'bench' | 'wardrobe' | 'door' | 'shelf' | 'wall' | 'window' | 'chairs';

/** One side of a scene: the sentence with its gap, the verb that decides the case, the Ukrainian translation. */
export interface PlaceSide {
  /** German sentence with exactly one «___», where the place goes */
  de: string;
  /** the verb of the sentence as the «Чому» line names it */
  verb: string;
  uk: string;
}

/** One drawing of «Картинка»: the same place twice, standing there (Wo?) and moving there (Wohin?, the drawing has an arrow). */
export interface PlaceSceneRow {
  mover: PlaceMover;
  prep: TwoWayPrep;
  landmark: PlaceLandmark;
  stay: PlaceSide;
  move: PlaceSide;
}

/** One line of a «Пара» card: the gap takes the article, or the preposition with the article («im», «an die»). */
export interface TwoWayLine extends GapRow {
  /** true: the line is about a direction (Wohin?, Akkusativ); false: about a place (Wo?, Dativ) */
  wohin: boolean;
}

/** «Пара»: two sentences with one noun and one preposition; one is a place, the other a direction, in any order. */
export interface TwoWayPairRow {
  prep: TwoWayPrep;
  /** the noun with its Nominativ article, e.g. 'der Tisch' */
  noun: string;
  lines: readonly [TwoWayLine, TwoWayLine];
}

/** «liegen чи legen?»: the Ukrainian sentence decides the verb; the two gaps take the verb form and the article. */
export interface TwoWayVerbRow {
  prep: TwoWayPrep;
  wohin: boolean;
  /** the infinitive the sentence needs */
  verb: string;
  /** German sentence with exactly two «___» */
  de: string;
  /** both gaps, in sentence order, e.g. 'lege den' */
  answer: string;
  /** other accepted answers, e.g. ['stelle ins'] for 'stelle in das'; [] when none */
  also: readonly string[];
  uk: string;
  why: string;
  traps: readonly RowTrap[];
}

/** A wrong tile of «Збери речення»: it stands for one word of the sentence, and the why says what it would mean. */
export interface OrderDistractor {
  tile: string;
  /** the word of the sentence it competes with */
  replaces: string;
  why: string;
}

/** «Збери речення»: the tiles of the sentence and the wrong tiles that compete with its article or verb. */
export interface TwoWayOrderRow {
  prep: TwoWayPrep;
  wohin: boolean;
  /** the whole sentence; its words are the tiles */
  sentence: string;
  /** other accepted word orders; [] when none */
  also: readonly string[];
  distractors: readonly OrderDistractor[];
  uk: string;
  why: string;
}

/** «Мікс»: any preposition of the three groups; p 1 = Akkusativ, p 0 = Dativ (the weak-form key is '<prep>:<p>'). */
export interface TwoWayMixRow extends GapRow {
  prep: string;
  p: 0 | 1;
  /** the cue in brackets after the sentence: 'der Bus', or 'in + das Kino' when the gap takes the preposition too */
  noun: string;
}

export interface GrammarExerciseDef {
  kind: GrammarExerciseKind;
  title: string;
  description: string;
  /** the emoji of the bot button when the topic names the exercise itself; undefined = the kind's own button */
  emoji?: string;
}

/** Where a module word sits in the list: the verbs, the modal phrases and contrasts, a few common words. */
export type ModuleWordGroup = 'verbs' | 'phrases' | 'words';

/**
 * A module word for the user's own cards. 'available': the user has no card for it; 'added': the card exists and is
 * new or learning; 'learned': the card has reached the learned box (see cardStage).
 */
export type ModuleWordStatus = 'available' | 'added' | 'learned';

/** A word of a module: the German side and the Ukrainian side are copied into the user's cards as they are. */
export interface ModuleWord {
  /** stable id, e.g. "mv-w-000" */
  id: string;
  de: string;
  uk: string;
  group: ModuleWordGroup;
  /** Ukrainian hint for the learner, not a card side; null when there is none */
  note: string | null;
}

/**
 * A word that was split into one word per meaning: `first` keeps the id of the old word, `rest` are the other meanings
 * (same German side, in list order). `legacyUk` is the Ukrainian side the old word had: the cards still carrying it are
 * renamed to `first.uk` by the startup reconcile.
 */
export interface ModuleWordSplit {
  legacyUk: string;
  first: ModuleWord;
  rest: readonly ModuleWord[];
}

export interface GrammarTopic {
  id: string;
  /** the module's variants (режим), first = default; empty = the module has none */
  variants: readonly GrammarVariantDef[];
  /** the weak-form label and its example for (verb, p): «dürfen · ihr» / «halb · пів на наступну» */
  describeForm(verb: string, p: number): { pronoun: string; label: string; form: string };
  /** true when the API sends the 7-column reference table */
  reference: boolean;
  /** learning module number shown as «Модуль N» */
  number: number;
  title: string;
  subtitle: string;
  exercises: readonly GrammarExerciseDef[];
  /** true when the topic has a paradigm (verbs with forms): the table, the forms, the reference; false for a lexicon */
  paradigm: boolean;
  /** the exercise the «Повторити слабкі» round works in: the topic's choice, or 'forms' when it has it, else 'sentences' */
  weakExercise: GrammarExerciseKind;
  /** conjugation table, index = verb index; pronounLabels index = p. Empty for a topic without a paradigm */
  verbs: readonly GrammarVerbRow[];
  pronounLabels: readonly string[];
  items: readonly GrammarItem[];
  /** the vocabulary of the module, in list order */
  words: readonly ModuleWord[];
  /** the headings of the word groups of this module («Дієслова» / «Вирази» / «Слова») */
  wordGroupLabels: Readonly<Record<ModuleWordGroup, string>>;
}

/** Why an answer was judged wrong beyond a plain mismatch. */
export type OtherForm = { kind: 'person'; p: number[] } | { kind: 'verb'; verb: string } | { kind: 'prefix'; prefix: string };

export interface FormCheckResult {
  verdict: 'correct' | 'wrong';
  /** true iff correct only after ä/ae, ö/oe, ü/ue, ß/ss folding */
  transliterated: boolean;
  otherForm?: OtherForm;
}

export interface FormAttempt {
  formKey: string;
  /** wrong or revealed */
  wrong: boolean;
  askedAt: number;
}

export interface WeakForm {
  formKey: string;
  verb: string;
  p: number;
  /** all first attempts of the form */
  attempts: number;
  /** wrong answers among the last GRAMMAR_WEAK_WINDOW attempts */
  wrong: number;
  /** size of that window */
  windowSize: number;
  lastWrong: boolean;
}

/**
 * What a round is made of (see buildRound):
 * - 'continue': the items not answered yet in the exercise (all of them, up to GRAMMAR_ROUND_SIZE); when every item
 *   has been seen, the least recently answered ones («Пройти ще раз»);
 * - 'mistakes': the items of the exercise whose last answer was wrong («Повторити помилки»);
 * - 'weak': the items of the weak forms of the whole module («Повторити слабкі»).
 */
export type GrammarRoundMode = 'continue' | 'mistakes' | 'weak';

/** Round state: plain data, serialisable as is (the server stores it as JSON). */
export interface GrammarRound {
  topic: string;
  exercise: GrammarExerciseKind;
  mode: GrammarRoundMode;
  /** number of items the round started with */
  total: number;
  /** item ids still to answer; queue[0] is the current item */
  queue: string[];
  /** first attempt per answered item: true = correct */
  firstResults: Record<string, boolean>;
  /** re-queues per item in this round */
  requeues: Record<string, number>;
  /** the module variant the round was built for; absent in rounds stored before it existed (= null) */
  variant?: string | null;
}

export interface RoundCounters {
  total: number;
  answered: number;
  correct: number;
  wrong: number;
}
