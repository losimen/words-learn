// Emotions content (topic "emotions"). GENERATED once from the reviewed scratchpad set (lexicon, sentences, pictures).
// The topic has no conjugation table: every item is about one word of the lexicon. Pictures are SVG drawings.
// Ids are positional (see topics.ts): do not reorder or delete entries, only append.

import type { LexiconRow, PictureRow, WordSentenceRow } from '../types';

/** The words the items are about: the 9 adjectives, and «Durst» and «Hunger» (the nouns of «Durst haben», «Hunger haben»). */
export const EMOTION_LEXICON: readonly LexiconRow[] = [
  { word: 'nervös', why: 'nervös — нервовий, схвильований: «Ich bin nervös», з sein.' },
  { word: 'lustig', why: 'lustig — веселий, смішний: «Der Film ist lustig», з sein.' },
  { word: 'traurig', why: 'traurig — сумний: «Ich bin traurig», з sein.' },
  { word: 'zufrieden', why: 'zufrieden — задоволений: «Ich bin zufrieden», з sein.' },
  { word: 'durstig', why: 'durstig — спраглий: «Ich bin durstig», а не «Ich habe durstig».' },
  { word: 'hungrig', why: 'hungrig — голодний: «Ich bin hungrig», а не «Ich habe hungrig».' },
  { word: 'glücklich', why: 'glücklich — щасливий: «Ich bin glücklich», з sein.' },
  { word: 'wütend', why: 'wütend — розлючений, злий: «Ich bin wütend», з sein.' },
  { word: 'müde', why: 'müde — втомлений, сонний: «Ich bin müde», з sein.' },
  { word: 'Durst', why: 'Durst haben — хотіти пити: іменник з haben, не sein.' },
  { word: 'Hunger', why: 'Hunger haben — хотіти їсти: іменник з haben, не sein.' },
];

