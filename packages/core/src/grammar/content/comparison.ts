// Comparison content (topic "comparison"): Komparativ (-er) and Superlativ (am ...-sten) of 22 adjectives.
// Only the predicative and adverbial use: «ist größer als», «am größten». No declined attributive forms.
// Ids are positional (see topics.ts): do not reorder or delete entries, only append.

import type { AdjectiveRow, ComparisonGapRow, FixRow, ModuleWord } from '../types';

/** The «Три форми» cards: Komparativ and Superlativ (with «am») of the 22 adjectives. */
export const COMPARISON_ADJECTIVES: readonly AdjectiveRow[] = [
  { adj: 'laut', uk: 'голосний, гучний', komparativ: 'lauter', superlativ: 'am lautesten', why: 'Без умлауту: lauter. Після -t суперлатив з -esten: am lautesten.', traps: [
    { p: 0, text: 'läuter', why: 'У laut умлаут не ставиться: lauter.' },
    { p: 1, text: 'am läutesten', why: 'Умлаут у laut не потрібен: am lautesten.' },
    { p: 1, text: 'am lautsten', why: 'Після -t потрібне -esten: am lautesten.' },
  ] },
  { adj: 'billig', uk: 'дешевий', komparativ: 'billiger', superlativ: 'am billigsten', why: 'Просто -er. Після -ig суперлатив з -sten, без e: am billigsten.', traps: [
    { p: 0, text: 'billigter', why: 'Після -ig просто -er: billiger.' },
    { p: 1, text: 'am billigesten', why: 'Після -ig не -esten: am billigsten.' },
  ] },
  { adj: 'schön', uk: 'гарний', komparativ: 'schöner', superlativ: 'am schönsten', why: 'Умлаут ö уже є, тому тільки -er і am schönsten (-sten).', traps: [
    { p: 0, text: 'schönner', why: 'Одна n: schöner.' },
    { p: 1, text: 'am schönesten', why: 'Після -n суперлатив з -sten: am schönsten.' },
  ] },
  { adj: 'gut', uk: 'добрий, хороший', komparativ: 'besser', superlativ: 'am besten', why: 'Нерегулярний: besser, am besten. Не guter і не am gutesten.', traps: [
    { p: 0, text: 'guter', why: 'Порівняння дає besser, не guter.' },
    { p: 1, text: 'am gutesten', why: 'Нерегулярна форма: am besten.' },
  ] },
  { adj: 'viel', uk: 'багато', komparativ: 'mehr', superlativ: 'am meisten', why: 'Нерегулярний: mehr, am meisten. Не vieler і не am vielsten.', traps: [
    { p: 0, text: 'vieler', why: 'Це відмінювання; порівняння дає mehr.' },
    { p: 1, text: 'am vielsten', why: 'Нерегулярна форма: am meisten.' },
  ] },
  { adj: 'gern', uk: 'охоче, із задоволенням', komparativ: 'lieber', superlativ: 'am liebsten', why: 'Нерегулярний, як gut і viel: lieber, am liebsten.', traps: [
    { p: 0, text: 'gerner', why: 'Порівняння дає lieber.' },
    { p: 1, text: 'am gernsten', why: 'Нерегулярна форма: am liebsten.' },
  ] },
  { adj: 'alt', uk: 'старий', komparativ: 'älter', superlativ: 'am ältesten', why: 'Коротке a → ä: älter. Після -t суперлатив з -esten.', traps: [
    { p: 0, text: 'alter', why: 'Без умлауту не можна: älter.' },
    { p: 1, text: 'am altesten', why: 'Потрібен умлаут: am ältesten.' },
  ] },
  { adj: 'jung', uk: 'молодий', komparativ: 'jünger', superlativ: 'am jüngsten', why: 'Коротке u → ü: jünger. Після -g суперлатив з -sten: am jüngsten.', traps: [
    { p: 0, text: 'junger', why: 'Потрібен умлаут: jünger.' },
    { p: 1, text: 'am jungsten', why: 'Потрібен умлаут: am jüngsten.' },
  ] },
  { adj: 'groß', uk: 'великий, високий (на зріст)', komparativ: 'größer', superlativ: 'am größten', why: 'groß → größer (умлаут). Виняток у суперлативі: am größten, без -esten.', traps: [
    { p: 0, text: 'groser', why: 'Потрібен умлаут: größer.' },
    { p: 1, text: 'am größesten', why: 'Для groß виняток: am größten.' },
  ] },
  { adj: 'klein', uk: 'маленький', komparativ: 'kleiner', superlativ: 'am kleinsten', why: 'Без умлауту: kleiner. Суперлатив з -sten: am kleinsten.', traps: [
    { p: 0, text: 'kleinner', why: 'Одна n: kleiner.' },
    { p: 1, text: 'am kleinesten', why: 'Після -n суперлатив з -sten: am kleinsten.' },
  ] },
  { adj: 'lang', uk: 'довгий', komparativ: 'länger', superlativ: 'am längsten', why: 'Коротке a → ä: länger. Суперлатив з -sten: am längsten.', traps: [
    { p: 0, text: 'langer', why: 'Це закінчення прикметника; порівняння дає länger.' },
    { p: 1, text: 'am langesten', why: 'Після -g суперлатив з -sten: am längsten.' },
  ] },
  { adj: 'kurz', uk: 'короткий', komparativ: 'kürzer', superlativ: 'am kürzesten', why: 'Коротке u → ü: kürzer. Після -z суперлатив з -esten: am kürzesten.', traps: [
    { p: 0, text: 'kurzer', why: 'Без умлауту і з закінченням: kürzer.' },
    { p: 1, text: 'am kürzsten', why: 'Після -z потрібне -esten: am kürzesten.' },
  ] },
  { adj: 'warm', uk: 'теплий', komparativ: 'wärmer', superlativ: 'am wärmsten', why: 'Коротке a → ä: wärmer. Суперлатив з -sten: am wärmsten.', traps: [
    { p: 0, text: 'warmer', why: 'Бракує умлауту: wärmer.' },
    { p: 1, text: 'am wärmesten', why: 'Після -m суперлатив з -sten: am wärmsten.' },
  ] },
  { adj: 'kalt', uk: 'холодний', komparativ: 'kälter', superlativ: 'am kältesten', why: 'Коротке a → ä: kälter. Після -t суперлатив з -esten: am kältesten.', traps: [
    { p: 0, text: 'kalter', why: 'Потрібен умлаут: kälter.' },
    { p: 1, text: 'am kaltesten', why: 'Потрібен умлаут: am kältesten.' },
  ] },
  { adj: 'teuer', uk: 'дорогий', komparativ: 'teurer', superlativ: 'am teuersten', why: 'e випадає перед -er: teurer. Суперлатив: am teuersten (e лишається).', traps: [
    { p: 0, text: 'teuerer', why: 'Другий e зайвий: teurer.' },
    { p: 1, text: 'am teuresten', why: 'Е лишається: am teuersten.' },
  ] },
  { adj: 'hoch', uk: 'високий', komparativ: 'höher', superlativ: 'am höchsten', why: 'hoch: умлаут ö, а c у Komparativ випадає: höher, am höchsten.', traps: [
    { p: 0, text: 'hocher', why: 'Потрібен умлаут: höher.' },
    { p: 1, text: 'am hochsten', why: 'Потрібен умлаут: am höchsten.' },
  ] },
  { adj: 'nah', uk: 'близький', komparativ: 'näher', superlativ: 'am nächsten', why: 'Коротке a → ä: näher. Суперлатив нерегулярний: am nächsten.', traps: [
    { p: 0, text: 'naher', why: 'Потрібен умлаут: näher.' },
    { p: 1, text: 'am nahesten', why: 'Суперлатив: am nächsten.' },
  ] },
  { adj: 'schnell', uk: 'швидкий', komparativ: 'schneller', superlativ: 'am schnellsten', why: 'Без умлауту: schneller. Суперлатив з -sten, без e: am schnellsten.', traps: [
    { p: 0, text: 'schnöller', why: 'Умлаут тут не ставиться: schneller.' },
    { p: 1, text: 'am schnellesten', why: 'Після -ll суперлатив з -sten: am schnellsten.' },
  ] },
  { adj: 'langsam', uk: 'повільний', komparativ: 'langsamer', superlativ: 'am langsamsten', why: 'Без умлауту: langsamer. Суперлатив з -sten: am langsamsten.', traps: [
    { p: 0, text: 'langsammer', why: 'Одна m: langsamer.' },
    { p: 1, text: 'am langsamesten', why: 'Після -m суперлатив з -sten: am langsamsten.' },
  ] },
  { adj: 'stark', uk: 'сильний, міцний', komparativ: 'stärker', superlativ: 'am stärksten', why: 'Коротке a → ä: stärker. Суперлатив з -sten: am stärksten.', traps: [
    { p: 0, text: 'starker', why: 'Це закінчення прикметника; порівняння дає stärker.' },
    { p: 1, text: 'am stärkesten', why: 'Після -k суперлатив з -sten: am stärksten.' },
  ] },
  { adj: 'dunkel', uk: 'темний', komparativ: 'dunkler', superlativ: 'am dunkelsten', why: 'e випадає перед -er: dunkler. У суперлативі e лишається: am dunkelsten.', traps: [
    { p: 0, text: 'dunkeler', why: 'Е випадає: dunkler.' },
    { p: 1, text: 'am dunklesten', why: 'У суперлативі e лишається: am dunkelsten.' },
  ] },
  { adj: 'interessant', uk: 'цікавий', komparativ: 'interessanter', superlativ: 'am interessantesten', why: 'Без умлауту: interessanter. Після -t суперлатив з -esten.', traps: [
    { p: 0, text: 'interessanster', why: 'Зайве -st: interessanter.' },
    { p: 1, text: 'am interessantsten', why: 'Після -t потрібне -esten: am interessantesten.' },
  ] },
];

