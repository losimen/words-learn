// Imperative content (topic "imperative"): the verb table (du / ihr / Sie) and the sentences of the five exercises.
// Answers and the wrong-answer feedback are built by grammar/imperative from the frames ('{V}' = the verb slot).
// Ids are positional: do not reorder or delete entries, only append.
import type { ImperativeNoteRow, ImperativeSceneRow, ImperativeStatementRow, ImperativeVerbRow, ImperativeWordOrderRow } from '../types';

export const IMPERATIVE_PRONOUN_LABELS = ['du', 'ihr', 'Sie'] as const;

// 20 verbs in this order: the e→i/e→ie verbs, the a→ä verbs, the -t stems, the regular verbs, the separable verbs.
export const IMPERATIVE_VERBS: readonly ImperativeVerbRow[] = [
  {
    inf: 'sehen', uk: 'дивитися, глянути', forms: ['sieh', 'seht', 'sehen Sie'], duAlt: [], prefix: null, presentDu: 'siehst',
    formUk: ['глянь', 'гляньте (ви, діти)', 'гляньте (ввічливо)'], cue: { frame: '{V} mal!', uk: 'глянь(те)' },
    traps: [
      { p: 0, form: 'siehe', why: 'Без -e: Sieh! e→ie лишається' },
      { p: 1, form: 'sieht', why: 'ihr seht → Seht!, не sieht (це він чи вона)' },
    ],
    why: 'e→ie лише для du: du siehst → Sieh! Інші як звичайно: Seht! Sehen Sie!',
  },
  {
    inf: 'nehmen', uk: 'брати, взяти', forms: ['nimm', 'nehmt', 'nehmen Sie'], duAlt: [], prefix: null, presentDu: 'nimmst',
    formUk: ['візьми', 'візьміть (ви, діти)', 'візьміть (ввічливо)'], cue: { frame: '{V} das Wasser!', uk: 'візьми(іть) воду' },
    traps: [
      { p: 0, form: 'nehm', why: 'e→i лишається: du nimmst → Nimm!' },
      { p: 0, form: 'nimme', why: 'Без -e: Nimm!' },
    ],
    why: 'e→i лише для du: du nimmst → Nimm! Інші як звичайно: Nehmt! Nehmen Sie!',
  },
  {
    inf: 'geben', uk: 'давати, дати', forms: ['gib', 'gebt', 'geben Sie'], duAlt: [], prefix: null, presentDu: 'gibst',
    formUk: ['дай', 'дайте (ви, діти)', 'дайте (ввічливо)'], cue: { frame: '{V} mir Wasser!', uk: 'дай(те) мені воду' },
    traps: [
      { p: 0, form: 'gibe', why: 'Без -e: Gib! e→i лишається' },
      { p: 1, form: 'gibt', why: 'ihr gebt → Gebt!, не gibt (це він чи вона)' },
    ],
    why: 'e→i лише для du: du gibst → Gib! Ihr gebt → Gebt! Ввічливо: Geben Sie!',
  },
  {
    inf: 'essen', uk: 'їсти', forms: ['iss', 'esst', 'essen Sie'], duAlt: [], prefix: null, presentDu: 'isst',
    formUk: ['їж', 'їжте (ви, діти)', 'їжте (ввічливо)'], cue: { frame: '{V} das Brot!', uk: 'їж(те) хліб' },
    traps: [
      { p: 0, form: 'esse', why: 'Без -e: Iss! e→i лишається' },
      { p: 1, form: 'isst', why: 'ihr esst → Esst!, не isst (це він чи вона)' },
    ],
    why: 'e→i лише для du: du isst → Iss! Ihr esst → Esst! Ввічливо: Essen Sie!',
  },
  {
    inf: 'lesen', uk: 'читати', forms: ['lies', 'lest', 'lesen Sie'], duAlt: [], prefix: null, presentDu: 'liest',
    formUk: ['читай', 'читайте (ви, діти)', 'читайте (ввічливо)'], cue: { frame: '{V} das Buch!', uk: 'читай(те) книжку' },
    traps: [
      { p: 0, form: 'lese', why: 'Без -e: Lies! e→ie лишається' },
      { p: 1, form: 'liest', why: 'ihr lest → Lest!, не liest (це він чи вона)' },
    ],
    why: 'e→ie лише для du: du liest → Lies! Ihr lest → Lest! Ввічливо: Lesen Sie!',
  },
  {
    inf: 'sprechen', uk: 'говорити', forms: ['sprich', 'sprecht', 'sprechen Sie'], duAlt: [], prefix: null, presentDu: 'sprichst',
    formUk: ['говори', 'говоріть (ви, діти)', 'говоріть (ввічливо)'], cue: { frame: '{V} laut!', uk: 'говори(іть) голосно' },
    traps: [
      { p: 0, form: 'sprech', why: 'e→i лишається: du sprichst → Sprich!' },
      { p: 1, form: 'sprich', why: 'ihr sprecht → Sprecht!, не Sprich (це du)' },
    ],
    why: 'e→i лише для du: Sprich! Ihr sprecht → Sprecht! Ввічливо: Sprechen Sie!',
  },
  {
    inf: 'fahren', uk: 'їхати', forms: ['fahr', 'fahrt', 'fahren Sie'], duAlt: ['fahre'], prefix: null, presentDu: 'fährst',
    formUk: ['їдь', 'їдьте (ви, діти)', 'їдьте (ввічливо)'], cue: { frame: '{V} langsam!', uk: 'їдь(те) повільно' },
    traps: [
      { p: 0, form: 'fähr', why: 'Умлаута в наказі немає: du fährst, але Fahr!' },
      { p: 1, form: 'fährt', why: 'Умлаута немає і тут: ihr fahrt → Fahrt!' },
    ],
    why: 'a→ä лише в du fährst; у наказі без умлаута: Fahr! Fahrt! Fahren Sie!',
  },
  {
    inf: 'laufen', uk: 'бігти, ходити', forms: ['lauf', 'lauft', 'laufen Sie'], duAlt: ['laufe'], prefix: null, presentDu: 'läufst',
    formUk: ['біжи', 'біжіть (ви, діти)', 'біжіть (ввічливо)'], cue: { frame: '{V} schnell!', uk: 'біжи(іть) швидко' },
    traps: [
      { p: 0, form: 'läuf', why: 'Умлаута в наказі немає: du läufst, але Lauf!' },
      { p: 1, form: 'läuft', why: 'ihr lauft → Lauft!, не läuft (це він чи вона)' },
    ],
    why: 'au→äu лише в du läufst; у наказі умлаута немає: Lauf! Lauft! Laufen Sie!',
  },
  {
    inf: 'schlafen', uk: 'спати', forms: ['schlaf', 'schlaft', 'schlafen Sie'], duAlt: ['schlafe'], prefix: null, presentDu: 'schläfst',
    formUk: ['спи', 'спіть (ви, діти)', 'спіть (ввічливо)'], cue: { frame: '{V} gut!', uk: 'спи(іть) добре' },
    traps: [
      { p: 0, form: 'schläf', why: 'Умлаута в наказі немає: du schläfst, але Schlaf!' },
      { p: 1, form: 'schläft', why: 'ihr schlaft → Schlaft!, не schläft (це він чи вона)' },
    ],
    why: 'a→ä лише в du schläfst; у наказі без умлаута: Schlaf! Schlaft! Schlafen Sie!',
  },
  {
    inf: 'arbeiten', uk: 'працювати', forms: ['arbeite', 'arbeitet', 'arbeiten Sie'], duAlt: [], prefix: null, presentDu: 'arbeitest',
    formUk: ['працюй', 'працюйте (ви, діти)', 'працюйте (ввічливо)'], cue: { frame: '{V} leise!', uk: 'працюй(те) тихо' },
    traps: [
      { p: 0, form: 'arbeit', why: 'Після -t потрібне -e: Arbeite!' },
      { p: 1, form: 'arbeite', why: 'ihr arbeitet → Arbeitet!, -e тут не потрібне' },
    ],
    why: 'Основа на -t: du arbeitest → Arbeite! Ihr arbeitet → Arbeitet! Arbeiten Sie!',
  },
  {
    inf: 'sein', uk: 'бути', forms: ['sei', 'seid', 'seien Sie'], duAlt: [], prefix: null, presentDu: 'bist',
    formUk: ['будь', 'будьте (ви, діти)', 'будьте (ввічливо)'], cue: { frame: '{V} ruhig!', uk: 'будь спокійний / будьте спокійні' },
    traps: [
      { p: 0, form: 'bist', why: 'Наказ від sein: Sei!' },
      { p: 1, form: 'seit', why: 'seit — «відтоді»; наказ — seid (з d)' },
      { p: 1, form: 'sind', why: 'Наказ для ihr: Seid!' },
      { p: 2, form: 'sind Sie', why: 'Ввічливо: Seien Sie! — не Sind Sie' },
    ],
    why: 'sein: Sei! · Seid! · Seien Sie!',
  },
  {
    inf: 'kommen', uk: 'прийти', forms: ['komm', 'kommt', 'kommen Sie'], duAlt: ['komme'], prefix: null, presentDu: 'kommst',
    formUk: ['приходь', 'приходьте (ви, діти)', 'приходьте (ввічливо)'], cue: { frame: '{V} her!', uk: 'іди(іть) сюди' },
    traps: [
      { p: 1, form: 'kommst', why: 'ihr kommt → Kommt!, не kommst (це du)' },
    ],
    why: 'Звичайне дієслово: du kommst → Komm! (без -st). Kommt! Kommen Sie!',
  },
  {
    inf: 'kaufen', uk: 'купувати', forms: ['kauf', 'kauft', 'kaufen Sie'], duAlt: ['kaufe'], prefix: null, presentDu: 'kaufst',
    formUk: ['купи', 'купіть (ви, діти)', 'купіть (ввічливо)'], cue: { frame: '{V} Milch!', uk: 'купи(іть) молоко' },
    traps: [
      { p: 1, form: 'kaufst', why: 'ihr kauft → Kauft!, не kaufst (це du)' },
    ],
    why: 'du kaufst → Kauf! (або Kaufe!). Ihr kauft → Kauft! Ввічливо: Kaufen Sie!',
  },
  {
    inf: 'malen', uk: 'малювати', forms: ['mal', 'malt', 'malen Sie'], duAlt: ['male'], prefix: null, presentDu: 'malst',
    formUk: ['намалюй', 'намалюйте (ви, діти)', 'намалюйте (ввічливо)'], cue: { frame: '{V} das Bild!', uk: 'намалюй(те) картину' },
    traps: [
      { p: 1, form: 'malst', why: 'ihr malt → Malt!, не malst (це du)' },
    ],
    why: 'malen → Mal! (або Male!). Ihr malt → Malt! Ввічливо: Malen Sie!',
  },
  {
    inf: 'füttern', uk: 'годувати', forms: ['füttere', 'füttert', 'füttern Sie'], duAlt: ['fütter', 'füttre'], prefix: null, presentDu: 'fütterst',
    formUk: ['годуй', 'годуйте (ви, діти)', 'годуйте (ввічливо)'], cue: { frame: '{V} die Katze!', uk: 'годуй(те) кішку' },
    traps: [
      { p: 1, form: 'fütter', why: 'ihr füttert → Füttert!, не fütter (це du)' },
    ],
    why: '-ern: Füttere! (розмовно Fütter!). Ihr füttert → Füttert! Füttern Sie!',
  },
  {
    inf: 'aufräumen', uk: 'прибирати', forms: ['räum', 'räumt', 'räumen Sie'], duAlt: ['räume'], prefix: 'auf', presentDu: 'räumst',
    formUk: ['прибери', 'приберіть (ви, діти)', 'приберіть (ввічливо)'], cue: { frame: '{V} das Zimmer auf!', uk: 'прибери(іть) кімнату' },
    traps: [
      { p: 1, form: 'räumst', why: 'ihr räumt → Räumt!, не räumst (це du)' },
    ],
    why: 'Префікс auf іде в кінець: Räum … auf! Räumt … auf! Räumen Sie … auf!',
  },
  {
    inf: 'anrufen', uk: 'телефонувати', forms: ['ruf', 'ruft', 'rufen Sie'], duAlt: ['rufe'], prefix: 'an', presentDu: 'rufst',
    formUk: ['подзвони', 'подзвоніть (ви, діти)', 'подзвоніть (ввічливо)'], cue: { frame: '{V} mich an!', uk: 'подзвони(іть) мені' },
    traps: [
      { p: 1, form: 'rufst', why: 'ihr ruft → Ruft!, не rufst (це du)' },
    ],
    why: 'Префікс an іде в кінець: Ruf Oma an! Ruft Oma an! Rufen Sie Oma an!',
  },
  {
    inf: 'aufpassen', uk: 'бути уважним, стежити', forms: ['pass', 'passt', 'passen Sie'], duAlt: ['passe'], prefix: 'auf', presentDu: 'passt',
    formUk: ['будь уважний', 'будьте уважні (ви, діти)', 'будьте уважні (ввічливо)'], cue: { frame: '{V} mal auf!', uk: 'будь уважний(і)' },
    traps: [
      { p: 1, form: 'passe', why: 'ihr passt → Passt auf!, не passe (це du)' },
    ],
    why: 'Префікс auf іде в кінець: Pass auf! Passt auf! Passen Sie auf!',
  },
  {
    inf: 'reinkommen', uk: 'заходити', forms: ['komm', 'kommt', 'kommen Sie'], duAlt: ['komme'], prefix: 'rein', presentDu: 'kommst',
    formUk: ['заходь', 'заходьте (ви, діти)', 'заходьте (ввічливо)'], cue: { frame: '{V} rein!', uk: 'заходь(те)' },
    traps: [
      { p: 1, form: 'kommst', why: 'ihr kommt → Kommt rein!, не kommst (це du)' },
    ],
    why: 'Префікс rein іде в кінець: Komm rein! Kommt rein! Kommen Sie rein!',
  },
  {
    inf: 'fernsehen', uk: 'дивитися телевізор', forms: ['sieh', 'seht', 'sehen Sie'], duAlt: [], prefix: 'fern', presentDu: 'siehst',
    formUk: ['дивись', 'дивіться (ви, діти)', 'дивіться (ввічливо)'], cue: { frame: '{V} nicht so lange fern!', uk: 'не дивись так довго' },
    traps: [
      { p: 1, form: 'sieht', why: 'ihr seht → Seht fern!, не sieht (це він чи вона)' },
    ],
    why: 'e→ie лише для du: Sieh fern! Seht fern! Sehen Sie fern! Префікс fern — у кінець.',
  },
];