/** 62 sentences, one gap each; the word takes the gap. */
export const EMOTION_SENTENCES: readonly WordSentenceRow[] = [
  { word: 'nervös', de: 'Vor dem Test bin ich ___.', answer: 'nervös', uk: 'Перед тестом я нервую.' },
  { word: 'nervös', de: 'Heute ist mein erster Arbeitstag. Ich bin sehr ___.', answer: 'nervös', uk: 'Сьогодні мій перший робочий день. Я дуже нервую.' },
  { word: 'nervös', de: 'Warum bist du so ___? Hast du Angst?', answer: 'nervös', uk: 'Чому ти так нервуєш? Ти чогось боїшся?' },
  { word: 'nervös', de: 'Die Sänger sind vor dem Konzert ___.', answer: 'nervös', uk: 'Співаки перед концертом нервують.' },
  { word: 'nervös', de: 'Mein Bruder ist beim Autofahren immer ___.', answer: 'nervös', uk: 'Мій брат завжди нервує за кермом.' },
  { word: 'nervös', de: 'Du musst nicht ___ sein. Es ist nur ein Gespräch.', answer: 'nervös', uk: 'Не треба нервувати. Це ж лише розмова.' },
  { word: 'lustig', de: 'Der Film war sehr ___. Wir haben viel gelacht.', answer: 'lustig', uk: 'Фільм був дуже смішний. Ми багато сміялися.' },
  { word: 'lustig', de: 'Der Witz ist nicht ___.', answer: 'lustig', uk: 'Цей жарт не смішний.' },
  { word: 'lustig', de: 'Der Clown im Zirkus ist sehr ___.', answer: 'lustig', uk: 'Клоун у цирку дуже смішний.' },
  { word: 'lustig', de: 'Die Kinder lachen und spielen. Sie sind heute sehr ___.', answer: 'lustig', uk: 'Діти сміються і граються. Сьогодні вони дуже веселі.' },
  { word: 'lustig', de: 'Unser Hund ist immer ___, wenn wir spielen.', answer: 'lustig', uk: 'Наш пес завжди веселий, коли ми граємо.' },
  { word: 'lustig', de: 'Meine Oma erzählt immer Witze. Sie ist sehr ___.', answer: 'lustig', uk: 'Моя бабуся завжди розповідає анекдоти. Вона дуже весела.' },
  { word: 'traurig', de: 'Du siehst heute sehr ___ aus. Was ist los?', answer: 'traurig', uk: 'Ти сьогодні виглядаєш дуже сумним. Що сталося?' },
  { word: 'traurig', de: 'Der Hund sitzt allein am Fenster. Er ist ___.', answer: 'traurig', uk: 'Пес сидить сам біля вікна. Він сумний.' },
  { word: 'traurig', de: 'Ich bin ___, weil mein Freund wegzieht.', answer: 'traurig', uk: 'Мені сумно, бо мій друг переїжджає.' },
  { word: 'traurig', de: 'Warum bist du so ___? Hat dich jemand geärgert?', answer: 'traurig', uk: 'Чому ти такий сумний? Хтось тебе образив?' },
  { word: 'traurig', de: 'Die Kinder sind ___, weil der Park geschlossen ist.', answer: 'traurig', uk: 'Діти сумні, бо парк зачинений.' },
  { word: 'traurig', de: 'Wenn ich allein bin, werde ich oft ___.', answer: 'traurig', uk: 'Коли я один, мені часто стає сумно.' },
  { word: 'zufrieden', de: 'Der Chef ist mit der Arbeit ___.', answer: 'zufrieden', uk: 'Начальник задоволений роботою.' },
  { word: 'zufrieden', de: 'Wir sind mit dem Essen ___. Es war sehr lecker.', answer: 'zufrieden', uk: 'Ми задоволені їжею. Було дуже смачно.' },
  { word: 'zufrieden', de: 'Mit meiner Note bin ich ___.', answer: 'zufrieden', uk: 'Моя оцінка мене задовольняє.' },
  { word: 'zufrieden', de: 'Meine Eltern sind mit mir ___.', answer: 'zufrieden', uk: 'Мої батьки задоволені мною.' },
  { word: 'zufrieden', de: 'Das Hotel war gut. Wir sind ___.', answer: 'zufrieden', uk: 'Готель був гарний. Ми задоволені.' },
  { word: 'zufrieden', de: 'Sie ist mit ihrem neuen Job ___.', answer: 'zufrieden', uk: 'Вона задоволена новою роботою.' },
  { word: 'durstig', de: 'Im Sommer trinke ich viel Wasser, denn ich bin oft ___.', answer: 'durstig', uk: 'Влітку я п\'ю багато води, бо мені часто хочеться пити.' },
  { word: 'durstig', de: 'Nach dem Sport bist du bestimmt ___. Hier ist Wasser.', answer: 'durstig', uk: 'Після спорту тобі, мабуть, хочеться пити. Ось вода.' },
  { word: 'durstig', de: 'Es ist sehr heiß. Ich bin ___.', answer: 'durstig', uk: 'Дуже спекотно. Мені хочеться пити.' },
  { word: 'durstig', de: 'Der Hund ist ___. Gib ihm bitte Wasser.', answer: 'durstig', uk: 'Собака хоче пити. Дай їй, будь ласка, води.' },
  { word: 'durstig', de: 'Nach dem langen Spaziergang sind wir alle ___.', answer: 'durstig', uk: 'Після довгої прогулянки ми всі спраглі.' },
  { word: 'durstig', de: 'Ich bin ___. Hast du etwas zu trinken?', answer: 'durstig', uk: 'Я хочу пити. У тебе є щось випити?' },
  { word: 'hungrig', de: 'Ich habe den ganzen Tag nichts gegessen. Ich bin ___.', answer: 'hungrig', uk: 'Я цілий день нічого не їв. Я голодний.' },
  { word: 'hungrig', de: 'Nach der Schule wollen die Kinder sofort essen. Sie sind sehr ___.', answer: 'hungrig', uk: 'Після школи діти одразу хочуть їсти. Вони дуже голодні.' },
  { word: 'hungrig', de: 'Wann essen wir? Ich bin schon ___!', answer: 'hungrig', uk: 'Коли ми їстимемо? Я вже голодний!' },
  { word: 'hungrig', de: 'Mein Bruder isst sofort drei Brote. Er ist sehr ___.', answer: 'hungrig', uk: 'Мій брат одразу з\'їдає три бутерброди. Він дуже голодний.' },
  { word: 'hungrig', de: 'Wir sind ___. Können wir bald essen?', answer: 'hungrig', uk: 'Ми голодні. Можемо скоро поїсти?' },
  { word: 'hungrig', de: 'Du siehst ___ aus. Möchtest du ein Brot?', answer: 'hungrig', uk: 'Ти виглядаєш голодним. Хочеш хліба?' },
  { word: 'glücklich', de: 'Sie ist sehr ___, weil sie heute Geburtstag hat.', answer: 'glücklich', uk: 'Вона дуже щаслива, бо сьогодні в неї день народження.' },
  { word: 'glücklich', de: 'Wir sind ___, dass der Sommer endlich da ist.', answer: 'glücklich', uk: 'Ми щасливі, що нарешті настало літо.' },
  { word: 'glücklich', de: 'Mein Freund ist seit der Hochzeit sehr ___.', answer: 'glücklich', uk: 'З моменту весілля мій друг дуже щасливий.' },
  { word: 'glücklich', de: 'Die Katze schnurrt. Sie ist ___.', answer: 'glücklich', uk: 'Кішка муркоче. Вона щаслива.' },
  { word: 'glücklich', de: 'Du hast im Lotto gewonnen! Bist du jetzt ___?', answer: 'glücklich', uk: 'Ти виграв у лотерею! Ти тепер щасливий?' },
  { word: 'glücklich', de: 'Ihr seid so ___ zusammen!', answer: 'glücklich', uk: 'Ви разом такі щасливі!' },
  { word: 'wütend', de: 'Mein Vater ist ___, weil ich zu spät komme.', answer: 'wütend', uk: 'Мій батько злий, бо я запізнююся.' },
  { word: 'wütend', de: 'Der Kunde ist ___ und schreit laut.', answer: 'wütend', uk: 'Клієнт розлючений і голосно кричить.' },
  { word: 'wütend', de: 'Warum bist du so ___? Habe ich etwas falsch gemacht?', answer: 'wütend', uk: 'Чому ти такий злий? Я щось зробив не так?' },
  { word: 'wütend', de: 'Sie ist ___, weil der Zug schon weg ist.', answer: 'wütend', uk: 'Вона зла, бо потяг уже поїхав.' },
  { word: 'wütend', de: 'Nach dem Streit sind beide sehr ___.', answer: 'wütend', uk: 'Після сварки обидва дуже розлючені.' },
  { word: 'wütend', de: 'Die Nachbarn sind wegen des Lärms ___.', answer: 'wütend', uk: 'Сусіди розлючені через шум.' },
  { word: 'müde', de: 'Nach der Arbeit bin ich sehr ___.', answer: 'müde', uk: 'Після роботи я дуже втомлений.' },
  { word: 'müde', de: 'Es ist schon zehn Uhr. Die Kinder sind ___.', answer: 'müde', uk: 'Вже десята година. Діти втомлені.' },
  { word: 'müde', de: 'Du gähnst die ganze Zeit. Bist du ___?', answer: 'müde', uk: 'Ти весь час позіхаєш. Ти втомився?' },
  { word: 'müde', de: 'Wir waren den ganzen Tag im Park. Wir sind ___.', answer: 'müde', uk: 'Ми цілий день були в парку. Ми втомлені.' },
  { word: 'müde', de: 'Mein Opa schläft nach dem Essen immer ein. Er ist sehr ___.', answer: 'müde', uk: 'Мій дідусь після їжі завжди засинає. Він дуже втомлений.' },
  { word: 'müde', de: 'Ich kann nicht mehr. Ich bin so ___!', answer: 'müde', uk: 'Я вже не можу. Я такий втомлений!' },
  { word: 'Durst', de: 'Ich habe ___. Kann ich ein Glas Wasser haben?', answer: 'Durst', uk: 'Я хочу пити. Можна мені склянку води?' },
  { word: 'Durst', de: 'Im Sommer habe ich oft ___.', answer: 'Durst', uk: 'Влітку я часто хочу пити.' },
  { word: 'Durst', de: 'Hast du ___? Hier ist eine Flasche Wasser.', answer: 'Durst', uk: 'Ти хочеш пити? Ось пляшка води.' },
  { word: 'Durst', de: 'Die Kinder haben ___, sie trinken viel Saft.', answer: 'Durst', uk: 'Діти хочуть пити, вони п\'ють багато соку.' },
  { word: 'Hunger', de: 'Ich habe ___. Was gibt es zum Mittagessen?', answer: 'Hunger', uk: 'Я хочу їсти. Що буде на обід?' },
  { word: 'Hunger', de: 'Wir haben großen ___, lass uns kochen!', answer: 'Hunger', uk: 'Ми дуже хочемо їсти, давай готувати!' },
  { word: 'Hunger', de: 'Hast du ___? Dann nimm einen Apfel.', answer: 'Hunger', uk: 'Ти хочеш їсти? Тоді візьми яблуко.' },
  { word: 'Hunger', de: 'Die Katze hat ___, sie miaut laut.', answer: 'Hunger', uk: 'Кіт хоче їсти, він голосно нявкає.' },
];