/** «Порівняй»: the German cue is in brackets right after the gap. 0 = Komparativ rows, 1 = Superlativ rows. */
export const COMPARISON_SENTENCES: readonly ComparisonGapRow[] = [
  { adj: 'laut', p: 0, de: 'Der Nachbar spricht heute ___ (laut) als früher.', answer: 'lauter', also: [], uk: 'Сусід сьогодні говорить голосніше, ніж раніше.', why: 'laut → lauter: без умлауту, просто -er.', traps: [{ text: 'läuter', why: 'У laut умлаут не ставиться: lauter.' }] },
  { adj: 'billig', p: 0, de: 'Der Bus ist ___ (billig) als das Taxi.', answer: 'billiger', also: [], uk: 'Автобус дешевший за таксі.', why: 'billig → billiger: після -ig просто -er.', traps: [{ text: 'billigter', why: 'Після -ig просто -er: billiger.' }] },
  { adj: 'schön', p: 0, de: 'Das Wetter heute ist ___ (schön) als gestern.', answer: 'schöner', also: [], uk: 'Сьогодні погода гарніша, ніж учора.', why: 'schön → schöner: умлаут уже є, додаємо -er.', traps: [{ text: 'schönner', why: 'Одна n: schöner.' }] },
  { adj: 'gut', p: 0, de: 'Mein Deutsch ist heute ___ (gut) als letzte Woche.', answer: 'besser', also: [], uk: 'Моя німецька сьогодні краща, ніж минулого тижня.', why: 'gut → besser: нерегулярна форма.', traps: [{ text: 'guter', why: 'Порівняння дає besser, не guter.' }] },
  { adj: 'viel', p: 0, de: 'Er arbeitet ___ (viel) als ich.', answer: 'mehr', also: [], uk: 'Він працює більше, ніж я.', why: 'viel → mehr: нерегулярна форма.', traps: [{ text: 'vieler', why: 'Це відмінювання; порівняння дає mehr.' }] },
  { adj: 'gern', p: 0, de: 'Ich trinke ___ (gern) Tee als Kaffee.', answer: 'lieber', also: [], uk: 'Я більше люблю чай, ніж каву.', why: 'gern → lieber: нерегулярна форма, як gut і viel.', traps: [{ text: 'gerner', why: 'Порівняння дає lieber.' }] },
  { adj: 'alt', p: 0, de: 'Mein Großvater ist ___ (alt) als meine Oma.', answer: 'älter', also: [], uk: 'Мій дідусь старший за бабусю.', why: 'alt → älter: коротке a отримує умлаут ä.', traps: [{ text: 'alter', why: 'Без умлауту не можна: älter.' }] },
  { adj: 'jung', p: 0, de: 'Meine Schwester ist ___ (jung) als ich.', answer: 'jünger', also: [], uk: 'Моя сестра молодша за мене.', why: 'jung → jünger: коротке u отримує умлаут ü.', traps: [{ text: 'junger', why: 'Потрібен умлаут: jünger.' }] },
  { adj: 'groß', p: 0, de: 'Mein Bruder ist ___ (groß) als ich.', answer: 'größer', also: [], uk: 'Мій брат вищий за мене.', why: 'groß → größer: коротке o отримує умлаут ö.', traps: [{ text: 'groser', why: 'Потрібен умлаут: größer.' }] },
  { adj: 'klein', p: 0, de: 'Unsere Küche ist ___ (klein) als das Wohnzimmer.', answer: 'kleiner', also: [], uk: 'Наша кухня менша за вітальню.', why: 'klein → kleiner: без умлауту, просто -er.', traps: [{ text: 'kleinner', why: 'Одна n: kleiner.' }] },
  { adj: 'lang', p: 0, de: 'Der Tag im Sommer ist ___ (lang) als im Winter.', answer: 'länger', also: [], uk: 'Літній день довший, ніж зимовий.', why: 'lang → länger: коротке a отримує умлаут ä.', traps: [{ text: 'langer', why: 'Це закінчення прикметника; порівняння дає länger.' }] },
  { adj: 'kurz', p: 0, de: 'Mein Haar ist jetzt ___ (kurz) als im Sommer.', answer: 'kürzer', also: [], uk: 'Моє волосся тепер коротше, ніж улітку.', why: 'kurz → kürzer: коротке u отримує умлаут ü.', traps: [{ text: 'kurzer', why: 'Без умлауту і з закінченням: kürzer.' }] },
  { adj: 'warm', p: 0, de: 'Im Süden ist es ___ (warm) als im Norden.', answer: 'wärmer', also: [], uk: 'На півдні тепліше, ніж на півночі.', why: 'warm → wärmer: коротке a отримує умлаут ä.', traps: [{ text: 'warmer', why: 'Бракує умлауту: wärmer.' }] },
  { adj: 'kalt', p: 0, de: 'Im Dezember ist es ___ (kalt) als im September.', answer: 'kälter', also: [], uk: 'У грудні холодніше, ніж у вересні.', why: 'kalt → kälter: коротке a отримує умлаут ä.', traps: [{ text: 'kalter', why: 'Потрібен умлаут: kälter.' }] },
  { adj: 'teuer', p: 0, de: 'Das Hotel ist ___ (teuer) als das Hostel.', answer: 'teurer', also: [], uk: 'Готель дорожчий за хостел.', why: 'teuer → teurer: e випадає перед -er.', traps: [{ text: 'teuerer', why: 'Другий e зайвий: teurer.' }] },
  { adj: 'hoch', p: 0, de: 'Der Berg ist ___ (hoch) als der Hügel.', answer: 'höher', also: [], uk: 'Гора вища за пагорб.', why: 'hoch → höher: умлаут ö, а c випадає.', traps: [{ text: 'hocher', why: 'Потрібен умлаут: höher.' }] },
  { adj: 'nah', p: 0, de: 'Die Bäckerei ist ___ (nah) als der Supermarkt.', answer: 'näher', also: [], uk: 'Пекарня ближча, ніж супермаркет.', why: 'nah → näher: коротке a отримує умлаут ä.', traps: [{ text: 'naher', why: 'Потрібен умлаут: näher.' }] },
  { adj: 'schnell', p: 0, de: 'Das Auto fährt ___ (schnell) als das Fahrrad.', answer: 'schneller', also: [], uk: 'Автомобіль їде швидше, ніж велосипед.', why: 'schnell: без умлауту, просто -er.', traps: [{ text: 'schnöller', why: 'Умлаут тут не ставиться: schneller.' }] },
  { adj: 'langsam', p: 0, de: 'Die Schildkröte ist ___ (langsam) als der Hase.', answer: 'langsamer', also: [], uk: 'Черепаха повільніша за зайця.', why: 'langsam: без умлауту, просто -er.', traps: [{ text: 'langsammer', why: 'Одна m: langsamer.' }] },
  { adj: 'stark', p: 0, de: 'Der Kaffee ist heute ___ (stark) als gestern.', answer: 'stärker', also: [], uk: 'Кава сьогодні міцніша, ніж учора.', why: 'stark → stärker: коротке a отримує умлаут ä.', traps: [{ text: 'starker', why: 'Це закінчення прикметника; порівняння дає stärker.' }] },
  { adj: 'dunkel', p: 0, de: 'Am Abend ist der Himmel ___ (dunkel) als am Morgen.', answer: 'dunkler', also: [], uk: 'Увечері небо темніше, ніж вранці.', why: 'dunkel → dunkler: e випадає перед -er.', traps: [{ text: 'dunkeler', why: 'Е випадає: dunkler.' }] },
  { adj: 'interessant', p: 0, de: 'Das Buch ist ___ (interessant) als der Film.', answer: 'interessanter', also: [], uk: 'Книжка цікавіша за фільм.', why: 'interessant: без умлауту, просто -er.', traps: [{ text: 'interessanster', why: 'Зайве -st: interessanter.' }] },
  { adj: 'gern', p: 1, de: 'Von allen Speisen esse ich ___ (gern) Pizza.', answer: 'am liebsten', also: [], uk: 'З усіх страв я найбільше люблю піцу.', why: 'gern → am liebsten: нерегулярний суперлатив.', traps: [{ text: 'am gernsten', why: 'Нерегулярна форма: am liebsten.' }] },
  { adj: 'gut', p: 1, de: 'Von allen Schülern spricht Anna ___ (gut) Deutsch.', answer: 'am besten', also: [], uk: 'З усіх учнів Анна найкраще говорить по-німецьки.', why: 'gut → am besten: нерегулярний суперлатив.', traps: [{ text: 'am gutesten', why: 'Нерегулярна форма: am besten.' }] },
  { adj: 'viel', p: 1, de: 'Im Sommer arbeite ich ___ (viel).', answer: 'am meisten', also: [], uk: 'Влітку я працюю найбільше.', why: 'viel → am meisten: нерегулярний суперлатив.', traps: [{ text: 'am vielsten', why: 'Нерегулярна форма: am meisten.' }] },
  { adj: 'gut', p: 1, de: 'Welches Restaurant ist ___ (gut) in der Stadt?', answer: 'am besten', also: [], uk: 'Який ресторан у місті найкращий?', why: 'gut → am besten: нерегулярний суперлатив.', traps: [{ text: 'am guten', why: 'Суперлатив: am besten, без закінчення -en.' }] },
  { adj: 'viel', p: 1, de: 'Wer hat in der Klasse ___ (viel) gelernt?', answer: 'am meisten', also: [], uk: 'Хто в класі найбільше вчився?', why: 'viel → am meisten: нерегулярний суперлатив.', traps: [{ text: 'am mehrsten', why: 'Від mehr суперлатив не утворюється: am meisten.' }] },
  { adj: 'gern', p: 1, de: 'Im Herbst trinke ich ___ (gern) Tee.', answer: 'am liebsten', also: [], uk: 'Восени я найбільше люблю пити чай.', why: 'gern → am liebsten: нерегулярний суперлатив.', traps: [{ text: 'am gernesten', why: 'Нерегулярна форма: am liebsten.' }] },
  { adj: 'jung', p: 1, de: 'Wer ist in der Familie ___ (jung)?', answer: 'am jüngsten', also: [], uk: 'Хто в родині наймолодший?', why: 'jung → am jüngsten: умлаут ü і суфікс -sten.', traps: [{ text: 'am jungsten', why: 'Потрібен умлаут: am jüngsten.' }] },
  { adj: 'alt', p: 1, de: 'Mein Opa ist ___ (alt) in unserer Familie.', answer: 'am ältesten', also: [], uk: 'Мій дідусь найстарший у нашій родині.', why: 'alt → am ältesten: умлаут і -esten після -t.', traps: [{ text: 'am altesten', why: 'Потрібен умлаут: am ältesten.' }] },
  { adj: 'groß', p: 1, de: 'Der Pazifik ist ___ (groß) von allen Ozeanen.', answer: 'am größten', also: [], uk: 'Тихий океан найбільший із усіх океанів.', why: 'groß → am größten: виняток, без -esten.', traps: [{ text: 'am größesten', why: 'Для groß виняток: am größten.' }] },
  { adj: 'laut', p: 1, de: 'In der Disko ist die Musik ___ (laut).', answer: 'am lautesten', also: [], uk: 'У дискотеці музика найгучніша.', why: 'laut → am lautesten: без умлауту, -esten після -t.', traps: [{ text: 'am lautsten', why: 'Після -t потрібне -esten: am lautesten.' }] },
  { adj: 'kurz', p: 1, de: 'Welcher Monat ist ___ (kurz)?', answer: 'am kürzesten', also: [], uk: 'Який місяць найкоротший?', why: 'kurz → am kürzesten: умлаут ü і -esten після -z.', traps: [{ text: 'am kurzesten', why: 'Потрібен умлаут: am kürzesten.' }] },
  { adj: 'kalt', p: 1, de: 'Im Winter ist es ___ (kalt).', answer: 'am kältesten', also: [], uk: 'Взимку найхолодніше.', why: 'kalt → am kältesten: умлаут ä і -esten після -t.', traps: [{ text: 'am kaltesten', why: 'Потрібен умлаут: am kältesten.' }] },
  { adj: 'billig', p: 1, de: 'Dieses Geschäft ist ___ (billig) in der Stadt.', answer: 'am billigsten', also: [], uk: 'Цей магазин найдешевший у місті.', why: 'billig → am billigsten: після -ig суфікс -sten.', traps: [{ text: 'am billigesten', why: 'Після -ig не -esten: am billigsten.' }] },
  { adj: 'schön', p: 1, de: 'Der Park ist im Frühling ___ (schön).', answer: 'am schönsten', also: [], uk: 'Навесні парк найгарніший.', why: 'schön → am schönsten: умлаут уже є, додаємо -sten.', traps: [{ text: 'am meisten schön', why: 'Суперлатив: am schönsten, а не am meisten.' }] },
  { adj: 'schnell', p: 1, de: 'Der ICE ist ___ (schnell) von allen Zügen.', answer: 'am schnellsten', also: [], uk: 'ICE найшвидший із усіх потягів.', why: 'schnell → am schnellsten: без умлауту, суфікс -sten.', traps: [{ text: 'am schnellesten', why: 'Після -ll суфікс -sten: am schnellsten.' }] },
  { adj: 'teuer', p: 1, de: 'Dieses Auto ist ___ (teuer) im Autohaus.', answer: 'am teuersten', also: [], uk: 'Ця машина в автосалоні найдорожча.', why: 'teuer → am teuersten: e лишається, суфікс -sten.', traps: [{ text: 'am teuresten', why: 'Е лишається: am teuersten.' }] },
  { adj: 'interessant', p: 1, de: 'Welches Fach ist für dich ___ (interessant)?', answer: 'am interessantesten', also: [], uk: 'Який предмет тобі найцікавіший?', why: 'interessant (-t) → am interessantesten: суфікс -esten.', traps: [{ text: 'am interessantsten', why: 'Після -t потрібне -esten.' }] },
  { adj: 'nah', p: 1, de: 'Welche Haltestelle ist ___ (nah)?', answer: 'am nächsten', also: [], uk: 'Яка зупинка найближча?', why: 'nah → am nächsten: нерегулярний суперлатив з умлаутом.', traps: [{ text: 'am nahesten', why: 'Суперлатив: am nächsten.' }] },
];