// 36 scenes: 12 for du (p 0), 12 for ihr (p 1), 12 for Sie (p 2), in a mixed order.
export const IMPERATIVE_SCENES: readonly ImperativeSceneRow[] = [
  { verb: 'nehmen', p: 0, addressee: 'boy', label: 'Максу (8 років)', object: 'water', uk: 'Візьми воду!', frame: '{V} das Wasser!', also: [] },
  { verb: 'aufräumen', p: 1, addressee: 'kids', label: 'Дітям (троє)', object: 'room', uk: 'Приберіть свою кімнату!', frame: '{V} euer Zimmer auf!', also: [] },
  { verb: 'nehmen', p: 2, addressee: 'doctor', label: 'Лікарці, пані Вебер', object: 'chair', uk: 'Сідайте, будь ласка!', frame: '{V} bitte Platz!', also: [] },
  { verb: 'geben', p: 0, addressee: 'girl', label: 'Марії (7 років)', object: 'phone', uk: 'Дай мені телефон!', frame: '{V} mir das Handy!', also: [] },
  { verb: 'nehmen', p: 1, addressee: 'friends', label: 'Друзям (двоє)', object: 'food', uk: 'Візьміть печиво!', frame: '{V} die Kekse!', also: [] },
  { verb: 'geben', p: 2, addressee: 'woman', label: 'Пані Шмідт (касирці)', object: 'phone', uk: 'Дайте мені, будь ласка, телефон!', frame: '{V} mir bitte das Handy!', also: [] },
  { verb: 'aufräumen', p: 0, addressee: 'friend', label: 'Подрузі Лені', object: 'room', uk: 'Прибери свою кімнату!', frame: '{V} dein Zimmer auf!', also: [] },
  { verb: 'geben', p: 1, addressee: 'kids', label: 'Дітям з класу', object: 'none', uk: 'Дайте мені олівець!', frame: '{V} mir den Stift!', also: ['Gebt mir den Bleistift!'] },
  { verb: 'kommen', p: 2, addressee: 'man', label: 'Пану Бауеру (сусіду)', object: 'door', uk: 'Підійдіть сюди!', frame: '{V} her!', also: [] },
  { verb: 'essen', p: 0, addressee: 'boy', label: 'Тімові (9 років)', object: 'food', uk: 'Їж суп!', frame: '{V} die Suppe!', also: [] },
  { verb: 'essen', p: 1, addressee: 'kids', label: 'Дітям (троє)', object: 'food', uk: 'Їжте суп!', frame: '{V} die Suppe!', also: [] },
  { verb: 'lesen', p: 2, addressee: 'teacher', label: 'Вчителю, пану Кляйну', object: 'book', uk: 'Читайте книжку!', frame: '{V} das Buch!', also: [] },
  { verb: 'lesen', p: 0, addressee: 'girl', label: 'Ользі (10 років)', object: 'book', uk: 'Читай книжку!', frame: '{V} das Buch!', also: [] },
  { verb: 'lesen', p: 1, addressee: 'friends', label: 'Друзям (двоє)', object: 'book', uk: 'Читайте книжку, будь ласка!', frame: '{V} bitte das Buch!', also: [] },
  { verb: 'sprechen', p: 2, addressee: 'doctor', label: 'Лікарці, пані Вебер', object: 'none', uk: 'Говоріть голосніше!', frame: '{V} lauter!', also: ['Sprechen Sie laut!'] },
  { verb: 'fahren', p: 0, addressee: 'friend', label: 'Другові Лукасу', object: 'bike', uk: 'Їдь повільно!', frame: '{V} langsam!', also: [] },
  { verb: 'fahren', p: 1, addressee: 'friends', label: 'Друзям (двоє)', object: 'bike', uk: 'Їдьте обережно!', frame: '{V} vorsichtig!', also: [] },
  { verb: 'sein', p: 2, addressee: 'teacher', label: 'Вчителю, пану Кляйну', object: 'none', uk: 'Будьте, будь ласка, тихі!', frame: '{V} bitte still!', also: ['Seien Sie bitte ruhig!'] },
  { verb: 'laufen', p: 0, addressee: 'boy', label: 'Максу (8 років)', object: 'none', uk: 'Біжи швидко!', frame: '{V} schnell!', also: [] },
  { verb: 'sprechen', p: 1, addressee: 'kids', label: 'Дітям з класу', object: 'none', uk: 'Говоріть голосніше!', frame: '{V} lauter!', also: ['Sprecht laut!'] },
  { verb: 'kaufen', p: 2, addressee: 'woman', label: 'Жінці (сусідці)', object: 'food', uk: 'Купіть хліб!', frame: '{V} das Brot!', also: ['Kaufen Sie Brot!'] },
  { verb: 'schlafen', p: 0, addressee: 'girl', label: 'Марії (7 років)', object: 'none', uk: 'Спи добре!', frame: '{V} gut!', also: [] },
  { verb: 'schlafen', p: 1, addressee: 'kids', label: 'Дітям (троє)', object: 'none', uk: 'Спіть добре!', frame: '{V} gut!', also: [] },
  { verb: 'füttern', p: 2, addressee: 'man', label: 'Пану Бауеру (сусіду)', object: 'cat', uk: 'Погодуйте кішку!', frame: '{V} die Katze!', also: [] },
  { verb: 'sein', p: 0, addressee: 'friend', label: 'Подрузі Лені', object: 'none', uk: 'Будь спокійна!', frame: '{V} ruhig!', also: ['Sei still!'] },
  { verb: 'sein', p: 1, addressee: 'kids', label: 'Дітям з класу', object: 'none', uk: 'Будьте тихі!', frame: '{V} still!', also: ['Seid ruhig!'] },
  { verb: 'aufpassen', p: 2, addressee: 'teacher', label: 'Вчителю, пану Кляйну', object: 'none', uk: 'Будьте уважні!', frame: '{V} gut auf!', also: ['Passen Sie auf!'] },
  { verb: 'kaufen', p: 0, addressee: 'friend', label: 'Другові Лукасу', object: 'bread', uk: 'Купи хліб!', frame: '{V} das Brot!', also: ['Kauf Brot!', 'Kaufe Brot!'] },
  { verb: 'anrufen', p: 1, addressee: 'kids', label: 'Дітям з класу', object: 'phone', uk: 'Подзвоніть бабусі!', frame: '{V} Oma an!', also: [] },
  { verb: 'anrufen', p: 2, addressee: 'woman', label: 'Жінці (сусідці)', object: 'phone', uk: 'Подзвоніть мені!', frame: '{V} mich an!', also: [] },
  { verb: 'füttern', p: 0, addressee: 'boy', label: 'Максу (8 років)', object: 'cat', uk: 'Погодуй кішку!', frame: '{V} die Katze!', also: [] },
  { verb: 'fernsehen', p: 2, addressee: 'man', label: 'Пану Бауеру (сусіду)', object: 'tv', uk: 'Не дивіться так довго телевізор!', frame: '{V} nicht so lange fern!', also: [] },
  { verb: 'fernsehen', p: 1, addressee: 'kids', label: 'Дітям (троє)', object: 'tv', uk: 'Не дивіться так довго телевізор!', frame: '{V} nicht so lange fern!', also: [] },
  { verb: 'reinkommen', p: 1, addressee: 'friends', label: 'Друзям (двоє)', object: 'door', uk: 'Заходьте!', frame: '{V} rein!', also: [] },
  { verb: 'sehen', p: 2, addressee: 'woman', label: 'Жінці (сусідці)', object: 'window', uk: 'Подивіться у вікно!', frame: '{V} mal aus dem Fenster!', also: ['Sehen Sie aus dem Fenster!'] },
  { verb: 'anrufen', p: 0, addressee: 'friend', label: 'Подрузі Лені', object: 'phone', uk: 'Подзвони бабусі!', frame: '{V} Oma an!', also: [] },
];