/** One drawing per adjective. `svg` is one <svg> element with a viewBox (no scripts, no external references). */
export const EMOTION_PICTURES: readonly PictureRow[] = [
  {
    word: 'nervös', uk: 'нервовий', alt: 'Обличчя з краплею поту, хвилястим ротом і рукою біля рота: людина нервує.', emoji: '😬',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#FFE9A8"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".5"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".5"/><circle cx="48" cy="58" r="6" fill="#FFFFFF" stroke="#3B2F2F" stroke-width="1.5"/><circle cx="46" cy="59" r="2.6" fill="#3B2F2F"/><circle cx="72" cy="58" r="6" fill="#FFFFFF" stroke="#3B2F2F" stroke-width="1.5"/><circle cx="70" cy="59" r="2.6" fill="#3B2F2F"/><path d="M41 46Q46 42 54 48M79 46Q74 42 66 48" fill="none" stroke="#3B2F2F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 84l4-3l4 3l4-3l4 3l4-3l4 3" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(96 36) scale(1.0)" d="M0-9Q-5 0 0 4Q5 0 0-9Z" fill="#5AA9E6" stroke="#3B2F2F" stroke-width="1.2"/><path transform="translate(26 44) scale(0.7)" d="M0-9Q-5 0 0 4Q5 0 0-9Z" fill="#5AA9E6" stroke="#3B2F2F" stroke-width="1.2"/></svg>',
    alternatives: [] },
  {
    word: 'lustig', uk: 'смішний', alt: 'Обличчя з широко відкритим ротом і сльозами від сміху.', emoji: '😄',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#FFC9A0"/><path d="M16 48L10 44M16 60L8 60M16 72L10 76M104 48L110 44M104 60L112 60M104 72L110 76" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".7"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".7"/><path d="M40 62Q48 52 56 62M64 62Q72 52 80 62" fill="none" stroke="#3B2F2F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(30 56) scale(1.0)" d="M0-9Q-5 0 0 4Q5 0 0-9Z" fill="#5AA9E6" stroke="#3B2F2F" stroke-width="1.2"/><path transform="translate(90 56) scale(1.0)" d="M0-9Q-5 0 0 4Q5 0 0-9Z" fill="#5AA9E6" stroke="#3B2F2F" stroke-width="1.2"/><path d="M42 72Q60 102 78 72Z" fill="#8B3A4A" stroke="#3B2F2F" stroke-width="2" stroke-linejoin="round"/><path d="M50 88Q60 97 70 88Z" fill="#FF8A95"/></svg>',
    alternatives: [] },
  {
    word: 'traurig', uk: 'сумний', alt: 'Обличчя з опущеними кутиками рота і сльозою.', emoji: '😢',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#BFD9F2"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".5"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".5"/><path d="M41 50L54 45M66 45L79 50" fill="none" stroke="#3B2F2F" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="48" cy="60" r="3.5" fill="#3B2F2F"/><circle cx="72" cy="60" r="3.5" fill="#3B2F2F"/><path d="M48 86Q60 76 72 86" fill="none" stroke="#3B2F2F" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(76 66) scale(1.1)" d="M0-9Q-5 0 0 4Q5 0 0-9Z" fill="#5AA9E6" stroke="#3B2F2F" stroke-width="1.2"/></svg>',
    alternatives: [] },
  {
    word: 'zufrieden', uk: 'задоволений', alt: 'Спокійна усмішка із заплющеними очима і чашка чаю.', emoji: '😌',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#C8EDC8"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><path d="M41 60Q48 66 55 60M65 60Q72 66 79 60" fill="none" stroke="#3B2F2F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M52 76Q60 82 68 76" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M92 44q-4-5 0-10M100 44q-4-5 0-10" fill="none" stroke="#3B2F2F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M86 84H106V94Q106 106 96 106Q86 106 86 94Z" fill="#FFFFFF" stroke="#3B2F2F" stroke-width="2" stroke-linejoin="round"/><path d="M106 88Q114 88 114 94Q114 100 106 100" fill="none" stroke="#3B2F2F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="96" cy="108" rx="16" ry="3" fill="#8FD0A0" stroke="#3B2F2F" stroke-width="1.5"/></svg>',
    alternatives: [] },
  {
    word: 'durstig', uk: 'спраглий', alt: 'Обличчя з висолопленим язиком і склянка води поруч.', emoji: '🥤',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#B5ECEF"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><circle cx="48" cy="58" r="3.5" fill="#3B2F2F"/><circle cx="72" cy="58" r="3.5" fill="#3B2F2F"/><path d="M40 50L52 53M80 50L68 53" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 76Q60 84 74 76" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M54 80Q56 98 62 98Q68 98 68 80Z" fill="#FF8A95" stroke="#3B2F2F" stroke-width="2" stroke-linejoin="round"/><path d="M88 74H110L106 110H92Z" fill="#FFFFFF" stroke="#3B2F2F" stroke-width="2" stroke-linejoin="round"/><path d="M89.4 86H108.6L106 110H92Z" fill="#4FC3F7"/><path d="M100 74L104 58" fill="none" stroke="#3B2F2F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(24 30) scale(0.8)" d="M0-9Q-5 0 0 4Q5 0 0-9Z" fill="#5AA9E6" stroke="#3B2F2F" stroke-width="1.2"/></svg>',
    alternatives: ['Durst', 'Durst haben'] },
  {
    word: 'hungrig', uk: 'голодний', alt: 'Обличчя з відкритим ротом, тарілка з виделкою і лінії бурчання в животі.', emoji: '🍽️',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#E8D2F7"/><path d="M14 50Q8 60 14 70M8 54Q4 60 8 66" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><circle cx="48" cy="56" r="4" fill="#3B2F2F"/><circle cx="72" cy="56" r="4" fill="#3B2F2F"/><path d="M41 46Q48 42 54 46M66 46Q72 42 79 46" fill="none" stroke="#3B2F2F" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="60" cy="82" rx="8" ry="7" fill="#8B3A4A" stroke="#3B2F2F" stroke-width="2"/><path d="M66 78Q74 80 70 88Q68 90 66 86Z" fill="#FF8A95" stroke="#3B2F2F" stroke-width="1.2"/><circle cx="96" cy="100" r="15" fill="#FFFFFF" stroke="#3B2F2F" stroke-width="2"/><path d="M90 88V110M90 88V94M93 88V94" fill="none" stroke="#3B2F2F" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M103 88Q108 94 103 102V110" fill="none" stroke="#3B2F2F" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    alternatives: ['Hunger', 'Hunger haben'] },
  {
    word: 'glücklich', uk: 'щасливий', alt: 'Велика усмішка, іскорки і рожеве тло.', emoji: '😊',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#FFD6EC"/><path transform="translate(16 26) scale(1.1)" d="M0-8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z" fill="#FFC93C"/><path transform="translate(104 24) scale(0.9)" d="M0-8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z" fill="#FFC93C"/><path transform="translate(14 90) scale(0.8)" d="M0-8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z" fill="#FFC93C"/><path transform="translate(106 92) scale(1.0)" d="M0-8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z" fill="#FFC93C"/><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".8"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".8"/><circle cx="48" cy="58" r="4.5" fill="#3B2F2F"/><circle cx="72" cy="58" r="4.5" fill="#3B2F2F"/><circle cx="49.5" cy="56.5" r="1.5" fill="#fff"/><circle cx="73.5" cy="56.5" r="1.5" fill="#fff"/><path d="M44 72Q60 96 76 72Z" fill="#8B3A4A" stroke="#3B2F2F" stroke-width="2" stroke-linejoin="round"/><path d="M52 85Q60 93 68 85Z" fill="#FF8A95"/></svg>',
    alternatives: [] },
  {
    word: 'wütend', uk: 'розлючений', alt: 'Червоне обличчя з насупленими бровами і пара з голови.', emoji: '😠',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#FFB8B8"/><path d="M30 22q-4-4 0-8q4-4 0-8M46 22q-4-4 0-8" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M90 34l8 8M98 34l-8 8" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="60" cy="62" r="34" fill="#FF7A6B" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".4"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".4"/><path d="M38 44L54 52M82 44L66 52" fill="none" stroke="#3B2F2F" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="48" cy="62" r="3.5" fill="#3B2F2F"/><circle cx="72" cy="62" r="3.5" fill="#3B2F2F"/><path d="M46 84Q60 72 74 84" fill="none" stroke="#3B2F2F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    alternatives: [] },
  {
    word: 'müde', uk: 'втомлений', alt: 'Напівзаплющені очі, позіхання і напис Zzz.', emoji: '😴',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#E0E4C8"/><g transform="rotate(-8 60 62)"><circle cx="60" cy="62" r="34" fill="#FFDDB5" stroke="#3B2F2F" stroke-width="2.5"/><circle cx="38" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><circle cx="82" cy="70" r="5" fill="#FF9AA2" opacity=".6"/><path d="M41 58H55M65 58H79" fill="none" stroke="#3B2F2F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M43 58A6 6 0 0 0 53 58Z" fill="#3B2F2F"/><path d="M67 58A6 6 0 0 0 77 58Z" fill="#3B2F2F"/><ellipse cx="60" cy="82" rx="5" ry="6.5" fill="#8B3A4A" stroke="#3B2F2F" stroke-width="1.8"/></g><path d="M80 18H92L80 32H92" fill="none" stroke="#3B2F2F" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M68 8H76L68 18H76" fill="none" stroke="#3B2F2F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    alternatives: [] },
];