/** «Переклади»: no German cue; the Ukrainian sentence decides the form. */
export const COMPARISON_TRANSLATE: readonly ComparisonGapRow[] = [
  { adj: 'schnell', p: 0, de: 'Der Zug ist ___ als der Bus.', answer: 'schneller', also: [], uk: 'Потяг швидший за автобус.', why: 'schnell → schneller: без умлауту, просто -er.', traps: [{ text: 'schnöller', why: 'Умлаут тут не ставиться: schneller.' }] },
  { adj: 'teuer', p: 0, de: 'Diese Wohnung ist ___ als meine.', answer: 'teurer', also: [], uk: 'Ця квартира дорожча за мою.', why: 'teuer → teurer: e випадає перед -er.', traps: [{ text: 'teuerer', why: 'Другий e зайвий: teurer.' }] },
  { adj: 'kalt', p: 0, de: 'Im Winter ist es ___ als im Herbst.', answer: 'kälter', also: [], uk: 'Взимку холодніше, ніж восени.', why: 'kalt → kälter: коротке a отримує умлаут ä.', traps: [{ text: 'kalter', why: 'Потрібен умлаут: kälter.' }] },
  { adj: 'alt', p: 1, de: 'Diese Straße ist ___ in der Stadt.', answer: 'am ältesten', also: [], uk: 'Ця вулиця найстаріша в місті.', why: 'alt → am ältesten: умлаут і -esten після -t.', traps: [{ text: 'am altesten', why: 'Потрібен умлаут: am ältesten.' }] },
  { adj: 'gut', p: 0, de: 'Er spricht ___ Deutsch als ich.', answer: 'besser', also: [], uk: 'Він краще говорить по-німецьки, ніж я.', why: 'gut → besser: нерегулярна форма.', traps: [{ text: 'guter', why: 'Порівняння дає besser, не guter.' }] },
  { adj: 'viel', p: 0, de: 'Ich schlafe ___ als du.', answer: 'mehr', also: [], uk: 'Я сплю більше, ніж ти.', why: 'viel → mehr: нерегулярна форма.', traps: [{ text: 'vieler', why: 'Порівняння дає mehr, не vieler.' }] },
  { adj: 'gern', p: 0, de: 'Ich esse ___ Sushi als Pizza.', answer: 'lieber', also: [], uk: 'Я радше їм суші, ніж піцу.', why: 'gern → lieber: нерегулярна форма.', traps: [{ text: 'gerner', why: 'Порівняння дає lieber.' }] },
  { adj: 'groß', p: 0, de: 'Mein Vater ist ___ als ich.', answer: 'größer', also: [], uk: 'Мій тато вищий за мене.', why: 'groß → größer: коротке o отримує умлаут ö.', traps: [{ text: 'groser', why: 'Потрібен умлаут: größer.' }] },
  { adj: 'jung', p: 0, de: 'Sie ist ___ als ihr Bruder.', answer: 'jünger', also: [], uk: 'Вона молодша за свого брата.', why: 'jung → jünger: коротке u отримує умлаут ü.', traps: [{ text: 'junger', why: 'Потрібен умлаут: jünger.' }] },
  { adj: 'klein', p: 0, de: 'Unsere Küche ist ___ als das Wohnzimmer.', answer: 'kleiner', also: [], uk: 'Наша кухня менша за вітальню.', why: 'klein → kleiner: без умлауту, просто -er.', traps: [{ text: 'kleinner', why: 'Одна n: kleiner.' }] },
  { adj: 'lang', p: 0, de: 'Der Tag ist heute ___ als gestern.', answer: 'länger', also: [], uk: 'Сьогодні день довший, ніж учора.', why: 'lang → länger: коротке a отримує умлаут ä.', traps: [{ text: 'langer', why: 'Це закінчення прикметника; порівняння дає länger.' }] },
  { adj: 'kurz', p: 0, de: 'Mein Weg ist ___ als deiner.', answer: 'kürzer', also: [], uk: 'Мій шлях коротший, ніж твій.', why: 'kurz → kürzer: коротке u отримує умлаут ü.', traps: [{ text: 'kurzer', why: 'Без умлауту і з закінченням: kürzer.' }] },
  { adj: 'warm', p: 0, de: 'In Lissabon ist es ___ als in Berlin.', answer: 'wärmer', also: [], uk: 'У Лісабоні тепліше, ніж у Берліні.', why: 'warm → wärmer: коротке a отримує умлаут ä.', traps: [{ text: 'warmer', why: 'Бракує умлауту: wärmer.' }] },
  { adj: 'hoch', p: 0, de: 'Der Turm ist ___ als das Haus.', answer: 'höher', also: ['größer'], uk: 'Вежа вища за будинок.', why: 'hoch → höher: умлаут ö, а c випадає.', traps: [{ text: 'hocher', why: 'Потрібен умлаут: höher.' }] },
  { adj: 'nah', p: 0, de: 'Die Schule ist ___ als der Park.', answer: 'näher', also: [], uk: 'Школа ближча за парк.', why: 'nah → näher: коротке a отримує умлаут ä.', traps: [{ text: 'naher', why: 'Потрібен умлаут: näher.' }] },
  { adj: 'stark', p: 0, de: 'Dieser Tee ist ___ als der andere.', answer: 'stärker', also: [], uk: 'Цей чай міцніший, ніж той.', why: 'stark → stärker: коротке a отримує умлаут ä.', traps: [{ text: 'starker', why: 'Це закінчення прикметника; порівняння дає stärker.' }] },
  { adj: 'dunkel', p: 0, de: 'Die Nacht ist ___ als der Abend.', answer: 'dunkler', also: [], uk: 'Ніч темніша, ніж вечір.', why: 'dunkel → dunkler: e випадає перед -er.', traps: [{ text: 'dunkeler', why: 'Е випадає: dunkler.' }] },
  { adj: 'langsam', p: 0, de: 'Mein Laptop ist ___ als deiner.', answer: 'langsamer', also: [], uk: 'Мій ноутбук повільніший за твій.', why: 'langsam: без умлауту, просто -er.', traps: [{ text: 'langsammer', why: 'Одна m: langsamer.' }] },
  { adj: 'interessant', p: 0, de: 'Diese Vorlesung ist ___ als die letzte.', answer: 'interessanter', also: [], uk: 'Ця лекція цікавіша за минулу.', why: 'interessant: без умлауту, просто -er.', traps: [{ text: 'interessanster', why: 'Зайве -st: interessanter.' }] },
  { adj: 'billig', p: 0, de: 'Hier ist alles ___ als im Zentrum.', answer: 'billiger', also: ['günstiger'], uk: 'Тут усе дешевше, ніж у центрі.', why: 'billig → billiger: після -ig просто -er.', traps: [{ text: 'billigter', why: 'Після -ig просто -er: billiger.' }] },
  { adj: 'schön', p: 0, de: 'Dieses Bild ist ___ als das andere.', answer: 'schöner', also: [], uk: 'Ця картина гарніша за ту.', why: 'schön → schöner: умлаут уже є, додаємо -er.', traps: [{ text: 'schönner', why: 'Одна n: schöner.' }] },
  { adj: 'laut', p: 0, de: 'Mein Nachbar spricht ___ als ich.', answer: 'lauter', also: [], uk: 'Мій сусід говорить голосніше за мене.', why: 'laut → lauter: без умлауту, просто -er.', traps: [{ text: 'läuter', why: 'У laut умлаут не ставиться: lauter.' }] },
  { adj: 'schnell', p: 1, de: 'Dieser Zug fährt ___ in Deutschland.', answer: 'am schnellsten', also: [], uk: 'Цей поїзд їде найшвидше в Німеччині.', why: 'schnell → am schnellsten: без умлауту, суфікс -sten.', traps: [{ text: 'am schnellesten', why: 'Після -ll суфікс -sten: am schnellsten.' }] },
  { adj: 'teuer', p: 1, de: 'Diese Tasche kostet im Laden ___.', answer: 'am teuersten', also: [], uk: 'Ця сумка коштує найдорожче в магазині.', why: 'teuer → am teuersten: e лишається, суфікс -sten.', traps: [{ text: 'am teuresten', why: 'Е лишається: am teuersten.' }] },
  { adj: 'interessant', p: 1, de: 'Dieses Buch ist ___ von allen.', answer: 'am interessantesten', also: [], uk: 'Ця книжка найцікавіша з усіх.', why: 'interessant (-t) → am interessantesten: суфікс -esten.', traps: [{ text: 'am interessantsten', why: 'Після -t потрібне -esten.' }] },
];