// 36 statements: 12 for each person; at least 8 with a particle, 8 separable, 3 with sein, 2 with nicht.
export const IMPERATIVE_STATEMENTS: readonly ImperativeStatementRow[] = [
  { verb: 'nehmen', p: 0, statement: 'Du nimmst das Wasser.', particle: null, frame: '{V} das Wasser!', also: [] },
  { verb: 'sehen', p: 0, statement: 'Du siehst mal aus dem Fenster.', particle: 'mal', frame: '{V} mal aus dem Fenster!', also: [] },
  { verb: 'geben', p: 0, statement: 'Du gibst mir das Handy.', particle: 'mal', frame: '{V} mir mal das Handy!', also: [] },
  { verb: 'aufräumen', p: 0, statement: 'Du räumst dein Zimmer auf.', particle: null, frame: '{V} dein Zimmer auf!', also: [] },
  { verb: 'anrufen', p: 0, statement: 'Du rufst Oma an.', particle: null, frame: '{V} Oma an!', also: [] },
  { verb: 'aufpassen', p: 0, statement: 'Du passt immer gut auf.', particle: null, frame: '{V} gut auf!', also: ['Pass immer gut auf!', 'Passe immer gut auf!'] },
  { verb: 'sein', p: 0, statement: 'Du bist ruhig.', particle: 'doch', frame: '{V} doch ruhig!', also: [] },
  { verb: 'kaufen', p: 0, statement: 'Du kaufst das Brot.', particle: 'doch', frame: '{V} doch das Brot!', also: [] },
  { verb: 'füttern', p: 0, statement: 'Du fütterst die Katze.', particle: 'bitte', frame: '{V} bitte die Katze!', also: [] },
  { verb: 'essen', p: 0, statement: 'Du isst die Suppe.', particle: null, frame: '{V} die Suppe!', also: [] },
  { verb: 'sein', p: 0, statement: 'Du bist zu laut.', particle: null, frame: '{V} nicht so laut!', also: ['Sei nicht zu laut!'] },
  { verb: 'laufen', p: 0, statement: 'Du läufst zu schnell.', particle: null, frame: '{V} nicht so schnell!', also: ['Lauf nicht zu schnell!', 'Laufe nicht zu schnell!'] },
  { verb: 'nehmen', p: 1, statement: 'Ihr nehmt das Brot.', particle: null, frame: '{V} das Brot!', also: [] },
  { verb: 'aufräumen', p: 1, statement: 'Ihr räumt euer Zimmer auf.', particle: null, frame: '{V} euer Zimmer auf!', also: [] },
  { verb: 'reinkommen', p: 1, statement: 'Ihr kommt rein.', particle: 'bitte', frame: '{V} bitte rein!', also: [] },
  { verb: 'sein', p: 1, statement: 'Ihr seid ruhig.', particle: 'doch', frame: '{V} doch ruhig!', also: [] },
  { verb: 'fernsehen', p: 1, statement: 'Ihr seht zu lange fern.', particle: null, frame: '{V} nicht so lange fern!', also: ['Seht nicht zu lange fern!'] },
  { verb: 'anrufen', p: 1, statement: 'Ihr ruft Oma an.', particle: null, frame: '{V} Oma an!', also: [] },
  { verb: 'sprechen', p: 1, statement: 'Ihr sprecht laut.', particle: 'mal', frame: '{V} mal laut!', also: [] },
  { verb: 'lesen', p: 1, statement: 'Ihr lest das Buch.', particle: null, frame: '{V} das Buch!', also: [] },
  { verb: 'kaufen', p: 1, statement: 'Ihr kauft das Brot.', particle: 'bitte', frame: '{V} bitte das Brot!', also: [] },
  { verb: 'füttern', p: 1, statement: 'Ihr füttert die Katze.', particle: null, frame: '{V} die Katze!', also: [] },
  { verb: 'laufen', p: 1, statement: 'Ihr lauft zu schnell.', particle: null, frame: '{V} nicht so schnell!', also: ['Lauft nicht zu schnell!'] },
  { verb: 'malen', p: 1, statement: 'Ihr malt ein Bild.', particle: 'mal', frame: '{V} mal ein Bild!', also: [] },
  { verb: 'nehmen', p: 2, statement: 'Sie nehmen Platz.', particle: 'bitte', frame: '{V} bitte Platz!', also: [] },
  { verb: 'aufpassen', p: 2, statement: 'Sie passen gut auf.', particle: null, frame: '{V} gut auf!', also: [] },
  { verb: 'sehen', p: 2, statement: 'Sie sehen mal aus dem Fenster.', particle: 'mal', frame: '{V} mal aus dem Fenster!', also: [] },
  { verb: 'sein', p: 2, statement: 'Sie sind ruhig.', particle: 'bitte', frame: '{V} bitte ruhig!', also: [] },
  { verb: 'anrufen', p: 2, statement: 'Sie rufen mich an.', particle: null, frame: '{V} mich an!', also: [] },
  { verb: 'kommen', p: 2, statement: 'Sie kommen her.', particle: null, frame: '{V} her!', also: [] },
  { verb: 'geben', p: 2, statement: 'Sie geben mir das Handy.', particle: 'bitte', frame: '{V} mir bitte das Handy!', also: [] },
  { verb: 'lesen', p: 2, statement: 'Sie lesen das Buch.', particle: 'doch', frame: '{V} doch das Buch!', also: [] },
  { verb: 'kaufen', p: 2, statement: 'Sie kaufen das Brot.', particle: null, frame: '{V} das Brot!', also: [] },
  { verb: 'fernsehen', p: 2, statement: 'Sie sehen zu lange fern.', particle: null, frame: '{V} nicht so lange fern!', also: ['Sehen Sie nicht zu lange fern!'] },
  { verb: 'sprechen', p: 2, statement: 'Sie sprechen sehr laut.', particle: null, frame: '{V} nicht so laut!', also: ['Sprechen Sie nicht zu laut!', 'Sprechen Sie leiser!'] },
  { verb: 'füttern', p: 2, statement: 'Sie füttern die Katze.', particle: 'doch', frame: '{V} doch die Katze!', also: [] },
];

// 34 gaps in 14 notes: 5 for du (p 0), 5 for ihr (p 1), 4 for Sie (p 2); each note has 2 or 3 gaps.
export const IMPERATIVE_NOTES: readonly ImperativeNoteRow[] = [
  { p: 0, greeting: 'Lieber Max,', body: 'ich bin bis 18 Uhr bei Oma. [füttern] bitte die Katze und [aufräumen] dein Zimmer [/]!', signature: 'Mama' },
  { p: 0, greeting: 'Hallo Tim,', body: 'wir kommen erst um 20 Uhr. [nehmen] bitte den Schlüssel. [essen] die Suppe im Kühlschrank. [anrufen] Oma heute noch [/]!', signature: 'Papa' },
  { p: 0, greeting: 'Lieber Max,', body: 'danke für deinen Brief! [sehen] mal die Fotos im Album. [malen] doch ein Bild für mich! [schlafen] gut!', signature: 'Oma' },
  { p: 0, greeting: 'Liebe Lena,', body: 'ich bin heute müde. [schlafen] gut und [essen] die Suppe im Kühlschrank!', signature: 'Deine Anna' },
  { p: 0, greeting: 'Hallo Tim,', body: 'ich komme spät. [kaufen] bitte Brot und [aufpassen] gut [/]!', signature: 'Mama' },
  { p: 1, greeting: 'Liebe Kinder,', body: 'ich bin bis 18 Uhr bei Oma. [füttern] bitte die Katze und [aufräumen] euer Zimmer [/]!', signature: 'Mama' },
  { p: 1, greeting: 'Hallo Lena und Tim,', body: 'wir sind um 19 Uhr zu Hause. [kaufen] bitte Milch und Brot. [anrufen] Oma heute noch [/]!', signature: 'Papa' },
  { p: 1, greeting: 'Liebe Jungs,', body: 'danke für eure Karte! [sehen] mal in den Garten, dort sind die Hunde. [sein] bitte vorsichtig!', signature: 'Oma' },
  { p: 1, greeting: 'Liebe Kinder,', body: 'heute kommt Onkel Peter um 17 Uhr. [aufräumen] euer Zimmer [/] und [sein] bitte leise!', signature: 'Papa' },
  { p: 1, greeting: 'Hallo Lena und Tim,', body: 'ihr habt heute frei. [lesen] bitte das Buch für die Schule. [sprechen] nicht so laut! [füttern] die Katze, bitte.', signature: 'Mama' },
  { p: 2, greeting: 'Sehr geehrte Frau Weber,', body: 'ich bin gleich zurück. [nehmen] bitte im Wartezimmer Platz. [sein] so nett und [sprechen] bitte leise, das Baby schläft.', signature: 'Ihre Petra Müller' },
  { p: 2, greeting: 'Sehr geehrter Herr Klein,', body: 'Ihr Paket ist angekommen. [anrufen] mich bitte heute noch [/]! [kommen] am Montag vorbei.', signature: 'Mit freundlichen Grüßen, M. Koch' },
  { p: 2, greeting: 'Liebe Frau Schmidt,', body: 'ich bin heute nicht zu Hause. [füttern] bitte meine Katze und [sehen] nach den Blumen. [sein] so lieb.', signature: 'Ihre Petra Müller' },
  { p: 2, greeting: 'Sehr geehrte Frau Weber,', body: 'die Tür ist offen. [reinkommen] bitte [/]. [nehmen] Platz und [geben] mir bitte die Unterlagen.', signature: 'Mit freundlichen Grüßen, M. Koch' },
];