/** «Виправ помилку»: one mistake per sentence; key = the adjective, p 0 = Komparativ, 1 = Superlativ. */
export const COMPARISON_FIX: readonly FixRow[] = [
  { key: 'groß', p: 0, wrong: 'Mein Bruder ist mehr groß als ich.', right: 'Mein Bruder ist größer als ich.', also: [], uk: 'Мій брат вищий за мене.', why: 'Порівняння: größer. Слово mehr із groß не ставиться.' },
  { key: 'gut', p: 0, wrong: 'Mein Deutsch ist heute guter als gestern.', right: 'Mein Deutsch ist heute besser als gestern.', also: [], uk: 'Моя німецька сьогодні краща, ніж учора.', why: 'gut → besser: нерегулярна форма, не guter.' },
  { key: 'groß', p: 0, wrong: 'Er ist größer wie ich.', right: 'Er ist größer als ich.', also: [], uk: 'Він вищий за мене.', why: 'Після Komparativ пишемо als, а wie означає «як» (так само).' },
  { key: 'alt', p: 0, wrong: 'Mein Opa ist alter als meine Oma.', right: 'Mein Opa ist älter als meine Oma.', also: [], uk: 'Мій дідусь старший за бабусю.', why: 'alt → älter: коротке a отримує умлаут ä.' },
  { key: 'laut', p: 1, wrong: 'In der Disko ist die Musik am läutesten.', right: 'In der Disko ist die Musik am lautesten.', also: [], uk: 'У дискотеці музика найгучніша.', why: 'laut має без умлауту: am lautesten.' },
  { key: 'teuer', p: 0, wrong: 'Das Hotel ist teuerer als das Hostel.', right: 'Das Hotel ist teurer als das Hostel.', also: [], uk: 'Готель дорожчий за хостел.', why: 'teuer: e випадає перед -er, тому teurer.' },
  { key: 'viel', p: 1, wrong: 'Im Sommer arbeite ich am mehrsten.', right: 'Im Sommer arbeite ich am meisten.', also: [], uk: 'Влітку я працюю найбільше.', why: 'viel → am meisten: суперлатив нерегулярний.' },
  { key: 'gern', p: 0, wrong: 'Ich trinke gerner Tee als Kaffee.', right: 'Ich trinke lieber Tee als Kaffee.', also: [], uk: 'Я більше люблю чай, ніж каву.', why: 'gern → lieber: нерегулярна форма, не gerner.' },
  { key: 'groß', p: 1, wrong: 'Der Pazifik ist am größesten von allen Ozeanen.', right: 'Der Pazifik ist am größten von allen Ozeanen.', also: [], uk: 'Тихий океан найбільший із усіх океанів.', why: 'groß: виняток, суперлатив am größten без -esten.' },
  { key: 'gut', p: 1, wrong: 'Von allen Schülern spricht Anna am gutesten Deutsch.', right: 'Von allen Schülern spricht Anna am besten Deutsch.', also: [], uk: 'Анна найкраще говорить по-німецьки з усіх учнів.', why: 'gut → am besten: нерегулярний суперлатив.' },
  { key: 'kalt', p: 1, wrong: 'Im Winter ist es am kaltesten.', right: 'Im Winter ist es am kältesten.', also: [], uk: 'Взимку найхолодніше.', why: 'kalt: умлаут ä і -esten після -t, тобто am kältesten.' },
  { key: 'schön', p: 1, wrong: 'Der Park ist im Frühling am meisten schön.', right: 'Der Park ist im Frühling am schönsten.', also: [], uk: 'Навесні парк найгарніший.', why: 'Суперлатив: am schönsten, а не am meisten schön.' },
  { key: 'billig', p: 1, wrong: 'Dieses Geschäft ist am billigesten in der Stadt.', right: 'Dieses Geschäft ist am billigsten in der Stadt.', also: [], uk: 'Цей магазин найдешевший у місті.', why: 'billig (-ig) → am billigsten: суфікс -sten, без e.' },
  { key: 'hoch', p: 0, wrong: 'Der Turm ist hocher als das Haus.', right: 'Der Turm ist höher als das Haus.', also: [], uk: 'Вежа вища за будинок.', why: 'hoch → höher: коротке o отримує умлаут ö.' },
  { key: 'hoch', p: 1, wrong: 'Der Mont Blanc ist am hochsten in den Alpen.', right: 'Der Mont Blanc ist am höchsten in den Alpen.', also: [], uk: 'Монблан найвищий в Альпах.', why: 'hoch → am höchsten: умлаут ö є і в суперлативі.' },
  { key: 'jung', p: 0, wrong: 'Meine Schwester ist junger als ich.', right: 'Meine Schwester ist jünger als ich.', also: [], uk: 'Моя сестра молодша за мене.', why: 'jung → jünger: коротке u отримує умлаут ü.' },
  { key: 'nah', p: 0, wrong: 'Die Apotheke ist naher als der Park.', right: 'Die Apotheke ist näher als der Park.', also: [], uk: 'Аптека ближча, ніж парк.', why: 'nah → näher: коротке a отримує умлаут ä.' },
  { key: 'schnell', p: 1, wrong: 'Der ICE fährt am schnellesten.', right: 'Der ICE fährt am schnellsten.', also: [], uk: 'ICE їде найшвидше.', why: 'schnell: суфікс -sten, без e (після -ll).' },
  { key: 'dunkel', p: 0, wrong: 'Der Himmel wird dunkeler.', right: 'Der Himmel wird dunkler.', also: [], uk: 'Небо темніє.', why: 'dunkel → dunkler: e випадає перед -er.' },
  { key: 'interessant', p: 1, wrong: 'Welches Fach ist für dich am interessantsten?', right: 'Welches Fach ist für dich am interessantesten?', also: [], uk: 'Який предмет тобі найцікавіший?', why: 'interessant (-t) → am interessantesten: суфікс -esten.' },
];

/** Module words: one card per adjective (the Ukrainian side is the main meaning), plus «als» and «so … wie». */
export const COMPARISON_WORDS: readonly ModuleWord[] = [
  { id: 'cp-w-000', de: 'laut', uk: 'голосний', group: 'words', note: 'lauter · am lautesten' },
  { id: 'cp-w-001', de: 'billig', uk: 'дешевий', group: 'words', note: 'billiger · am billigsten' },
  { id: 'cp-w-002', de: 'schön', uk: 'гарний', group: 'words', note: 'schöner · am schönsten' },
  { id: 'cp-w-003', de: 'gut', uk: 'добрий', group: 'words', note: 'besser · am besten' },
  { id: 'cp-w-004', de: 'viel', uk: 'багато', group: 'words', note: 'mehr · am meisten' },
  { id: 'cp-w-005', de: 'gern', uk: 'охоче', group: 'words', note: 'lieber · am liebsten' },
  { id: 'cp-w-006', de: 'alt', uk: 'старий', group: 'words', note: 'älter · am ältesten' },
  { id: 'cp-w-007', de: 'jung', uk: 'молодий', group: 'words', note: 'jünger · am jüngsten' },
  { id: 'cp-w-008', de: 'groß', uk: 'великий', group: 'words', note: 'größer · am größten' },
  { id: 'cp-w-009', de: 'klein', uk: 'маленький', group: 'words', note: 'kleiner · am kleinsten' },
  { id: 'cp-w-010', de: 'lang', uk: 'довгий', group: 'words', note: 'länger · am längsten' },
  { id: 'cp-w-011', de: 'kurz', uk: 'короткий', group: 'words', note: 'kürzer · am kürzesten' },
  { id: 'cp-w-012', de: 'warm', uk: 'теплий', group: 'words', note: 'wärmer · am wärmsten' },
  { id: 'cp-w-013', de: 'kalt', uk: 'холодний', group: 'words', note: 'kälter · am kältesten' },
  { id: 'cp-w-014', de: 'teuer', uk: 'дорогий', group: 'words', note: 'teurer · am teuersten' },
  { id: 'cp-w-015', de: 'hoch', uk: 'високий', group: 'words', note: 'höher · am höchsten' },
  { id: 'cp-w-016', de: 'nah', uk: 'близький', group: 'words', note: 'näher · am nächsten' },
  { id: 'cp-w-017', de: 'schnell', uk: 'швидкий', group: 'words', note: 'schneller · am schnellsten' },
  { id: 'cp-w-018', de: 'langsam', uk: 'повільний', group: 'words', note: 'langsamer · am langsamsten' },
  { id: 'cp-w-019', de: 'stark', uk: 'сильний', group: 'words', note: 'stärker · am stärksten' },
  { id: 'cp-w-020', de: 'dunkel', uk: 'темний', group: 'words', note: 'dunkler · am dunkelsten' },
  { id: 'cp-w-021', de: 'interessant', uk: 'цікавий', group: 'words', note: 'interessanter · am interessantesten' },
  { id: 'cp-w-022', de: 'als', uk: 'ніж', group: 'phrases', note: 'у порівнянні: größer als ich' },
  { id: 'cp-w-023', de: 'so … wie', uk: 'такий самий … як', group: 'phrases', note: 'so schnell wie' },
];