// 32 word-order items: about 11 for du, 11 for ihr, 10 for Sie.
export const IMPERATIVE_WORD_ORDER: readonly ImperativeWordOrderRow[] = [
  { verb: 'aufräumen', p: 0, frame: '{V} dein Zimmer auf!', uk: 'Прибери свою кімнату!', also: [] },
  { verb: 'nehmen', p: 0, frame: '{V} bitte das Brot!', uk: 'Візьми, будь ласка, хліб!', also: [] },
  { verb: 'anrufen', p: 0, frame: '{V} doch Oma an!', uk: 'Подзвони ж бабусі!', also: [] },
  { verb: 'fernsehen', p: 0, frame: '{V} nicht so spät fern!', uk: 'Не дивись так пізно телевізор!', also: [] },
  { verb: 'aufpassen', p: 0, frame: '{V} mal auf!', uk: 'Будь уважним!', also: [] },
  { verb: 'sein', p: 0, frame: '{V} bitte still!', uk: 'Будь, будь ласка, тихим!', also: ['Sei bitte ruhig!'] },
  { verb: 'laufen', p: 0, frame: '{V} schnell zu Oma!', uk: 'Біжи швидко до бабусі!', also: [] },
  { verb: 'füttern', p: 0, frame: '{V} doch die Katze!', uk: 'Погодуй же кішку!', also: [] },
  { verb: 'malen', p: 0, frame: '{V} für mich ein Bild!', uk: 'Намалюй мені картину!', also: [] },
  { verb: 'sprechen', p: 0, frame: '{V} bitte langsam!', uk: 'Говори, будь ласка, повільно!', also: [] },
  { verb: 'kaufen', p: 0, frame: '{V} bitte Brot und Milch!', uk: 'Купи, будь ласка, хліб і молоко!', also: [] },
  { verb: 'aufräumen', p: 1, frame: '{V} euer Zimmer auf!', uk: 'Приберіть свою кімнату!', also: [] },
  { verb: 'reinkommen', p: 1, frame: '{V} bitte rein!', uk: 'Заходьте, будь ласка!', also: [] },
  { verb: 'fernsehen', p: 1, frame: '{V} nicht so lange fern!', uk: 'Не дивіться так довго телевізор!', also: [] },
  { verb: 'anrufen', p: 1, frame: '{V} Oma an!', uk: 'Подзвоніть бабусі!', also: [] },
  { verb: 'kaufen', p: 1, frame: '{V} bitte Milch!', uk: 'Купіть, будь ласка, молоко!', also: [] },
  { verb: 'sein', p: 1, frame: '{V} doch still!', uk: 'Будьте ж тихі!', also: ['Seid doch ruhig!'] },
  { verb: 'sprechen', p: 1, frame: '{V} nicht so laut!', uk: 'Не говоріть так голосно!', also: [] },
  { verb: 'laufen', p: 1, frame: '{V} nicht so schnell!', uk: 'Не біжіть так швидко!', also: [] },
  { verb: 'kommen', p: 1, frame: '{V} her!', uk: 'Ідіть сюди!', also: [] },
  { verb: 'malen', p: 1, frame: '{V} ein Bild!', uk: 'Намалюйте картину!', also: [] },
  { verb: 'essen', p: 1, frame: '{V} bitte das Brot!', uk: 'Їжте, будь ласка, хліб!', also: [] },
  { verb: 'nehmen', p: 2, frame: '{V} bitte Platz!', uk: 'Сідайте, будь ласка!', also: [] },
  { verb: 'aufpassen', p: 2, frame: '{V} gut auf!', uk: 'Будьте уважні!', also: [] },
  { verb: 'geben', p: 2, frame: '{V} mir bitte das Handy!', uk: 'Дайте мені, будь ласка, телефон!', also: [] },
  { verb: 'sein', p: 2, frame: '{V} bitte still!', uk: 'Будьте, будь ласка, тихі!', also: ['Seien Sie bitte ruhig!'] },
  { verb: 'anrufen', p: 2, frame: '{V} mich an!', uk: 'Подзвоніть мені!', also: [] },
  { verb: 'kommen', p: 2, frame: '{V} her!', uk: 'Підійдіть сюди!', also: [] },
  { verb: 'lesen', p: 2, frame: '{V} doch das Buch!', uk: 'Читайте ж книжку!', also: [] },
  { verb: 'reinkommen', p: 2, frame: '{V} bitte rein!', uk: 'Заходьте, будь ласка!', also: [] },
  { verb: 'kaufen', p: 2, frame: '{V} nicht zu viel!', uk: 'Не купуйте забагато!', also: [] },
  { verb: 'sehen', p: 2, frame: '{V} mal aus dem Fenster!', uk: 'Подивіться у вікно!', also: [] },
];
