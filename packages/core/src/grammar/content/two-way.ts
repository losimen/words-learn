// Two-way prepositions content (topic «Wo чи Wohin?»): the pairs, the verb pairs, the tiles, the mistake fixes, the mix of
// all prepositions and the module words. The drawings are content/two-way-scenes.ts. Ids are positional (see
// two-way/items.ts): do not reorder or delete entries, only append.

import type { FixRow, ModuleWord, TwoWayMixRow, TwoWayOrderRow, TwoWayPairRow, TwoWayVerbRow } from '../types';

/** «Пара»: the same noun and preposition as a place and as a direction. */
export const TWO_WAY_PAIRS: readonly TwoWayPairRow[] = [
  {
    prep: 'auf', noun: 'der Tisch',
    lines: [
      { wohin: true, de: 'Ich lege das Buch auf ___ Tisch.', answer: 'den', also: [], uk: 'Я кладу книжку на стіл.', why: 'legen — куди? Wohin → Akkusativ: auf den Tisch.', traps: [{ text: 'dem', why: 'dem — Dativ (де?). legen — куди? → den.' }, { text: 'der', why: 'der — не той артикль: Tisch чоловічого роду, Akkusativ = den.' }] },
      { wohin: false, de: 'Das Buch liegt auf ___ Tisch.', answer: 'dem', also: [], uk: 'Книжка лежить на столі.', why: 'liegen — де? Wo → Dativ: auf dem Tisch.', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). liegen — де? → dem.' }, { text: 'der', why: 'der — Nominativ; після auf стоїть Dativ: dem.' }] },
    ],
  },
  {
    prep: 'an', noun: 'die Wand',
    lines: [
      { wohin: false, de: 'Das Bild hängt ___ Wand.', answer: 'an der', also: [], uk: 'Картина висить на стіні.', why: 'hängen — де? Wo → Dativ: an der Wand (висить на стіні).', traps: [{ text: 'an die', why: 'die — Akkusativ, це рух (куди?). Картина висить де? → der.' }, { text: 'auf der', why: 'auf — на горизонтальному. Стіна вертикальна: an.' }] },
      { wohin: true, de: 'Ich hänge das Bild ___ Wand.', answer: 'an die', also: [], uk: 'Я вішаю картину на стіну.', why: 'hängen — куди? Wohin → Akkusativ: an die Wand (вішаю на стіну).', traps: [{ text: 'an der', why: 'der — Dativ (де?). Вішаю куди? → die.' }, { text: 'auf die', why: 'auf — на горизонтальному. Стіна вертикальна: an.' }] },
    ],
  },
  {
    prep: 'in', noun: 'das Regal',
    lines: [
      { wohin: true, de: 'Ich stelle das Buch ___ Regal.', answer: 'ins', also: ['in das'], uk: 'Я ставлю книжку в стелаж.', why: 'stellen — куди? Wohin → Akkusativ: in das Regal, ins Regal.', traps: [{ text: 'im', why: 'im — Dativ (де?). Ставлю куди? → ins.' }, { text: 'in dem', why: 'in dem — Dativ. Рух у щось: Akkusativ, in das = ins.' }] },
      { wohin: false, de: 'Das Buch steht ___ Regal.', answer: 'im', also: ['in dem'], uk: 'Книжка стоїть у стелажі.', why: 'stehen — де? Wo → Dativ: im Regal, in dem Regal.', traps: [{ text: 'ins', why: 'ins — Akkusativ (куди?). Книжка стоїть де? → im.' }, { text: 'in das', why: 'in das — Akkusativ. Де? → Dativ: in dem = im.' }] },
    ],
  },
  {
    prep: 'auf', noun: 'das Regal',
    lines: [
      { wohin: false, de: 'Die Vase steht auf ___ Regal.', answer: 'dem', also: [], uk: 'Ваза стоїть на стелажі.', why: 'stehen — де? Wo → Dativ: auf dem Regal (на стелажі).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Ваза стоїть де? → dem.' }, { text: 'in dem', why: 'in — всередині. Зверху на стелажі — auf.' }] },
      { wohin: true, de: 'Ich stelle die Vase auf ___ Regal.', answer: 'das', also: [], uk: 'Я ставлю вазу на стелаж.', why: 'stellen — куди? Wohin → Akkusativ: auf das Regal (на стелаж).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Ставлю куди? → das.' }, { text: 'den', why: 'den — Akkusativ чол. Regal середнього роду: das.' }] },
    ],
  },
  {
    prep: 'in', noun: 'die Ukraine',
    lines: [
      { wohin: true, de: 'Wir fliegen ___ Ukraine.', answer: 'in die', also: [], uk: 'Ми летимо в Україну.', why: 'fliegen — куди? Wohin → Akkusativ: in die Ukraine (в Україну).', traps: [{ text: 'in der', why: 'der — Dativ (де?). Летимо куди? → die.' }, { text: 'an die', why: 'an — на вертикальному або біля. До країни — in.' }] },
      { wohin: false, de: 'Ich wohne in ___ Ukraine.', answer: 'der', also: [], uk: 'Я живу в Україні.', why: 'wohnen — де? Wo → Dativ: in der Ukraine (в Україні).', traps: [{ text: 'die', why: 'die — Akkusativ або Nominativ. Де? → Dativ: der.' }, { text: 'in die', why: 'in die — напрям (куди?). Жити де? → der.' }] },
    ],
  },
  {
    prep: 'in', noun: 'die Türkei',
    lines: [
      { wohin: false, de: 'Ein Freund wohnt in ___ Türkei.', answer: 'der', also: [], uk: 'Один друг живе в Туреччині.', why: 'wohnen — де? Wo → Dativ: in der Türkei (у Туреччині).', traps: [{ text: 'die', why: 'die — Nominativ. Де? → Dativ: der.' }, { text: 'in die', why: 'in die — напрям (куди?). Жити де? → der.' }] },
      { wohin: true, de: 'Wir fahren im Sommer ___ Türkei.', answer: 'in die', also: [], uk: 'Влітку ми їдемо в Туреччину.', why: 'fahren — куди? Wohin → Akkusativ: in die Türkei (в Туреччину).', traps: [{ text: 'in der', why: 'der — Dativ (де?). Їдемо куди? → die.' }, { text: 'im', why: 'im — in dem, Dativ (де?). Напрям: in die.' }] },
    ],
  },
  {
    prep: 'zwischen', noun: 'die Kinder',
    lines: [
      { wohin: true, de: 'Ich lege den Ball zwischen ___ Kinder.', answer: 'die', also: [], uk: 'Я кладу м’яч між дітей.', why: 'legen — куди? Wohin → Akkusativ: zwischen die Kinder (між дітей).', traps: [{ text: 'den', why: 'den — Dativ мн. (де?). Кладу куди? → die.' }, { text: 'dem', why: 'dem — Dativ однини. Тут Akkusativ мн.: die.' }] },
      { wohin: false, de: 'Der Ball liegt zwischen ___ Kindern.', answer: 'den', also: [], uk: 'М’яч лежить між дітьми.', why: 'liegen — де? Wo → Dativ мн.: zwischen den Kindern (між дітьми).', traps: [{ text: 'die', why: 'die — Akkusativ мн. Лежить де? → den.' }, { text: 'dem', why: 'dem — Dativ однини. Тут множина: den.' }] },
    ],
  },
  {
    prep: 'auf', noun: 'der Balkon',
    lines: [
      { wohin: false, de: 'Die Blumen stehen auf ___ Balkon.', answer: 'dem', also: [], uk: 'Квіти стоять на балконі.', why: 'stehen — де? Wo → Dativ: auf dem Balkon (на балконі).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Квіти стоять де? → dem.' }, { text: 'an dem', why: 'an — на вертикальному. Балкон горизонтальний: auf.' }] },
      { wohin: true, de: 'Ich stelle die Blumen auf ___ Balkon.', answer: 'den', also: [], uk: 'Я ставлю квіти на балкон.', why: 'stellen — куди? Wohin → Akkusativ: auf den Balkon (на балкон).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Ставлю куди? → den.' }, { text: 'an den', why: 'an — на вертикальному. Балкон горизонтальний: auf.' }] },
    ],
  },
  {
    prep: 'an', noun: 'die Tür',
    lines: [
      { wohin: true, de: 'Ich hänge das Schild ___ Tür.', answer: 'an die', also: [], uk: 'Я вішаю табличку на двері.', why: 'hängen — куди? Wohin → Akkusativ: an die Tür (на двері).', traps: [{ text: 'an der', why: 'der — Dativ (де?). Вішаю куди? → die.' }, { text: 'auf die', why: 'auf — на горизонтальному. Двері вертикальні: an.' }] },
      { wohin: false, de: 'Das Schild hängt ___ Tür.', answer: 'an der', also: [], uk: 'Табличка висить на дверях.', why: 'hängen — де? Wo → Dativ: an der Tür (на дверях).', traps: [{ text: 'an die', why: 'die — Akkusativ (куди?). Табличка висить де? → der.' }, { text: 'auf der', why: 'auf — на горизонтальному. Двері вертикальні: an.' }] },
    ],
  },
  {
    prep: 'hinter', noun: 'der Schrank',
    lines: [
      { wohin: false, de: 'Die Katze sitzt hinter ___ Schrank.', answer: 'dem', also: [], uk: 'Кішка сидить за шафою.', why: 'sitzen — де? Wo → Dativ: hinter dem Schrank (за шафою).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Кішка сидить де? → dem.' }, { text: 'vor dem', why: 'vor — перед. За шафою — hinter.' }] },
      { wohin: true, de: 'Die Katze läuft hinter ___ Schrank.', answer: 'den', also: [], uk: 'Кішка біжить за шафу.', why: 'laufen — куди? Wohin → Akkusativ: hinter den Schrank (за шафу).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Біжить куди? → den.' }, { text: 'vor den', why: 'vor — перед. За шафу — hinter.' }] },
    ],
  },
  {
    prep: 'neben', noun: 'das Bett',
    lines: [
      { wohin: true, de: 'Ich stelle die Lampe neben ___ Bett.', answer: 'das', also: [], uk: 'Я ставлю лампу біля ліжка.', why: 'stellen — куди? Wohin → Akkusativ: neben das Bett (біля ліжка).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Ставлю куди? → das.' }, { text: 'den', why: 'den — Akkusativ чол. Bett середнього роду: das.' }] },
      { wohin: false, de: 'Die Lampe steht neben ___ Bett.', answer: 'dem', also: [], uk: 'Лампа стоїть біля ліжка.', why: 'stehen — де? Wo → Dativ: neben dem Bett (біля ліжка).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Лампа стоїть де? → dem.' }, { text: 'unter dem', why: 'unter — під. Біля ліжка — neben.' }] },
    ],
  },
  {
    prep: 'unter', noun: 'der Baum',
    lines: [
      { wohin: false, de: 'Die Bank steht unter ___ Baum.', answer: 'dem', also: [], uk: 'Лавка стоїть під деревом.', why: 'stehen — де? Wo → Dativ: unter dem Baum (під деревом).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Лавка стоїть де? → dem.' }, { text: 'über dem', why: 'über — над. Під деревом — unter.' }] },
      { wohin: true, de: 'Ich lege die Decke unter ___ Baum.', answer: 'den', also: [], uk: 'Я кладу ковдру під дерево.', why: 'legen — куди? Wohin → Akkusativ: unter den Baum (під дерево).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Кладу куди? → den.' }, { text: 'über den', why: 'über — над. Під дерево — unter.' }] },
    ],
  },
  {
    prep: 'vor', noun: 'das Haus',
    lines: [
      { wohin: true, de: 'Ich stelle das Fahrrad vor ___ Haus.', answer: 'das', also: [], uk: 'Я ставлю велосипед перед будинком.', why: 'stellen — куди? Wohin → Akkusativ: vor das Haus.', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Ставлю куди? → das.' }, { text: 'hinter das', why: 'hinter — за. Перед будинком — vor.' }] },
      { wohin: false, de: 'Das Fahrrad steht vor ___ Haus.', answer: 'dem', also: [], uk: 'Велосипед стоїть перед будинком.', why: 'stehen — де? Wo → Dativ: vor dem Haus (перед будинком).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Велосипед стоїть де? → dem.' }, { text: 'hinter dem', why: 'hinter — за. Перед будинком — vor.' }] },
    ],
  },
  {
    prep: 'über', noun: 'das Sofa',
    lines: [
      { wohin: false, de: 'Die Lampe hängt über ___ Sofa.', answer: 'dem', also: [], uk: 'Лампа висить над диваном.', why: 'hängen — де? Wo → Dativ: über dem Sofa (над диваном).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Лампа висить де? → dem.' }, { text: 'unter dem', why: 'unter — під. Над диваном — über.' }] },
      { wohin: true, de: 'Ich hänge die Lampe über ___ Sofa.', answer: 'das', also: [], uk: 'Я вішаю лампу над диваном.', why: 'hängen — куди? Wohin → Akkusativ: über das Sofa.', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Вішаю куди? → das.' }, { text: 'unter das', why: 'unter — під. Над диваном — über.' }] },
    ],
  },
  {
    prep: 'über', noun: 'die Stadt',
    lines: [
      { wohin: true, de: 'Ein Flugzeug fliegt über ___ Stadt.', answer: 'die', also: [], uk: 'Літак летить над містом.', why: 'Летить через місто, це рух: Wohin → Akkusativ: über die Stadt.', traps: [{ text: 'der', why: 'der — Dativ (де?). Літак летить куди? → die.' }, { text: 'in die', why: 'in — всередину. Над містом — über.' }] },
      { wohin: false, de: 'Über ___ Stadt liegt Nebel.', answer: 'der', also: [], uk: 'Над містом лежить туман.', why: 'liegen — де? Wo → Dativ: über der Stadt (над містом).', traps: [{ text: 'die', why: 'die — Akkusativ (куди?). Туман лежить де? → der.' }, { text: 'unter der', why: 'unter — під. Над містом — über.' }] },
    ],
  },
  {
    prep: 'zwischen', noun: 'die Betten',
    lines: [
      { wohin: false, de: 'Der Hund schläft zwischen ___ Betten.', answer: 'den', also: [], uk: 'Собака спить між ліжками.', why: 'schlafen — де? Wo → Dativ мн.: zwischen den Betten (між ліжками).', traps: [{ text: 'die', why: 'die — Akkusativ мн. Спить де? → den.' }, { text: 'dem', why: 'dem — Dativ однини. Тут множина: den.' }] },
      { wohin: true, de: 'Der Hund legt sich zwischen ___ Betten.', answer: 'die', also: [], uk: 'Собака лягає між ліжка.', why: 'sich legen — куди? Wohin → Akkusativ: zwischen die Betten.', traps: [{ text: 'den', why: 'den — Dativ мн. Лягає куди? → die.' }, { text: 'dem', why: 'dem — Dativ однини. Тут Akkusativ мн.: die.' }] },
    ],
  },
  {
    prep: 'hinter', noun: 'das Bett',
    lines: [
      { wohin: true, de: 'Ich schiebe die Tasche hinter ___ Bett.', answer: 'das', also: [], uk: 'Я засовую сумку за ліжко.', why: 'schieben — куди? Wohin → Akkusativ: hinter das Bett (за ліжко).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Засовую куди? → das.' }, { text: 'vor das', why: 'vor — перед. За ліжко — hinter.' }] },
      { wohin: false, de: 'Die Tasche liegt hinter ___ Bett.', answer: 'dem', also: [], uk: 'Сумка лежить за ліжком.', why: 'liegen — де? Wo → Dativ: hinter dem Bett (за ліжком).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Сумка лежить де? → dem.' }, { text: 'neben dem', why: 'neben — біля. За ліжком — hinter.' }] },
    ],
  },
  {
    prep: 'neben', noun: 'der Park',
    lines: [
      { wohin: false, de: 'Das Café liegt neben ___ Park.', answer: 'dem', also: [], uk: 'Кафе розташоване біля парку.', why: 'liegen — де? Wo → Dativ: neben dem Park (біля парку).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Кафе розташоване де? → dem.' }, { text: 'hinter dem', why: 'hinter — за. Біля парку — neben.' }] },
      { wohin: true, de: 'Sie bauen das Haus neben ___ Park.', answer: 'den', also: [], uk: 'Вони будують будинок поруч із парком.', why: 'bauen — куди? Wohin → Akkusativ: neben den Park.', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Будують куди? → den.' }, { text: 'hinter den', why: 'hinter — за. Поруч — neben.' }] },
    ],
  },
  {
    prep: 'auf', noun: 'das Kissen',
    lines: [
      { wohin: true, de: 'Ich lege das Buch auf ___ Kissen.', answer: 'das', also: [], uk: 'Я кладу книжку на подушку.', why: 'legen — куди? Wohin → Akkusativ: auf das Kissen (на подушку).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Кладу куди? → das.' }, { text: 'den', why: 'den — Akkusativ чол. Kissen середнього роду: das.' }] },
      { wohin: false, de: 'Das Buch liegt auf ___ Kissen.', answer: 'dem', also: [], uk: 'Книжка лежить на подушці.', why: 'liegen — де? Wo → Dativ: auf dem Kissen (на подушці).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Книжка лежить де? → dem.' }, { text: 'in dem', why: 'in — всередині. На подушці — auf.' }] },
    ],
  },
  {
    prep: 'auf', noun: 'die Stühle',
    lines: [
      { wohin: false, de: 'Die Jacken liegen auf ___ Stühlen.', answer: 'den', also: [], uk: 'Куртки лежать на стільцях.', why: 'liegen — де? Wo → Dativ мн.: auf den Stühlen (на стільцях).', traps: [{ text: 'die', why: 'die — Akkusativ мн. Лежать де? → den.' }, { text: 'dem', why: 'dem — Dativ однини. Тут множина: den.' }] },
      { wohin: true, de: 'Ich lege die Jacke auf ___ Stühle.', answer: 'die', also: [], uk: 'Я кладу куртку на стільці.', why: 'legen — куди? Wohin → Akkusativ: auf die Stühle (на стільці).', traps: [{ text: 'den', why: 'den — Dativ мн. Кладу куди? → die.' }, { text: 'dem', why: 'dem — Dativ однини. Тут Akkusativ мн.: die.' }] },
    ],
  },
  {
    prep: 'in', noun: 'die Küche',
    lines: [
      { wohin: true, de: 'Ich gehe ___ Küche.', answer: 'in die', also: [], uk: 'Я йду на кухню.', why: 'gehen — куди? Wohin → Akkusativ: in die Küche (усередину кімнати).', traps: [{ text: 'in der', why: 'der — Dativ (де?). Йду куди? → die.' }, { text: 'auf die', why: 'auf — на поверхні. Кухня — кімната: in.' }] },
      { wohin: false, de: 'Der Kuchen steht in ___ Küche.', answer: 'der', also: [], uk: 'Пиріг стоїть на кухні.', why: 'stehen — де? Wo → Dativ: in der Küche (на кухні).', traps: [{ text: 'die', why: 'die — Akkusativ (куди?). Пиріг стоїть де? → der.' }, { text: 'in die', why: 'in die — напрям (куди?). Стоїть де? → der.' }] },
    ],
  },
  {
    prep: 'in', noun: 'das Kino',
    lines: [
      { wohin: false, de: 'Ich bin heute ___ Kino.', answer: 'im', also: ['in dem'], uk: 'Сьогодні я в кінотеатрі.', why: 'sein — де? Wo → Dativ: im Kino (in dem Kino).', traps: [{ text: 'ins', why: 'ins — Akkusativ (куди?). Бути де? → im.' }, { text: 'in das', why: 'in das — Akkusativ. Де? → Dativ: in dem = im.' }] },
      { wohin: true, de: 'Ich gehe ___ Kino.', answer: 'ins', also: ['in das'], uk: 'Я йду в кінотеатр.', why: 'gehen — куди? Wohin → Akkusativ: ins Kino (in das Kino).', traps: [{ text: 'im', why: 'im — Dativ (де?). Йду куди? → ins.' }, { text: 'in dem', why: 'in dem — Dativ. Рух до кінотеатру: in das = ins.' }] },
    ],
  },
  {
    prep: 'in', noun: 'die Schule',
    lines: [
      { wohin: true, de: 'Ich gehe ___ Schule.', answer: 'in die', also: [], uk: 'Я йду в школу.', why: 'gehen — куди? Wohin → Akkusativ: in die Schule (в школу).', traps: [{ text: 'in der', why: 'der — Dativ (де?). Йду куди? → die.' }, { text: 'auf die', why: 'auf — на поверхні. Школа — приміщення: in.' }] },
      { wohin: false, de: 'Ich bin heute ___ Schule.', answer: 'in der', also: [], uk: 'Сьогодні я в школі.', why: 'sein — де? Wo → Dativ: in der Schule (у школі).', traps: [{ text: 'in die', why: 'in die — напрям (куди?). Бути де? → der.' }, { text: 'auf der', why: 'auf — на поверхні. Школа — приміщення: in.' }] },
    ],
  },
  {
    prep: 'an', noun: 'das Meer',
    lines: [
      { wohin: false, de: 'Wir sind ___ Meer.', answer: 'am', also: ['an dem'], uk: 'Ми біля моря.', why: 'sein — де? Wo → Dativ: am Meer (an dem Meer).', traps: [{ text: 'ans', why: 'ans — Akkusativ (куди?). Бути де? → am.' }, { text: 'an den', why: 'den — Akkusativ чол. Meer середнього роду: an dem = am.' }] },
      { wohin: true, de: 'Wir fahren ___ Meer.', answer: 'ans', also: ['an das'], uk: 'Ми їдемо до моря.', why: 'fahren — куди? Wohin → Akkusativ: ans Meer (an das Meer).', traps: [{ text: 'am', why: 'am — Dativ (де?). Їдемо куди? → ans.' }, { text: 'an dem', why: 'an dem — Dativ. Рух до моря: an das = ans.' }] },
    ],
  },
  {
    prep: 'an', noun: 'der Kühlschrank',
    lines: [
      { wohin: true, de: 'Ich hänge den Zettel ___ Kühlschrank.', answer: 'an den', also: [], uk: 'Я чіпляю записку на холодильник.', why: 'hängen — куди? Wohin → Akkusativ: an den Kühlschrank (на холодильник).', traps: [{ text: 'an dem', why: 'dem — Dativ (де?). Чіпляю куди? → den.' }, { text: 'auf den', why: 'auf — на горизонтальному. Холодильник вертикальний: an.' }] },
      { wohin: false, de: 'Der Zettel hängt ___ Kühlschrank.', answer: 'am', also: ['an dem'], uk: 'Записка висить на холодильнику.', why: 'hängen — де? Wo → Dativ: am Kühlschrank (an dem Kühlschrank).', traps: [{ text: 'an den', why: 'den — Akkusativ (куди?). Висить де? → dem = am.' }, { text: 'auf dem', why: 'auf — на горизонтальному. Холодильник вертикальний: an.' }] },
    ],
  },
  {
    prep: 'in', noun: 'die Schweiz',
    lines: [
      { wohin: false, de: 'Sie lebt in ___ Schweiz.', answer: 'der', also: [], uk: 'Вона живе в Швейцарії.', why: 'leben — де? Wo → Dativ: in der Schweiz (у Швейцарії).', traps: [{ text: 'die', why: 'die — Nominativ або Akkusativ. Де? → Dativ: der.' }, { text: 'in die', why: 'in die — напрям (куди?). Жити де? → der.' }] },
      { wohin: true, de: 'Wir fahren ___ Schweiz.', answer: 'in die', also: [], uk: 'Ми їдемо в Швейцарію.', why: 'fahren — куди? Wohin → Akkusativ: in die Schweiz (в Швейцарію).', traps: [{ text: 'in der', why: 'der — Dativ (де?). Їдемо куди? → die.' }, { text: 'an die', why: 'an — на вертикальному. До країни — in.' }] },
    ],
  },
  {
    prep: 'zwischen', noun: 'die Stühle',
    lines: [
      { wohin: true, de: 'Ich stelle den Tisch zwischen ___ Stühle.', answer: 'die', also: [], uk: 'Я ставлю стіл між стільці.', why: 'stellen — куди? Wohin → Akkusativ: zwischen die Stühle (між стільці).', traps: [{ text: 'den', why: 'den — Dativ мн. (де?). Ставлю куди? → die.' }, { text: 'dem', why: 'dem — Dativ однини. Тут Akkusativ мн.: die.' }] },
      { wohin: false, de: 'Der Tisch steht zwischen ___ Stühlen.', answer: 'den', also: [], uk: 'Стіл стоїть між стільцями.', why: 'stehen — де? Wo → Dativ мн.: zwischen den Stühlen (між стільцями).', traps: [{ text: 'die', why: 'die — Akkusativ мн. Стоїть де? → den.' }, { text: 'dem', why: 'dem — Dativ однини. Тут множина: den.' }] },
    ],
  },
  {
    prep: 'vor', noun: 'die Garage',
    lines: [
      { wohin: false, de: 'Das Auto steht vor ___ Garage.', answer: 'der', also: [], uk: 'Машина стоїть перед гаражем.', why: 'stehen — де? Wo → Dativ: vor der Garage (перед гаражем).', traps: [{ text: 'die', why: 'die — Akkusativ (куди?). Машина стоїть де? → der.' }, { text: 'hinter der', why: 'hinter — за. Перед гаражем — vor.' }] },
      { wohin: true, de: 'Ich stelle das Auto vor ___ Garage.', answer: 'die', also: [], uk: 'Я ставлю машину перед гаражем.', why: 'stellen — куди? Wohin → Akkusativ: vor die Garage.', traps: [{ text: 'der', why: 'der — Dativ (де?). Ставлю куди? → die.' }, { text: 'hinter die', why: 'hinter — за. Перед гаражем — vor.' }] },
    ],
  },
  {
    prep: 'unter', noun: 'das Bett',
    lines: [
      { wohin: true, de: 'Ich schiebe die Schuhe unter ___ Bett.', answer: 'das', also: [], uk: 'Я засовую черевики під ліжко.', why: 'schieben — куди? Wohin → Akkusativ: unter das Bett (під ліжко).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Засовую куди? → das.' }, { text: 'den', why: 'den — Akkusativ чол. Bett середнього роду: das.' }] },
      { wohin: false, de: 'Die Schuhe liegen unter ___ Bett.', answer: 'dem', also: [], uk: 'Черевики лежать під ліжком.', why: 'liegen — де? Wo → Dativ: unter dem Bett (під ліжком).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Лежать де? → dem.' }, { text: 'über dem', why: 'über — над. Під ліжком — unter.' }] },
    ],
  },
  {
    prep: 'vor', noun: 'die Tür',
    lines: [
      { wohin: false, de: 'Der Koffer steht vor ___ Tür.', answer: 'der', also: [], uk: 'Валіза стоїть перед дверима.', why: 'stehen — де? Wo → Dativ: vor der Tür (перед дверима).', traps: [{ text: 'die', why: 'die — Akkusativ (куди?). Валіза стоїть де? → der.' }, { text: 'hinter der', why: 'hinter — за. Перед дверима — vor.' }] },
      { wohin: true, de: 'Ich stelle den Koffer vor ___ Tür.', answer: 'die', also: [], uk: 'Я ставлю валізу перед дверима.', why: 'stellen — куди? Wohin → Akkusativ: vor die Tür.', traps: [{ text: 'der', why: 'der — Dativ (де?). Ставлю куди? → die.' }, { text: 'hinter die', why: 'hinter — за. Перед дверима — vor.' }] },
    ],
  },
  {
    prep: 'neben', noun: 'der Tisch',
    lines: [
      { wohin: true, de: 'Ich stelle den Stuhl neben ___ Tisch.', answer: 'den', also: [], uk: 'Я ставлю стілець біля столу.', why: 'stellen — куди? Wohin → Akkusativ: neben den Tisch (біля столу).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Ставлю куди? → den.' }, { text: 'hinter den', why: 'hinter — за. Біля столу — neben.' }] },
      { wohin: false, de: 'Der Stuhl steht neben ___ Tisch.', answer: 'dem', also: [], uk: 'Стілець стоїть біля столу.', why: 'stehen — де? Wo → Dativ: neben dem Tisch (біля столу).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Стілець стоїть де? → dem.' }, { text: 'auf dem', why: 'auf — на горизонтальному. Біля столу — neben.' }] },
    ],
  },
  {
    prep: 'unter', noun: 'die Bank',
    lines: [
      { wohin: false, de: 'Die Katze schläft unter ___ Bank.', answer: 'der', also: [], uk: 'Кішка спить під лавкою.', why: 'schlafen — де? Wo → Dativ: unter der Bank (під лавкою).', traps: [{ text: 'die', why: 'die — Akkusativ (куди?). Спить де? → der.' }, { text: 'in der', why: 'in — всередині. Під лавкою — unter.' }] },
      { wohin: true, de: 'Die Katze läuft unter ___ Bank.', answer: 'die', also: [], uk: 'Кішка біжить під лавку.', why: 'laufen — куди? Wohin → Akkusativ: unter die Bank (під лавку).', traps: [{ text: 'der', why: 'der — Dativ (де?). Біжить куди? → die.' }, { text: 'in die', why: 'in — всередину. Під лавку — unter.' }] },
    ],
  },
  {
    prep: 'über', noun: 'das Dach',
    lines: [
      { wohin: true, de: 'Der Vogel fliegt über ___ Dach.', answer: 'das', also: [], uk: 'Птах летить над дахом.', why: 'Летить через дах, це рух: Wohin → Akkusativ: über das Dach.', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Летить куди? → das.' }, { text: 'unter das', why: 'unter — під. Над дахом — über.' }] },
      { wohin: false, de: 'Über ___ Dach hängt eine Wolke.', answer: 'dem', also: [], uk: 'Над дахом висить хмара.', why: 'hängen — де? Wo → Dativ: über dem Dach (над дахом).', traps: [{ text: 'das', why: 'das — Akkusativ (куди?). Висить де? → dem.' }, { text: 'unter dem', why: 'unter — під. Над дахом — über.' }] },
    ],
  },
  {
    prep: 'auf', noun: 'der Boden',
    lines: [
      { wohin: false, de: 'Die Tasche liegt auf ___ Boden.', answer: 'dem', also: [], uk: 'Сумка лежить на підлозі.', why: 'liegen — де? Wo → Dativ: auf dem Boden (на підлозі).', traps: [{ text: 'den', why: 'den — Akkusativ (куди?). Сумка лежить де? → dem.' }, { text: 'an dem', why: 'an — на вертикальному. Підлога горизонтальна: auf.' }] },
      { wohin: true, de: 'Ich lege die Tasche auf ___ Boden.', answer: 'den', also: [], uk: 'Я кладу сумку на підлогу.', why: 'legen — куди? Wohin → Akkusativ: auf den Boden (на підлогу).', traps: [{ text: 'dem', why: 'dem — Dativ (де?). Кладу куди? → den.' }, { text: 'an den', why: 'an — на вертикальному. Підлога горизонтальна: auf.' }] },
    ],
  },
];

/** «liegen чи legen?»: the Ukrainian decides the verb; the verb decides the case. */
export const TWO_WAY_VERBS: readonly TwoWayVerbRow[] = [
  {
    prep: 'auf', wohin: true, verb: 'legen', de: 'Ich ___ das Buch auf ___ Tisch.', answer: 'lege den', also: [], uk: 'Я кладу книжку на стіл.',
    why: 'Кладу = legen; куди? Wohin → Akkusativ: auf den Tisch.',
    traps: [{ text: 'liege den', why: 'liegen = лежати. Класти щось — legen: lege.' }, { text: 'lege dem', why: 'dem — це Dativ (де?). legen — куди? → den.' }],
  },
  { prep: 'in', wohin: true, verb: 'legen', de: 'Du ___ die Jacke in ___ Schrank.', answer: 'legst den', also: [], uk: 'Ти кладеш куртку в шафу.', why: 'legen — куди? Wohin → Akkusativ: in den Schrank (в шафу).', traps: [{ text: 'liegst den', why: 'liegen = лежати. Класти щось — legen: legst.' }, { text: 'legst dem', why: 'dem — це Dativ (де?). legen — куди? → den.' }] },
  { prep: 'auf', wohin: true, verb: 'legen', de: 'Er ___ das Kissen auf ___ Bett.', answer: 'legt das', also: [], uk: 'Він кладе подушку на ліжко.', why: 'legen — куди? Wohin → Akkusativ: auf das Bett (на ліжко).', traps: [{ text: 'liegt das', why: 'liegen = лежати. Класти щось — legen: legt.' }, { text: 'legt dem', why: 'dem — це Dativ (де?). legen — куди? → das.' }] },
  { prep: 'auf', wohin: true, verb: 'legen', de: 'Wir ___ die Decke auf ___ Boden.', answer: 'legen den', also: [], uk: 'Ми кладемо ковдру на підлогу.', why: 'legen — куди? Wohin → Akkusativ: auf den Boden (на підлогу).', traps: [{ text: 'liegen den', why: 'liegen = лежати. Класти щось — legen: legen.' }, { text: 'legen dem', why: 'dem — це Dativ (де?). legen — куди? → den.' }] },
  { prep: 'auf', wohin: true, verb: 'legen', de: 'Ihr ___ die Teller auf ___ Tisch.', answer: 'legt den', also: [], uk: 'Ви кладете тарілки на стіл.', why: 'legen — куди? Wohin → Akkusativ: auf den Tisch (на стіл).', traps: [{ text: 'liegt den', why: 'liegen = лежати. Класти — legen: legt.' }, { text: 'legt dem', why: 'dem — це Dativ (де?). legen — куди? → den.' }] },
  { prep: 'in', wohin: true, verb: 'legen', de: 'Ich ___ den Schal ___ Auto.', answer: 'lege ins', also: ['lege in das'], uk: 'Я кладу шарф в машину.', why: 'legen — куди? Wohin → Akkusativ: ins Auto (in das Auto).', traps: [{ text: 'liege ins', why: 'liegen = лежати. Класти щось — legen: lege.' }, { text: 'lege im', why: 'im — це Dativ (де?). Кладу куди? → ins.' }] },
  { prep: 'auf', wohin: true, verb: 'legen', de: 'Sie ___ die Zeitungen auf ___ Tisch.', answer: 'legen den', also: [], uk: 'Вони кладуть газети на стіл.', why: 'legen — куди? Wohin → Akkusativ: auf den Tisch (на стіл).', traps: [{ text: 'liegen den', why: 'liegen = лежати. Класти щось — legen: legen.' }, { text: 'legen dem', why: 'dem — це Dativ (де?). legen — куди? → den.' }] },
  { prep: 'auf', wohin: true, verb: 'stellen', de: 'Ich ___ die Flasche auf ___ Tisch.', answer: 'stelle den', also: [], uk: 'Я ставлю пляшку на стіл.', why: 'stellen — куди? Wohin → Akkusativ: auf den Tisch (на стіл).', traps: [{ text: 'stehe den', why: 'stehen = стояти. Ставити щось — stellen: stelle.' }, { text: 'stelle dem', why: 'dem — це Dativ (де?). stellen — куди? → den.' }] },
  { prep: 'neben', wohin: true, verb: 'stellen', de: 'Du ___ den Stuhl neben ___ Bett.', answer: 'stellst das', also: [], uk: 'Ти ставиш стілець біля ліжка.', why: 'stellen — куди? Wohin → Akkusativ: neben das Bett (біля ліжка).', traps: [{ text: 'stehst das', why: 'stehen = стояти. Ставити щось — stellen: stellst.' }, { text: 'stellst dem', why: 'dem — це Dativ (де?). stellen — куди? → das.' }] },
  { prep: 'in', wohin: true, verb: 'stellen', de: 'Er ___ den Koffer in ___ Flur.', answer: 'stellt den', also: [], uk: 'Він ставить валізу в коридор.', why: 'stellen — куди? Wohin → Akkusativ: in den Flur (у коридор).', traps: [{ text: 'steht den', why: 'stehen = стояти. Ставити щось — stellen: stellt.' }, { text: 'stellt dem', why: 'dem — це Dativ (де?). stellen — куди? → den.' }] },
  { prep: 'an', wohin: true, verb: 'stellen', de: 'Ihr ___ die Stühle ___ Wand.', answer: 'stellt an die', also: [], uk: 'Ви ставите стільці до стіни.', why: 'stellen — куди? Wohin → Akkusativ: an die Wand (до стіни).', traps: [{ text: 'steht an die', why: 'stehen = стояти. Ставити щось — stellen: stellt.' }, { text: 'stellt an der', why: 'der — це Dativ (де?). Ставите куди? → die.' }] },
  { prep: 'in', wohin: true, verb: 'stellen', de: 'Sie ___ die Kisten in ___ Keller.', answer: 'stellen den', also: [], uk: 'Вони ставлять коробки в підвал.', why: 'stellen — куди? Wohin → Akkusativ: in den Keller (у підвал).', traps: [{ text: 'stehen den', why: 'stehen = стояти. Ставити щось — stellen: stellen.' }, { text: 'stellen dem', why: 'dem — це Dativ (де?). stellen — куди? → den.' }] },
  { prep: 'in', wohin: true, verb: 'stellen', de: 'Du ___ den Koffer ___ Auto.', answer: 'stellst ins', also: ['stellst in das'], uk: 'Ти ставиш валізу в машину.', why: 'stellen — куди? Wohin → Akkusativ: ins Auto (in das Auto).', traps: [{ text: 'stehst ins', why: 'stehen = стояти. Ставити щось — stellen: stellst.' }, { text: 'stellst im', why: 'im — це Dativ (де?). Ставиш куди? → ins.' }] },
  { prep: 'in', wohin: true, verb: 'stellen', de: 'Ich ___ das Buch ___ Regal.', answer: 'stelle ins', also: ['stelle in das'], uk: 'Я ставлю книжку в стелаж.', why: 'stellen — куди? Wohin → Akkusativ: ins Regal (in das Regal).', traps: [{ text: 'stehe ins', why: 'stehen = стояти. Ставити щось — stellen: stelle.' }, { text: 'stelle im', why: 'im — це Dativ (де?). Ставлю куди? → ins.' }] },
  { prep: 'auf', wohin: true, verb: 'setzen', de: 'Ich ___ mich auf ___ Stuhl.', answer: 'setze den', also: [], uk: 'Я сідаю на стілець.', why: 'setzen — куди? Wohin → Akkusativ: auf den Stuhl. Ich setze mich.', traps: [{ text: 'sitze den', why: 'sitzen = сидіти. Сідати — setzen: setze.' }, { text: 'setze dem', why: 'dem — це Dativ (де?). setzen — куди? → den.' }] },
  { prep: 'auf', wohin: true, verb: 'setzen', de: 'Sie ___ das Kind auf ___ Stuhl.', answer: 'setzt den', also: [], uk: 'Вона садовить дитину на стілець.', why: 'setzen — куди? Wohin → Akkusativ: auf den Stuhl. Садовити — setzen.', traps: [{ text: 'sitzt den', why: 'sitzen = сидіти. Садовити — setzen: setzt.' }, { text: 'setzt dem', why: 'dem — це Dativ (де?). setzen — куди? → den.' }] },
  { prep: 'auf', wohin: true, verb: 'setzen', de: 'Du ___ dich auf ___ Sofa.', answer: 'setzt das', also: [], uk: 'Ти сідаєш на диван.', why: 'setzen — куди? Wohin → Akkusativ: auf das Sofa (на диван).', traps: [{ text: 'sitzt das', why: 'sitzen = сидіти. Сідати — setzen: setzt.' }, { text: 'setzt dem', why: 'dem — це Dativ (де?). setzen — куди? → das.' }] },
  { prep: 'auf', wohin: true, verb: 'setzen', de: 'Wir ___ uns auf ___ Bank.', answer: 'setzen die', also: [], uk: 'Ми сідаємо на лавку.', why: 'setzen — куди? Wohin → Akkusativ: auf die Bank (на лавку).', traps: [{ text: 'sitzen die', why: 'sitzen = сидіти. Сідаємо — setzen: setzen.' }, { text: 'setzen der', why: 'der — це Dativ (де?). setzen — куди? → die.' }] },
  { prep: 'in', wohin: true, verb: 'setzen', de: 'Er ___ das Baby in ___ Wagen.', answer: 'setzt den', also: [], uk: 'Він садовить немовля у візок.', why: 'setzen — куди? Wohin → Akkusativ: in den Wagen (у візок).', traps: [{ text: 'sitzt den', why: 'sitzen = сидіти. Садовити — setzen: setzt.' }, { text: 'setzt dem', why: 'dem — це Dativ (де?). setzen — куди? → den.' }] },
  { prep: 'auf', wohin: false, verb: 'liegen', de: 'Das Buch ___ auf ___ Tisch.', answer: 'liegt dem', also: [], uk: 'Книжка лежить на столі.', why: 'liegen — де? Wo → Dativ: auf dem Tisch (на столі).', traps: [{ text: 'legt den', why: 'legen = класти. Лежати — liegen: liegt.' }, { text: 'liegt den', why: 'den — це Akkusativ (куди?). Лежить де? → dem.' }] },
  { prep: 'auf', wohin: false, verb: 'liegen', de: 'Ich ___ auf ___ Sofa.', answer: 'liege dem', also: [], uk: 'Я лежу на дивані.', why: 'liegen — де? Wo → Dativ: auf dem Sofa (на дивані).', traps: [{ text: 'lege den', why: 'legen = класти. Лежати — liegen: liege.' }, { text: 'liege den', why: 'den — це Akkusativ (куди?). Лежу де? → dem.' }] },
  { prep: 'auf', wohin: false, verb: 'liegen', de: 'Wir ___ auf ___ Wiese.', answer: 'liegen der', also: [], uk: 'Ми лежимо на галявині.', why: 'liegen — де? Wo → Dativ: auf der Wiese (на галявині).', traps: [{ text: 'legen der', why: 'legen = класти. Лежати — liegen: liegen.' }, { text: 'liegen die', why: 'die — це Akkusativ (куди?). Лежимо де? → der.' }] },
  { prep: 'auf', wohin: false, verb: 'liegen', de: 'Sie ___ auf ___ Betten.', answer: 'liegen den', also: [], uk: 'Вони лежать на ліжках.', why: 'liegen — де? Wo → Dativ мн.: auf den Betten (на ліжках).', traps: [{ text: 'legen den', why: 'legen = класти. Лежати — liegen: liegen.' }, { text: 'liegen die', why: 'die — це Akkusativ мн. Лежать де? → den.' }] },
  { prep: 'in', wohin: false, verb: 'liegen', de: 'Das Buch ___ ___ Regal.', answer: 'liegt im', also: ['liegt in dem'], uk: 'Книжка лежить у стелажі.', why: 'liegen — де? Wo → Dativ: im Regal (in dem Regal).', traps: [{ text: 'legt ins', why: 'legen = класти, а ins — рух. Лежить де? → liegt im.' }, { text: 'liegt ins', why: 'ins — це Akkusativ (куди?). Лежить де? → im.' }] },
  { prep: 'unter', wohin: false, verb: 'liegen', de: 'Die Katze ___ unter ___ Bett.', answer: 'liegt dem', also: [], uk: 'Кішка лежить під ліжком.', why: 'liegen — де? Wo → Dativ: unter dem Bett (під ліжком).', traps: [{ text: 'legt den', why: 'legen = класти. Лежати — liegen: liegt.' }, { text: 'liegt das', why: 'das — це Akkusativ (куди?). Лежить де? → dem.' }] },
  { prep: 'auf', wohin: false, verb: 'stehen', de: 'Die Vase ___ auf ___ Regal.', answer: 'steht dem', also: [], uk: 'Ваза стоїть на стелажі.', why: 'stehen — де? Wo → Dativ: auf dem Regal (на стелажі).', traps: [{ text: 'stellt dem', why: 'stellen = ставити. Стояти — stehen: steht.' }, { text: 'steht das', why: 'das — це Akkusativ (куди?). Стоїть де? → dem.' }] },
  { prep: 'vor', wohin: false, verb: 'stehen', de: 'Ich ___ vor ___ Tür.', answer: 'stehe der', also: [], uk: 'Я стою перед дверима.', why: 'stehen — де? Wo → Dativ: vor der Tür (перед дверима).', traps: [{ text: 'stelle die', why: 'stellen = ставити. Стояти — stehen: stehe.' }, { text: 'stehe die', why: 'die — це Akkusativ (куди?). Стою де? → der.' }] },
  { prep: 'neben', wohin: false, verb: 'stehen', de: 'Du ___ neben ___ Fenster.', answer: 'stehst dem', also: [], uk: 'Ти стоїш біля вікна.', why: 'stehen — де? Wo → Dativ: neben dem Fenster (біля вікна).', traps: [{ text: 'stellst dem', why: 'stellen = ставити. Стояти — stehen: stehst.' }, { text: 'stehst das', why: 'das — це Akkusativ (куди?). Стоїш де? → dem.' }] },
  { prep: 'vor', wohin: false, verb: 'stehen', de: 'Wir ___ vor ___ Haus.', answer: 'stehen dem', also: [], uk: 'Ми стоїмо перед будинком.', why: 'stehen — де? Wo → Dativ: vor dem Haus (перед будинком).', traps: [{ text: 'stellen dem', why: 'stellen = ставити. Стояти — stehen: stehen.' }, { text: 'stehen das', why: 'das — це Akkusativ (куди?). Стоїмо де? → dem.' }] },
  { prep: 'zwischen', wohin: false, verb: 'stehen', de: 'Sie ___ zwischen ___ Stühlen.', answer: 'stehen den', also: [], uk: 'Вони стоять між стільцями.', why: 'stehen — де? Wo → Dativ мн.: zwischen den Stühlen (між стільцями).', traps: [{ text: 'stellen den', why: 'stellen = ставити. Стояти — stehen: stehen.' }, { text: 'stehen die', why: 'die — це Akkusativ мн. Стоять де? → den.' }] },
  { prep: 'in', wohin: false, verb: 'stehen', de: 'Der Kuchen ___ ___ Ofen.', answer: 'steht im', also: ['steht in dem'], uk: 'Пиріг стоїть у духовці.', why: 'stehen — де? Wo → Dativ: im Ofen (in dem Ofen).', traps: [{ text: 'stellt ins', why: 'stellen = ставити, а ins — рух. Стоїть де? → steht im.' }, { text: 'steht ins', why: 'ins — це Akkusativ (куди?). Стоїть де? → im.' }] },
  { prep: 'auf', wohin: false, verb: 'sitzen', de: 'Die Katze ___ auf ___ Sofa.', answer: 'sitzt dem', also: [], uk: 'Кішка сидить на дивані.', why: 'sitzen — де? Wo → Dativ: auf dem Sofa (на дивані).', traps: [{ text: 'setzt dem', why: 'setzen = садовити. Сидіти — sitzen: sitzt.' }, { text: 'sitzt das', why: 'das — це Akkusativ (куди?). Сидить де? → dem.' }] },
  { prep: 'auf', wohin: false, verb: 'sitzen', de: 'Ich ___ auf ___ Stuhl.', answer: 'sitze dem', also: [], uk: 'Я сиджу на стільці.', why: 'sitzen — де? Wo → Dativ: auf dem Stuhl (на стільці).', traps: [{ text: 'setze den', why: 'setzen = садовити. Сиджу — sitzen: sitze.' }, { text: 'sitze den', why: 'den — це Akkusativ (куди?). Сиджу де? → dem.' }] },
  { prep: 'neben', wohin: false, verb: 'sitzen', de: 'Du ___ neben ___ Mama.', answer: 'sitzt der', also: [], uk: 'Ти сидиш біля мами.', why: 'sitzen — де? Wo → Dativ: neben der Mama (біля мами).', traps: [{ text: 'setzt der', why: 'setzen = садовити. Сидіти — sitzen: sitzt.' }, { text: 'sitzt die', why: 'die — це Akkusativ або Nominativ. Сидиш де? → der.' }] },
  { prep: 'in', wohin: false, verb: 'sitzen', de: 'Wir ___ ___ Garten.', answer: 'sitzen im', also: ['sitzen in dem'], uk: 'Ми сидимо в саду.', why: 'sitzen — де? Wo → Dativ: im Garten (in dem Garten).', traps: [{ text: 'setzen ins', why: 'setzen = садовити, а ins — рух. Сидимо де? → sitzen im.' }, { text: 'sitzen ins', why: 'ins — це Akkusativ (куди?). Сидимо де? → im.' }] },
  { prep: 'an', wohin: false, verb: 'sitzen', de: 'Ihr ___ ___ Tisch.', answer: 'sitzt am', also: ['sitzt an dem'], uk: 'Ви сидите за столом.', why: 'sitzen — де? Wo → Dativ: am Tisch (an dem Tisch).', traps: [{ text: 'setzt am', why: 'setzen = садовити. Сидите — sitzen: sitzt.' }, { text: 'sitzt ans', why: 'ans — це Akkusativ (куди?). Сидите де? → am.' }] },
  { prep: 'auf', wohin: false, verb: 'sitzen', de: 'Sie ___ auf ___ Stühlen.', answer: 'sitzen den', also: [], uk: 'Вони сидять на стільцях.', why: 'sitzen — де? Wo → Dativ мн.: auf den Stühlen (на стільцях).', traps: [{ text: 'setzen den', why: 'setzen = садовити. Сидять — sitzen: sitzen.' }, { text: 'sitzen die', why: 'die — це Akkusativ мн. Сидять де? → den.' }] },
  { prep: 'an', wohin: true, verb: 'hängen', de: 'Ich ___ das Bild ___ Wand.', answer: 'hänge an die', also: [], uk: 'Я вішаю картину на стіну.', why: 'hängen — куди? Wohin → Akkusativ: an die Wand (на стіну).', traps: [{ text: 'hängst an die', why: 'hängst — це du-форма. Я вішаю — hänge.' }, { text: 'hänge an der', why: 'der — це Dativ (де?). Вішаю куди? → die.' }] },
  { prep: 'an', wohin: true, verb: 'hängen', de: 'Du ___ den Mantel ___ Haken.', answer: 'hängst an den', also: [], uk: 'Ти вішаєш пальто на гачок.', why: 'hängen — куди? Wohin → Akkusativ: an den Haken (на гачок).', traps: [{ text: 'hängt an den', why: 'hängt — це er/sie-форма. Ти вішаєш — hängst.' }, { text: 'hängst an dem', why: 'dem — це Dativ (де?). Вішаєш куди? → den.' }] },
  { prep: 'über', wohin: true, verb: 'hängen', de: 'Sie ___ die Lampe über ___ Tisch.', answer: 'hängen den', also: [], uk: 'Вони вішають лампу над столом.', why: 'hängen — куди? Wohin → Akkusativ: über den Tisch.', traps: [{ text: 'hängt den', why: 'hängt — це однина. Вони вішають — hängen.' }, { text: 'hängen dem', why: 'dem — це Dativ (де?). Вішають куди? → den.' }] },
  { prep: 'an', wohin: true, verb: 'hängen', de: 'Wir ___ die Bilder ___ Wand.', answer: 'hängen an die', also: [], uk: 'Ми вішаємо картини на стіну.', why: 'hängen — куди? Wohin → Akkusativ: an die Wand (на стіну).', traps: [{ text: 'hängt an die', why: 'hängt — це однина. Ми вішаємо — hängen.' }, { text: 'hängen an der', why: 'der — це Dativ (де?). Вішаємо куди? → die.' }] },
  { prep: 'an', wohin: false, verb: 'hängen', de: 'Das Bild ___ ___ Wand.', answer: 'hängt an der', also: [], uk: 'Картина висить на стіні.', why: 'hängen — де? Wo → Dativ: an der Wand (на стіні).', traps: [{ text: 'hängt an die', why: 'die — це Akkusativ (куди?). Висить де? → der.' }, { text: 'hängt auf der', why: 'auf — на горизонтальному. Стіна вертикальна: an.' }] },
  { prep: 'über', wohin: false, verb: 'hängen', de: 'Die Lampe ___ über ___ Sofa.', answer: 'hängt dem', also: [], uk: 'Лампа висить над диваном.', why: 'hängen — де? Wo → Dativ: über dem Sofa (над диваном).', traps: [{ text: 'hängt das', why: 'das — це Akkusativ (куди?). Висить де? → dem.' }, { text: 'hängt unter dem', why: 'unter — під. Над диваном — über.' }] },
  { prep: 'an', wohin: false, verb: 'hängen', de: 'Die Jacke ___ ___ Haken.', answer: 'hängt am', also: ['hängt an dem'], uk: 'Куртка висить на гачку.', why: 'hängen — де? Wo → Dativ: am Haken (an dem Haken).', traps: [{ text: 'hängt an den', why: 'den — це Akkusativ (куди?). Висить де? → dem = am.' }, { text: 'hängt auf dem', why: 'auf — на горизонтальному. Висить на гачку: an.' }] },
  { prep: 'an', wohin: false, verb: 'hängen', de: 'Die Bilder ___ an ___ Wand.', answer: 'hängen der', also: [], uk: 'Картини висять на стіні.', why: 'hängen — де? Wo → Dativ: an der Wand (на стіні).', traps: [{ text: 'hängen die', why: 'die — це Akkusativ (куди?). Висять де? → der.' }, { text: 'hängt der', why: 'hängt — однина. Bilder — множина: hängen.' }] },
  { prep: 'in', wohin: true, verb: 'stecken', de: 'Ich ___ den Schlüssel in ___ Schloss.', answer: 'stecke das', also: [], uk: 'Я вставляю ключ у замок.', why: 'stecken — куди? Wohin → Akkusativ: in das Schloss (вставляю в замок).', traps: [{ text: 'steckst das', why: 'steckst — це du-форма. Я вставляю — stecke.' }, { text: 'stecke dem', why: 'dem — це Dativ (де?). Вставляю куди? → das.' }] },
  { prep: 'in', wohin: true, verb: 'stecken', de: 'Du ___ das Papier in ___ Drucker.', answer: 'steckst den', also: [], uk: 'Ти вставляєш папір у принтер.', why: 'stecken — куди? Wohin → Akkusativ: in den Drucker (у принтер).', traps: [{ text: 'stecke den', why: 'stecke — це ich-форма. Ти вставляєш — steckst.' }, { text: 'steckst dem', why: 'dem — це Dativ (де?). Вставляєш куди? → den.' }] },
  { prep: 'in', wohin: true, verb: 'stecken', de: 'Er ___ den Brief in ___ Briefkasten.', answer: 'steckt den', also: [], uk: 'Він вкидає листа в поштову скриньку.', why: 'stecken — куди? Wohin → Akkusativ: in den Briefkasten (у скриньку).', traps: [{ text: 'stecken den', why: 'stecken — це wir/sie-форма. Він вкидає — steckt.' }, { text: 'steckt dem', why: 'dem — це Dativ (де?). Вкидає куди? → den.' }] },
  { prep: 'in', wohin: true, verb: 'stecken', de: 'Wir ___ das Geld in ___ Geldbeutel.', answer: 'stecken den', also: [], uk: 'Ми кладемо гроші в гаманець.', why: 'stecken — куди? Wohin → Akkusativ: in den Geldbeutel (у гаманець).', traps: [{ text: 'steckt den', why: 'steckt — це er-форма. Ми кладемо — stecken.' }, { text: 'stecken dem', why: 'dem — це Dativ (де?). Кладемо куди? → den.' }] },
  { prep: 'in', wohin: false, verb: 'stecken', de: 'Der Schlüssel ___ in ___ Schloss.', answer: 'steckt dem', also: [], uk: 'Ключ стирчить у замку.', why: 'stecken — де? Wo → Dativ: in dem Schloss (у замку).', traps: [{ text: 'stecke dem', why: 'stecke — це ich-форма. Ключ стирчить — steckt.' }, { text: 'steckt das', why: 'das — це Akkusativ (куди?). Стирчить де? → dem.' }] },
  { prep: 'in', wohin: false, verb: 'stecken', de: 'Der Bleistift ___ in ___ Tasche.', answer: 'steckt der', also: [], uk: 'Олівець стирчить у сумці.', why: 'stecken — де? Wo → Dativ: in der Tasche (у сумці).', traps: [{ text: 'steckt die', why: 'die — це Akkusativ (куди?). Стирчить де? → der.' }, { text: 'stecken der', why: 'stecken — для мн.: один олівець — steckt.' }] },
  { prep: 'in', wohin: false, verb: 'stecken', de: 'Das Messer ___ ___ Brot.', answer: 'steckt im', also: ['steckt in dem'], uk: 'Ніж стирчить у хлібі.', why: 'stecken — де? Wo → Dativ: im Brot (in dem Brot).', traps: [{ text: 'steckt ins', why: 'ins — це Akkusativ (куди?). Стирчить де? → im.' }, { text: 'stecke im', why: 'stecke — це ich-форма. Ніж стирчить — steckt.' }] },
  { prep: 'in', wohin: false, verb: 'stecken', de: 'Die Nadel ___ ___ Kissen.', answer: 'steckt im', also: ['steckt in dem'], uk: 'Голка стирчить у подушці.', why: 'stecken — де? Wo → Dativ: im Kissen (in dem Kissen).', traps: [{ text: 'steckt ins', why: 'ins — це Akkusativ (куди?). Стирчить де? → im.' }, { text: 'stecken im', why: 'stecken — для мн.: одна голка — steckt.' }] },
  { prep: 'in', wohin: false, verb: 'stecken', de: 'Die Schlüssel ___ in ___ Tür.', answer: 'stecken der', also: [], uk: 'Ключі стирчать у дверях.', why: 'stecken — де? Wo → Dativ: in der Tür (у дверях).', traps: [{ text: 'steckt der', why: 'steckt — однина. Ключі — множина: stecken.' }, { text: 'stecken die', why: 'die — це Akkusativ (куди?). Стирчать де? → der.' }] },
];

/** «Збери речення»: the wrong tiles compete with one word of the sentence each. */
export const TWO_WAY_ORDER: readonly TwoWayOrderRow[] = [
  {
    prep: 'auf', wohin: true, sentence: 'Ich stelle die Tasse auf den Tisch.', also: [],
    distractors: [{ tile: 'dem', replaces: 'den', why: 'dem — Dativ (де?). stellen — куди? → auf den Tisch.' }, { tile: 'stehe', replaces: 'stelle', why: 'stehen = стояти. Ставити щось — stellen: stelle.' }],
    uk: 'Я ставлю чашку на стіл.', why: 'stellen — куди? Wohin → Akkusativ: auf den Tisch.',
  },
  {
    prep: 'in', wohin: true, sentence: 'Ich lege das Heft in die Tasche.', also: ['In die Tasche lege ich das Heft.'],
    distractors: [{ tile: 'der', replaces: 'die', why: 'der — Dativ (де?). legen — куди? → die.' }, { tile: 'liege', replaces: 'lege', why: 'liegen = лежати. Класти щось — legen: lege.' }],
    uk: 'Я кладу зошит у сумку.', why: 'legen — куди? Wohin → Akkusativ: in die Tasche (у сумку).',
  },
  {
    prep: 'auf', wohin: false, sentence: 'Das Buch liegt auf dem Tisch.', also: ['Auf dem Tisch liegt das Buch.'],
    distractors: [{ tile: 'den', replaces: 'dem', why: 'den — Akkusativ (куди?). liegen — де? → dem.' }, { tile: 'legt', replaces: 'liegt', why: 'legen = класти. Лежати — liegen: liegt.' }],
    uk: 'Книжка лежить на столі.', why: 'liegen — де? Wo → Dativ: auf dem Tisch (на столі).',
  },
  {
    prep: 'an', wohin: true, sentence: 'Ich hänge das Bild an die Wand.', also: ['An die Wand hänge ich das Bild.'],
    distractors: [{ tile: 'der', replaces: 'die', why: 'der — Dativ (де?). hängen — куди? → die.' }, { tile: 'hängst', replaces: 'hänge', why: 'hängst — це du-форма. Я вішаю — hänge.' }],
    uk: 'Я вішаю картину на стіну.', why: 'hängen — куди? Wohin → Akkusativ: an die Wand (на стіну).',
  },
  {
    prep: 'an', wohin: false, sentence: 'Das Bild hängt an der Wand.', also: ['An der Wand hängt das Bild.'],
    distractors: [{ tile: 'die', replaces: 'der', why: 'die — Akkusativ (куди?). Висить де? → der.' }, { tile: 'hängen', replaces: 'hängt', why: 'hängen — для мн. Одна картина: hängt.' }],
    uk: 'Картина висить на стіні.', why: 'hängen — де? Wo → Dativ: an der Wand (на стіні).',
  },
  {
    prep: 'auf', wohin: true, sentence: 'Wir legen die Zeitung auf den Stuhl.', also: ['Auf den Stuhl legen wir die Zeitung.'],
    distractors: [{ tile: 'dem', replaces: 'den', why: 'dem — Dativ (де?). legen — куди? → den.' }, { tile: 'liegen', replaces: 'legen', why: 'liegen = лежати. Класти — legen: legen.' }],
    uk: 'Ми кладемо газету на стілець.', why: 'legen — куди? Wohin → Akkusativ: auf den Stuhl (на стілець).',
  },
  {
    prep: 'auf', wohin: false, sentence: 'Die Vase steht auf dem Regal.', also: ['Auf dem Regal steht die Vase.'],
    distractors: [{ tile: 'den', replaces: 'dem', why: 'den — Akkusativ (куди?). Стоїть де? → dem.' }, { tile: 'stellt', replaces: 'steht', why: 'stellen = ставити. Стояти — stehen: steht.' }],
    uk: 'Ваза стоїть на стелажі.', why: 'stehen — де? Wo → Dativ: auf dem Regal (на стелажі).',
  },
  {
    prep: 'unter', wohin: true, sentence: 'Ich lege die Decke unter den Baum.', also: ['Unter den Baum lege ich die Decke.'],
    distractors: [{ tile: 'dem', replaces: 'den', why: 'dem — Dativ (де?). Кладу куди? → den.' }, { tile: 'liege', replaces: 'lege', why: 'liegen = лежати. Класти — legen: lege.' }],
    uk: 'Я кладу ковдру під дерево.', why: 'legen — куди? Wohin → Akkusativ: unter den Baum (під дерево).',
  },
  {
    prep: 'vor', wohin: false, sentence: 'Das Auto steht vor der Garage.', also: ['Vor der Garage steht das Auto.'],
    distractors: [{ tile: 'die', replaces: 'der', why: 'die — Akkusativ (куди?). Стоїть де? → der.' }, { tile: 'stellt', replaces: 'steht', why: 'stellen = ставити. Стояти — stehen: steht.' }],
    uk: 'Машина стоїть перед гаражем.', why: 'stehen — де? Wo → Dativ: vor der Garage (перед гаражем).',
  },
  {
    prep: 'neben', wohin: true, sentence: 'Ich stelle die Lampe neben das Bett.', also: ['Neben das Bett stelle ich die Lampe.'],
    distractors: [{ tile: 'dem', replaces: 'das', why: 'dem — Dativ (де?). stellen — куди? → das.' }, { tile: 'stehe', replaces: 'stelle', why: 'stehen = стояти. Ставити щось — stellen: stelle.' }],
    uk: 'Я ставлю лампу біля ліжка.', why: 'stellen — куди? Wohin → Akkusativ: neben das Bett (біля ліжка).',
  },
  {
    prep: 'neben', wohin: false, sentence: 'Die Lampe steht neben dem Bett.', also: ['Neben dem Bett steht die Lampe.'],
    distractors: [{ tile: 'das', replaces: 'dem', why: 'das — Akkusativ (куди?). Стоїть де? → dem.' }, { tile: 'stellt', replaces: 'steht', why: 'stellen = ставити. Стояти — stehen: steht.' }],
    uk: 'Лампа стоїть біля ліжка.', why: 'stehen — де? Wo → Dativ: neben dem Bett (біля ліжка).',
  },
  {
    prep: 'hinter', wohin: true, sentence: 'Die Katze läuft hinter den Schrank.', also: ['Hinter den Schrank läuft die Katze.'],
    distractors: [{ tile: 'dem', replaces: 'den', why: 'dem — Dativ (де?). Біжить куди? → den.' }, { tile: 'sitzt', replaces: 'läuft', why: 'sitzen — де? Тут рух: läuft, з Akkusativ.' }],
    uk: 'Кішка біжить за шафу.', why: 'laufen — куди? Wohin → Akkusativ: hinter den Schrank (за шафу).',
  },
  {
    prep: 'hinter', wohin: false, sentence: 'Der Ball liegt hinter dem Schrank.', also: ['Hinter dem Schrank liegt der Ball.'],
    distractors: [{ tile: 'den', replaces: 'dem', why: 'den — Akkusativ (куди?). Лежить де? → dem.' }, { tile: 'legt', replaces: 'liegt', why: 'legen = класти. Лежати — liegen: liegt.' }],
    uk: 'М’яч лежить за шафою.', why: 'liegen — де? Wo → Dativ: hinter dem Schrank (за шафою).',
  },
  {
    prep: 'zwischen', wohin: false, sentence: 'Der Hund liegt zwischen den Betten.', also: ['Zwischen den Betten liegt der Hund.'],
    distractors: [{ tile: 'die', replaces: 'den', why: 'die — Akkusativ мн. Лежить де? → den.' }, { tile: 'legt', replaces: 'liegt', why: 'legen = класти. Лежати — liegen: liegt.' }],
    uk: 'Собака лежить між ліжками.', why: 'liegen — де? Wo → Dativ мн.: zwischen den Betten (між ліжками).',
  },
  {
    prep: 'zwischen', wohin: true, sentence: 'Ich stelle den Tisch zwischen die Stühle.', also: ['Zwischen die Stühle stelle ich den Tisch.'],
    distractors: [{ tile: 'den', replaces: 'die', why: 'den — Dativ мн. (де?). stellen — куди? → die.' }, { tile: 'stehe', replaces: 'stelle', why: 'stehen = стояти. Ставити — stellen: stelle.' }],
    uk: 'Я ставлю стіл між стільці.', why: 'stellen — куди? Wohin → Akkusativ: zwischen die Stühle (між стільці).',
  },
  {
    prep: 'zwischen', wohin: false, sentence: 'Der Tisch steht zwischen den Stühlen.', also: ['Zwischen den Stühlen steht der Tisch.'],
    distractors: [{ tile: 'die', replaces: 'den', why: 'die — Akkusativ мн. Стоїть де? → den.' }, { tile: 'stellt', replaces: 'steht', why: 'stellen = ставити. Стояти — stehen: steht.' }],
    uk: 'Стіл стоїть між стільцями.', why: 'stehen — де? Wo → Dativ мн.: zwischen den Stühlen (між стільцями).',
  },
  {
    prep: 'über', wohin: false, sentence: 'Über dem Dach hängt eine Wolke.', also: ['Eine Wolke hängt über dem Dach.'],
    distractors: [{ tile: 'das', replaces: 'dem', why: 'das — Akkusativ (куди?). Висить де? → dem.' }, { tile: 'hängen', replaces: 'hängt', why: 'hängen — для мн. Одна хмара: hängt.' }],
    uk: 'Над дахом висить хмара.', why: 'hängen — де? Wo → Dativ: über dem Dach (над дахом).',
  },
  {
    prep: 'in', wohin: false, sentence: 'Das Buch steht im Regal.', also: ['Im Regal steht das Buch.'],
    distractors: [{ tile: 'ins', replaces: 'im', why: 'ins — Akkusativ (куди?). Стоїть де? → im.' }, { tile: 'stellt', replaces: 'steht', why: 'stellen = ставити. Стояти — stehen: steht.' }],
    uk: 'Книжка стоїть у стелажі.', why: 'stehen — де? Wo → Dativ: im Regal (in dem Regal).',
  },
  {
    prep: 'in', wohin: true, sentence: 'Ich lege die Zeitung ins Auto.', also: ['Ins Auto lege ich die Zeitung.'],
    distractors: [{ tile: 'im', replaces: 'ins', why: 'im — Dativ (де?). Кладу куди? → ins.' }, { tile: 'liege', replaces: 'lege', why: 'liegen = лежати. Класти — legen: lege.' }],
    uk: 'Я кладу газету в машину.', why: 'legen — куди? Wohin → Akkusativ: ins Auto (in das Auto).',
  },
  {
    prep: 'an', wohin: false, sentence: 'Das Schild hängt an der Tür.', also: ['An der Tür hängt das Schild.'],
    distractors: [{ tile: 'die', replaces: 'der', why: 'die — Akkusativ (куди?). Висить де? → der.' }, { tile: 'hängst', replaces: 'hängt', why: 'hängst — це du-форма. Табличка висить — hängt.' }],
    uk: 'Табличка висить на дверях.', why: 'hängen — де? Wo → Dativ: an der Tür (на дверях).',
  },
  {
    prep: 'über', wohin: true, sentence: 'Ich hänge die Lampe über das Sofa.', also: ['Über das Sofa hänge ich die Lampe.'],
    distractors: [{ tile: 'dem', replaces: 'das', why: 'dem — Dativ (де?). hängen — куди? → das.' }, { tile: 'hängt', replaces: 'hänge', why: 'hängt — не та особа. Я вішаю — hänge.' }],
    uk: 'Я вішаю лампу над диваном.', why: 'hängen — куди? Wohin → Akkusativ: über das Sofa.',
  },
  {
    prep: 'vor', wohin: true, sentence: 'Ich stelle das Fahrrad vor die Tür.', also: ['Vor die Tür stelle ich das Fahrrad.'],
    distractors: [{ tile: 'der', replaces: 'die', why: 'der — Dativ (де?). stellen — куди? → die.' }, { tile: 'stehe', replaces: 'stelle', why: 'stehen = стояти. Ставити — stellen: stelle.' }],
    uk: 'Я ставлю велосипед перед дверима.', why: 'stellen — куди? Wohin → Akkusativ: vor die Tür.',
  },
  {
    prep: 'auf', wohin: true, sentence: 'Ich lege das Handy auf den Tisch.', also: ['Auf den Tisch lege ich das Handy.'],
    distractors: [{ tile: 'dem', replaces: 'den', why: 'dem — Dativ (де?). legen — куди? → den.' }, { tile: 'liege', replaces: 'lege', why: 'liegen = лежати. Класти — legen: lege.' }],
    uk: 'Я кладу телефон на стіл.', why: 'legen — куди? Wohin → Akkusativ: auf den Tisch (на стіл).',
  },
  {
    prep: 'auf', wohin: false, sentence: 'Die Blumen stehen auf dem Balkon.', also: ['Auf dem Balkon stehen die Blumen.'],
    distractors: [{ tile: 'den', replaces: 'dem', why: 'den — Akkusativ (куди?). Стоять де? → dem.' }, { tile: 'stellen', replaces: 'stehen', why: 'stellen = ставити. Стояти — stehen: stehen.' }],
    uk: 'Квіти стоять на балконі.', why: 'stehen — де? Wo → Dativ: auf dem Balkon (на балконі).',
  },
  {
    prep: 'in', wohin: false, sentence: 'Ich wohne in der Ukraine.', also: ['In der Ukraine wohne ich.'],
    distractors: [{ tile: 'die', replaces: 'der', why: 'die — Akkusativ (куди?). Жити де? → der.' }, { tile: 'fahre', replaces: 'wohne', why: 'fahren — рух: куди? → in die Ukraine.' }],
    uk: 'Я живу в Україні.', why: 'wohnen — де? Wo → Dativ: in der Ukraine (в Україні).',
  },
  {
    prep: 'in', wohin: true, sentence: 'Wir fliegen in die Türkei.', also: ['In die Türkei fliegen wir.'],
    distractors: [{ tile: 'der', replaces: 'die', why: 'der — Dativ (де?). Летимо куди? → die.' }, { tile: 'fliegt', replaces: 'fliegen', why: 'fliegt — однина. Ми летимо — fliegen.' }],
    uk: 'Ми летимо в Туреччину.', why: 'fliegen — куди? Wohin → Akkusativ: in die Türkei (в Туреччину).',
  },
  {
    prep: 'in', wohin: false, sentence: 'Sie lebt in der Schweiz.', also: ['In der Schweiz lebt sie.'],
    distractors: [{ tile: 'die', replaces: 'der', why: 'die — Akkusativ (куди?). Жити де? → der.' }, { tile: 'fährt', replaces: 'lebt', why: 'fahren — рух. Тут де? → lebt.' }],
    uk: 'Вона живе в Швейцарії.', why: 'leben — де? Wo → Dativ: in der Schweiz (у Швейцарії).',
  },
  {
    prep: 'zwischen', wohin: true, sentence: 'Wir legen den Ball zwischen die Kinder.', also: ['Zwischen die Kinder legen wir den Ball.'],
    distractors: [{ tile: 'den', replaces: 'die', why: 'den — Dativ мн. (де?). Кладемо куди? → die.' }, { tile: 'liegen', replaces: 'legen', why: 'liegen = лежати. Класти — legen: legen.' }],
    uk: 'Ми кладемо м’яч між дітей.', why: 'legen — куди? Wohin → Akkusativ: zwischen die Kinder (між дітей).',
  },
];

/** «Виправ помилку»: key = the preposition; p 1 = Wohin (Akkusativ), 0 = Wo (Dativ). */
export const TWO_WAY_FIX: readonly FixRow[] = [
  { key: 'auf', p: 0, wrong: 'Das Buch liegt auf den Tisch.', right: 'Das Buch liegt auf dem Tisch.', also: [], uk: 'Книжка лежить на столі.', why: 'liegen — де? Wo → Dativ: auf dem Tisch.' },
  { key: 'an', p: 0, wrong: 'Das Bild hängt auf der Wand.', right: 'Das Bild hängt an der Wand.', also: [], uk: 'Картина висить на стіні.', why: 'hängen — де? Стіна вертикальна: an der Wand, а не auf.' },
  { key: 'auf', p: 0, wrong: 'Die Blumen stehen auf den Balkon.', right: 'Die Blumen stehen auf dem Balkon.', also: [], uk: 'Квіти стоять на балконі.', why: 'stehen — де? Wo → Dativ: auf dem Balkon. Den — це Akkusativ.' },
  { key: 'auf', p: 1, wrong: 'Ich liege das Handy auf den Tisch.', right: 'Ich lege das Handy auf den Tisch.', also: [], uk: 'Я кладу телефон на стіл.', why: 'Кладу = legen, не liegen (лежати). Куди? → auf den Tisch.' },
  { key: 'neben', p: 0, wrong: 'Die Lampe stellt neben dem Bett.', right: 'Die Lampe steht neben dem Bett.', also: [], uk: 'Лампа стоїть біля ліжка.', why: 'stehen = стояти. Де? Стоїть — steht, а не stellt (ставить).' },
  { key: 'in', p: 1, wrong: 'Ich gehe im Kino.', right: 'Ich gehe ins Kino.', also: ['Ich gehe in das Kino.'], uk: 'Я йду в кінотеатр.', why: 'gehen — куди? Wohin → Akkusativ: in das Kino = ins Kino.' },
  { key: 'in', p: 0, wrong: 'Das Buch steht ins Regal.', right: 'Das Buch steht im Regal.', also: ['Das Buch steht in dem Regal.'], uk: 'Книжка стоїть у стелажі.', why: 'stehen — де? Wo → Dativ: in dem Regal = im Regal. Ins — рух.' },
  { key: 'in', p: 0, wrong: 'Ich wohne in die Ukraine.', right: 'Ich wohne in der Ukraine.', also: [], uk: 'Я живу в Україні.', why: 'wohnen — де? Wo → Dativ: in der Ukraine. Die — це Akkusativ.' },
  { key: 'in', p: 1, wrong: 'Wir fliegen in der Türkei.', right: 'Wir fliegen in die Türkei.', also: [], uk: 'Ми летимо в Туреччину.', why: 'fliegen — куди? Wohin → Akkusativ: in die Türkei. Der — це Dativ.' },
  { key: 'in', p: 0, wrong: 'Sie lebt in die Schweiz.', right: 'Sie lebt in der Schweiz.', also: [], uk: 'Вона живе в Швейцарії.', why: 'leben — де? Wo → Dativ: in der Schweiz (у Швейцарії).' },
  { key: 'auf', p: 1, wrong: 'Ich lege das Handy auf dem Tisch.', right: 'Ich lege das Handy auf den Tisch.', also: [], uk: 'Я кладу телефон на стіл.', why: 'legen — куди? Wohin → Akkusativ: auf den Tisch (на стіл).' },
  { key: 'an', p: 1, wrong: 'Ich hänge das Bild auf die Wand.', right: 'Ich hänge das Bild an die Wand.', also: [], uk: 'Я вішаю картину на стіну.', why: 'Стіна вертикальна: an, а не auf. Вішаю куди? → an die Wand.' },
  { key: 'an', p: 0, wrong: 'Das Schild hängt an die Tür.', right: 'Das Schild hängt an der Tür.', also: [], uk: 'Табличка висить на дверях.', why: 'hängen — де? Wo → Dativ: an der Tür. Die — це Akkusativ.' },
  { key: 'auf', p: 0, wrong: 'Die Vase steht auf den Regal.', right: 'Die Vase steht auf dem Regal.', also: [], uk: 'Ваза стоїть на стелажі.', why: 'stehen — де? Wo → Dativ: auf dem Regal. Den — це Akkusativ.' },
  { key: 'unter', p: 0, wrong: 'Die Katze liegt unter den Bett.', right: 'Die Katze liegt unter dem Bett.', also: [], uk: 'Кішка лежить під ліжком.', why: 'liegen — де? Wo → Dativ: unter dem Bett. Den — це Akkusativ.' },
  { key: 'unter', p: 1, wrong: 'Ich lege die Decke unter dem Baum.', right: 'Ich lege die Decke unter den Baum.', also: [], uk: 'Я кладу ковдру під дерево.', why: 'legen — куди? Wohin → Akkusativ: unter den Baum (під дерево).' },
  { key: 'vor', p: 0, wrong: 'Das Auto steht vor die Garage.', right: 'Das Auto steht vor der Garage.', also: [], uk: 'Машина стоїть перед гаражем.', why: 'stehen — де? Wo → Dativ: vor der Garage. Die — це Akkusativ.' },
  { key: 'vor', p: 1, wrong: 'Ich stelle das Fahrrad vor der Tür.', right: 'Ich stelle das Fahrrad vor die Tür.', also: [], uk: 'Я ставлю велосипед перед дверима.', why: 'stellen — куди? Wohin → Akkusativ: vor die Tür. Der — це Dativ.' },
  { key: 'hinter', p: 0, wrong: 'Der Ball liegt hinter den Schrank.', right: 'Der Ball liegt hinter dem Schrank.', also: [], uk: 'М’яч лежить за шафою.', why: 'liegen — де? Wo → Dativ: hinter dem Schrank. Den — це Akkusativ.' },
  { key: 'hinter', p: 0, wrong: 'Die Katze sitzt hinter den Schrank.', right: 'Die Katze sitzt hinter dem Schrank.', also: [], uk: 'Кішка сидить за шафою.', why: 'sitzen — де? Wo → Dativ: hinter dem Schrank. Den — це Akkusativ.' },
  { key: 'über', p: 0, wrong: 'Über das Dach hängt eine Wolke.', right: 'Über dem Dach hängt eine Wolke.', also: [], uk: 'Над дахом висить хмара.', why: 'hängen — де? Wo → Dativ: über dem Dach. Das — це Akkusativ.' },
  { key: 'über', p: 1, wrong: 'Ich hänge die Lampe über dem Sofa.', right: 'Ich hänge die Lampe über das Sofa.', also: [], uk: 'Я вішаю лампу над диваном.', why: 'hängen — куди? Wohin → Akkusativ: über das Sofa. Dem — це Dativ.' },
  { key: 'zwischen', p: 0, wrong: 'Der Tisch steht zwischen die Stühle.', right: 'Der Tisch steht zwischen den Stühlen.', also: [], uk: 'Стіл стоїть між стільцями.', why: 'stehen — де? Wo → Dativ мн.: zwischen den Stühlen. Die — Akkusativ.' },
  { key: 'zwischen', p: 1, wrong: 'Ich stelle den Tisch zwischen den Stühlen.', right: 'Ich stelle den Tisch zwischen die Stühle.', also: [], uk: 'Я ставлю стіл між стільці.', why: 'stellen — куди? Wohin → Akkusativ: zwischen die Stühle.' },
  { key: 'neben', p: 1, wrong: 'Ich stelle die Lampe neben dem Bett.', right: 'Ich stelle die Lampe neben das Bett.', also: [], uk: 'Я ставлю лампу біля ліжка.', why: 'stellen — куди? Wohin → Akkusativ: neben das Bett. Dem — це Dativ.' },
  { key: 'an', p: 0, wrong: 'Wir sind ans Meer.', right: 'Wir sind am Meer.', also: ['Wir sind an dem Meer.'], uk: 'Ми біля моря.', why: 'sein — де? Wo → Dativ: am Meer (an dem Meer). Ans — рух.' },
  { key: 'an', p: 1, wrong: 'Wir fahren am Meer.', right: 'Wir fahren ans Meer.', also: ['Wir fahren an das Meer.'], uk: 'Ми їдемо до моря.', why: 'fahren — куди? Wohin → Akkusativ: ans Meer (an das Meer).' },
  { key: 'in', p: 0, wrong: 'Ich bin ins Kino.', right: 'Ich bin im Kino.', also: ['Ich bin in dem Kino.'], uk: 'Я в кінотеатрі.', why: 'sein — де? Wo → Dativ: im Kino (in dem Kino). Ins — рух.' },
  { key: 'vor', p: 0, wrong: 'Das Fahrrad steht vor den Haus.', right: 'Das Fahrrad steht vor dem Haus.', also: [], uk: 'Велосипед стоїть перед будинком.', why: 'stehen — де? Wo → Dativ: vor dem Haus. Den — це Akkusativ.' },
  { key: 'unter', p: 0, wrong: 'Die Schuhe legen unter dem Bett.', right: 'Die Schuhe liegen unter dem Bett.', also: [], uk: 'Черевики лежать під ліжком.', why: 'liegen = лежати. Де? → Dativ: unter dem Bett. Legen — класти.' },
  { key: 'über', p: 0, wrong: 'Die Lampe liegt über dem Tisch.', right: 'Die Lampe hängt über dem Tisch.', also: [], uk: 'Лампа висить над столом.', why: 'liegen = лежати. Лампа висить: hängen, Wo → Dativ.' },
  { key: 'an', p: 0, wrong: 'Das Bild liegt an der Wand.', right: 'Das Bild hängt an der Wand.', also: [], uk: 'Картина висить на стіні.', why: 'liegen = лежати. Картина висить на стіні: hängen, Wo → Dativ.' },
];

/** «Мікс»: the three groups of prepositions together. */
export const TWO_WAY_MIX: readonly TwoWayMixRow[] = [
  { prep: 'mit', p: 0, de: 'Ich fahre mit ___ Bus.', noun: 'der Bus', answer: 'dem', also: [], uk: 'Я їду автобусом.', why: 'mit — завжди Dativ: dem Bus.', traps: [{ text: 'den', why: 'den — Akkusativ; mit завжди з Dativ.' }] },
  { prep: 'durch', p: 1, de: 'Wir gehen durch ___ Wald.', noun: 'der Wald', answer: 'den', also: [], uk: 'Ми йдемо через ліс.', why: 'durch + Akkusativ: der Wald → den Wald.', traps: [{ text: 'dem', why: 'dem — це Dativ; durch завжди вимагає Akkusativ: den.' }, { text: 'der', why: 'der — Nominativ; після durch стоїть Akkusativ: den.' }] },
  { prep: 'für', p: 1, de: 'Ich bin für ___ Idee.', noun: 'die Idee', answer: 'die', also: [], uk: 'Я за цю ідею.', why: 'für + Akkusativ: die Idee лишається die (за ідею).', traps: [{ text: 'der', why: 'der — Dativ жіночого роду; für вимагає Akkusativ: die.' }, { text: 'dem', why: 'dem — Dativ; для für завжди Akkusativ: die.' }] },
  { prep: 'gegen', p: 1, de: 'Ich bin gegen ___ Regeln.', noun: 'die Regeln', answer: 'die', also: [], uk: 'Я проти цих правил.', why: 'gegen + Akkusativ мн.: die Regeln лишається die (проти правил).', traps: [{ text: 'den', why: 'den — Dativ мн.; gegen вимагає Akkusativ: die.' }, { text: 'der', why: 'der — не для множини; gegen з Akkusativ: die.' }] },
  { prep: 'ohne', p: 1, de: 'Ich kann nicht ohne ___ Bruder leben.', noun: 'der Bruder', answer: 'den', also: [], uk: 'Я не можу жити без брата.', why: 'ohne + Akkusativ: der Bruder → den Bruder (без брата).', traps: [{ text: 'dem', why: 'dem — Dativ; ohne вимагає Akkusativ: den.' }, { text: 'der', why: 'der — Nominativ; після ohne стоїть Akkusativ: den.' }] },
  { prep: 'um', p: 1, de: 'Sechs Stühle stehen um ___ Tisch.', noun: 'der Tisch', answer: 'den', also: [], uk: 'Навколо столу стоять шість стільців.', why: 'um + Akkusativ: der Tisch → den Tisch (навколо столу).', traps: [{ text: 'dem', why: 'dem — Dativ; тут um з Akkusativ, бо це навколо.' }, { text: 'der', why: 'der — Nominativ; після um стоїть Akkusativ: den.' }] },
  { prep: 'aus', p: 0, de: 'Ich gehe aus ___ Apotheke.', noun: 'die Apotheke', answer: 'der', also: [], uk: 'Я виходжу з аптеки.', why: 'aus + Dativ: die Apotheke → der Apotheke (з аптеки).', traps: [{ text: 'die', why: 'die — Nominativ або Akkusativ; після aus стоїть Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; aus вимагає Dativ: der.' }] },
  { prep: 'von', p: 0, de: 'Ich gehe von ___ Fußballplatz.', noun: 'der Fußballplatz', answer: 'dem', also: [], uk: 'Я йду з футбольного поля.', why: 'von + Dativ: der Fußballplatz → dem Fußballplatz (з поля).', traps: [{ text: 'den', why: 'den — Akkusativ; von вимагає Dativ: dem.' }, { text: 'der', why: 'der — Dativ жіночого роду; тут чоловічий: dem.' }] },
  { prep: 'bei', p: 0, de: 'Ich bin bei ___ Freundin.', noun: 'die Freundin', answer: 'der', also: [], uk: 'Я у подруги.', why: 'bei + Dativ: die Freundin → der Freundin (у подруги).', traps: [{ text: 'die', why: 'die — Nominativ; після bei стоїть Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; bei вимагає Dativ: der.' }] },
  { prep: 'bei', p: 0, de: 'Ich bin bei ___ Arbeit.', noun: 'die Arbeit', answer: 'der', also: [], uk: 'Я на роботі.', why: 'bei + Dativ: die Arbeit → der Arbeit (на роботі).', traps: [{ text: 'die', why: 'die — Nominativ; після bei стоїть Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; bei вимагає Dativ: der.' }] },
  { prep: 'nach', p: 0, de: 'Nach ___ Essen gehen wir spazieren.', noun: 'das Essen', answer: 'dem', also: [], uk: 'Після їжі ми гуляємо.', why: 'nach + Dativ: das Essen → dem Essen (після їжі).', traps: [{ text: 'das', why: 'das — після nach потрібен Dativ: dem.' }, { text: 'den', why: 'den — Akkusativ; nach з Dativ, коли це «після».' }] },
  { prep: 'zu', p: 0, de: 'Ich gehe ___ Arzt.', noun: 'zu + der Arzt', answer: 'zum', also: ['zu dem'], uk: 'Я йду до лікаря.', why: 'zu + dem = zum: рух до лікаря (zu dem Arzt).', traps: [{ text: 'vom', why: 'vom — звідки (von). Рух до лікаря: zum.' }, { text: 'den', why: 'den — Akkusativ без zu. Після zu стоїть Dativ: zum.' }] },
  { prep: 'zu', p: 0, de: 'Ich gehe ___ Arbeit.', noun: 'zu + die Arbeit', answer: 'zur', also: ['zu der'], uk: 'Я йду на роботу.', why: 'zu + der = zur: рух до роботи (zu der Arbeit).', traps: [{ text: 'zum', why: 'zum — для чоловічого або середнього роду; die Arbeit — жіночий: zur.' }, { text: 'die', why: 'die — Akkusativ; після zu стоїть Dativ: zur.' }] },
  { prep: 'in', p: 0, de: 'Ich wohne in ___ Ukraine.', noun: 'die Ukraine', answer: 'der', also: [], uk: 'Я живу в Україні.', why: 'in + Dativ: де? Жити в Україні → in der Ukraine.', traps: [{ text: 'die', why: 'die — Akkusativ або Nominativ; де? → Dativ: der.' }, { text: 'in die', why: 'in die — напрям (куди?). Жити де? → der.' }] },
  { prep: 'in', p: 1, de: 'Wir fliegen in ___ Türkei.', noun: 'die Türkei', answer: 'die', also: [], uk: 'Ми летимо в Туреччину.', why: 'in + Akkusativ: куди? Летимо в Туреччину → in die Türkei.', traps: [{ text: 'der', why: 'der — Dativ (де?); летимо куди? → die.' }, { text: 'den', why: 'den — Akkusativ чол.; Türkei жіночого роду: die.' }] },
  { prep: 'in', p: 0, de: 'Sie lebt in ___ Schweiz.', noun: 'die Schweiz', answer: 'der', also: [], uk: 'Вона живе в Швейцарії.', why: 'in + Dativ: де? Жити в Швейцарії → in der Schweiz.', traps: [{ text: 'die', why: 'die — Akkusativ або Nominativ; де? → Dativ: der.' }, { text: 'in die', why: 'in die — напрям (куди?). Жити де? → der.' }] },
  { prep: 'an', p: 0, de: 'Die Uhr hängt an ___ Wand.', noun: 'die Wand', answer: 'der', also: [], uk: 'Годинник висить на стіні.', why: 'an + Dativ: де? Висить на стіні → an der Wand.', traps: [{ text: 'die', why: 'die — Akkusativ або Nominativ. Висить де? → der.' }, { text: 'den', why: 'den — Akkusativ чол.; тут Dativ жіночого роду: der.' }] },
  { prep: 'an', p: 1, de: 'Ich hänge das Schild an ___ Tür.', noun: 'die Tür', answer: 'die', also: [], uk: 'Я вішаю табличку на двері.', why: 'an + Akkusativ: куди? Вішаю на двері → an die Tür.', traps: [{ text: 'der', why: 'der — Dativ (де?). Вішаю куди? → die.' }, { text: 'den', why: 'den — Akkusativ чол.; Tür жіночого роду: die.' }] },
  { prep: 'auf', p: 0, de: 'Die Katze schläft auf ___ Sofa.', noun: 'das Sofa', answer: 'dem', also: [], uk: 'Кішка спить на дивані.', why: 'auf + Dativ: де? Спить на дивані → auf dem Sofa.', traps: [{ text: 'das', why: 'das — Nominativ/Akkusativ; після auf де? → Dativ: dem.' }, { text: 'den', why: 'den — Akkusativ (куди?); спить де? → dem.' }] },
  { prep: 'auf', p: 1, de: 'Ich lege das Kissen auf ___ Bett.', noun: 'das Bett', answer: 'das', also: [], uk: 'Я кладу подушку на ліжко.', why: 'auf + Akkusativ: куди? Кладу на ліжко → auf das Bett.', traps: [{ text: 'dem', why: 'dem — Dativ (де?); кладу куди? → das.' }, { text: 'den', why: 'den — Akkusativ чол.; Bett середнього роду: das.' }] },
  { prep: 'hinter', p: 0, de: 'Der Ball liegt hinter ___ Schrank.', noun: 'der Schrank', answer: 'dem', also: [], uk: 'М’яч лежить за шафою.', why: 'hinter + Dativ: де? Лежить за шафою → hinter dem Schrank.', traps: [{ text: 'den', why: 'den — Akkusativ (куди?); лежить де? → dem.' }, { text: 'vor dem', why: 'vor — перед. За шафою — hinter.' }] },
  { prep: 'hinter', p: 1, de: 'Die Katze läuft hinter ___ Baum.', noun: 'der Baum', answer: 'den', also: [], uk: 'Кішка біжить за дерево.', why: 'hinter + Akkusativ: куди? Біжить за дерево → hinter den Baum.', traps: [{ text: 'dem', why: 'dem — Dativ (де?); біжить куди? → den.' }, { text: 'vor den', why: 'vor — перед. За дерево (рух) — hinter.' }] },
  { prep: 'in', p: 0, de: 'Die Kinder spielen ___ Park.', noun: 'in + der Park', answer: 'im', also: ['in dem'], uk: 'Діти грають у парку.', why: 'in + Dativ: де? Грають у парку → in dem Park = im Park.', traps: [{ text: 'in den', why: 'in den — Akkusativ (куди?). Грають де? → im.' }, { text: 'auf dem', why: 'auf — на горизонтальному. У парку — in.' }] },
  { prep: 'in', p: 1, de: 'Ich gehe in ___ Küche.', noun: 'die Küche', answer: 'die', also: [], uk: 'Я йду на кухню.', why: 'in + Akkusativ: куди? Йду на кухню → in die Küche.', traps: [{ text: 'der', why: 'der — Dativ (де?); йду куди? → die.' }, { text: 'den', why: 'den — Akkusativ чол.; Küche жіночого роду: die.' }] },
  { prep: 'neben', p: 0, de: 'Die Bank steht neben ___ Tür.', noun: 'die Tür', answer: 'der', also: [], uk: 'Лавка стоїть біля дверей.', why: 'neben + Dativ: де? Стоїть біля дверей → neben der Tür.', traps: [{ text: 'die', why: 'die — Nominativ/Akkusativ; де? → Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; neben з Dativ, коли де?: der.' }] },
  { prep: 'neben', p: 1, de: 'Ich stelle den Stuhl neben ___ Tisch.', noun: 'der Tisch', answer: 'den', also: [], uk: 'Я ставлю стілець біля столу.', why: 'neben + Akkusativ: куди? Ставлю біля столу → neben den Tisch.', traps: [{ text: 'dem', why: 'dem — Dativ (де?); ставлю куди? → den.' }, { text: 'der', why: 'der — Nominativ; після neben у напрямку — Akkusativ: den.' }] },
  { prep: 'über', p: 0, de: 'Die Lampe hängt über ___ Tisch.', noun: 'der Tisch', answer: 'dem', also: [], uk: 'Лампа висить над столом.', why: 'über + Dativ: де? Висить над столом → über dem Tisch.', traps: [{ text: 'den', why: 'den — Akkusativ (куди?); висить де? → dem.' }, { text: 'unter dem', why: 'unter — під. Над столом — über.' }] },
  { prep: 'über', p: 1, de: 'Ich hänge die Lampe über ___ Bett.', noun: 'das Bett', answer: 'das', also: [], uk: 'Я вішаю лампу над ліжком.', why: 'über + Akkusativ: куди? Вішаю куди → über das Bett.', traps: [{ text: 'dem', why: 'dem — Dativ (де?); вішаю куди? → das.' }, { text: 'unter das', why: 'unter — під. Над ліжком — über.' }] },
  { prep: 'unter', p: 0, de: 'Die Schuhe liegen unter ___ Bett.', noun: 'das Bett', answer: 'dem', also: [], uk: 'Черевики лежать під ліжком.', why: 'unter + Dativ: де? Лежать під ліжком → unter dem Bett.', traps: [{ text: 'das', why: 'das — Akkusativ (куди?); лежать де? → dem.' }, { text: 'über dem', why: 'über — над. Під ліжком — unter.' }] },
  { prep: 'unter', p: 1, de: 'Die Katze läuft unter ___ Bank.', noun: 'die Bank', answer: 'die', also: [], uk: 'Кішка біжить під лавку.', why: 'unter + Akkusativ: куди? Біжить під лавку → unter die Bank.', traps: [{ text: 'der', why: 'der — Dativ (де?); біжить куди? → die.' }, { text: 'über die', why: 'über — над. Під лавку — unter.' }] },
  { prep: 'vor', p: 0, de: 'Das Auto steht vor ___ Garage.', noun: 'die Garage', answer: 'der', also: [], uk: 'Машина стоїть перед гаражем.', why: 'vor + Dativ: де? Стоїть перед гаражем → vor der Garage.', traps: [{ text: 'die', why: 'die — Akkusativ (куди?); стоїть де? → der.' }, { text: 'hinter der', why: 'hinter — за. Перед гаражем — vor.' }] },
  { prep: 'vor', p: 1, de: 'Ich stelle das Fahrrad vor ___ Haus.', noun: 'das Haus', answer: 'das', also: [], uk: 'Я ставлю велосипед перед будинком.', why: 'vor + Akkusativ: куди? → vor das Haus.', traps: [{ text: 'dem', why: 'dem — Dativ (де?); ставлю куди? → das.' }, { text: 'hinter das', why: 'hinter — за. Перед будинком — vor.' }] },
  { prep: 'zwischen', p: 0, de: 'Die Tasche liegt zwischen ___ Schuhen.', noun: 'die Schuhe', answer: 'den', also: [], uk: 'Сумка лежить між черевиками.', why: 'zwischen + Dativ мн.: де? → zwischen den Schuhen.', traps: [{ text: 'die', why: 'die — Akkusativ мн.; лежить де? → den.' }, { text: 'dem', why: 'dem — Dativ однини; тут множина: den.' }] },
  { prep: 'zwischen', p: 1, de: 'Ich setze mich zwischen ___ Freunde.', noun: 'die Freunde', answer: 'die', also: [], uk: 'Я сідаю між друзів.', why: 'zwischen + Akkusativ мн.: куди? Сідаю між друзів → die Freunde.', traps: [{ text: 'den', why: 'den — Dativ мн.; сідаю куди? → die.' }, { text: 'dem', why: 'dem — Dativ однини; тут Akkusativ мн.: die.' }] },
  { prep: 'durch', p: 1, de: 'Der Zug fährt durch ___ Tunnel.', noun: 'der Tunnel', answer: 'den', also: [], uk: 'Потяг їде крізь тунель.', why: 'durch + Akkusativ: der Tunnel → den Tunnel.', traps: [{ text: 'dem', why: 'dem — Dativ; durch завжди вимагає Akkusativ: den.' }, { text: 'der', why: 'der — Nominativ; після durch стоїть Akkusativ: den.' }] },
  { prep: 'durch', p: 1, de: 'Die Kinder laufen durch ___ Wiese.', noun: 'die Wiese', answer: 'die', also: [], uk: 'Діти бігають через луку.', why: 'durch + Akkusativ: die Wiese лишається die (через луку).', traps: [{ text: 'der', why: 'der — Dativ жіночого роду; durch вимагає Akkusativ: die.' }, { text: 'dem', why: 'dem — Dativ; після durch стоїть Akkusativ: die.' }] },
  { prep: 'für', p: 1, de: 'Das Geschenk ist für ___ Mutter.', noun: 'die Mutter', answer: 'die', also: [], uk: 'Подарунок для мами.', why: 'für + Akkusativ: die Mutter лишається die (для мами).', traps: [{ text: 'der', why: 'der — Dativ жіночого роду; für вимагає Akkusativ: die.' }, { text: 'dem', why: 'dem — Dativ; для für завжди Akkusativ: die.' }] },
  { prep: 'für', p: 1, de: 'Der Kuchen ist für ___ Kinder.', noun: 'die Kinder', answer: 'die', also: [], uk: 'Цей пиріг для дітей.', why: 'für + Akkusativ мн.: die Kinder лишається die (для дітей).', traps: [{ text: 'den', why: 'den — Dativ мн.; für вимагає Akkusativ: die.' }, { text: 'der', why: 'der — не для множини; für з Akkusativ: die.' }] },
  { prep: 'gegen', p: 1, de: 'Ich spiele gegen ___ Mannschaft.', noun: 'die Mannschaft', answer: 'die', also: [], uk: 'Я граю проти команди.', why: 'gegen + Akkusativ: die Mannschaft лишається die (проти команди).', traps: [{ text: 'der', why: 'der — Dativ жіночого роду; gegen вимагає Akkusativ: die.' }, { text: 'den', why: 'den — Akkusativ чол.; Mannschaft жіночого роду: die.' }] },
  { prep: 'gegen', p: 1, de: 'Ich habe nichts gegen ___ Lehrer.', noun: 'der Lehrer', answer: 'den', also: [], uk: 'Я нічого не маю проти вчителя.', why: 'gegen + Akkusativ: der Lehrer → den Lehrer (проти вчителя).', traps: [{ text: 'dem', why: 'dem — Dativ; gegen вимагає Akkusativ: den.' }, { text: 'der', why: 'der — Nominativ; після gegen стоїть Akkusativ: den.' }] },
  { prep: 'ohne', p: 1, de: 'Er geht ohne ___ Jacke raus.', noun: 'die Jacke', answer: 'die', also: [], uk: 'Він виходить без куртки.', why: 'ohne + Akkusativ: die Jacke лишається die (без куртки).', traps: [{ text: 'der', why: 'der — Dativ жіночого роду; ohne вимагає Akkusativ: die.' }, { text: 'dem', why: 'dem — Dativ; ohne завжди з Akkusativ: die.' }] },
  { prep: 'ohne', p: 1, de: 'Ich trinke Kaffee ohne ___ Zucker.', noun: 'der Zucker', answer: 'den', also: [], uk: 'Я п’ю каву без цукру.', why: 'ohne + Akkusativ: der Zucker → den Zucker (без цукру).', traps: [{ text: 'dem', why: 'dem — Dativ; ohne вимагає Akkusativ: den.' }, { text: 'der', why: 'der — Nominativ; після ohne стоїть Akkusativ: den.' }] },
  { prep: 'um', p: 1, de: 'Der Park liegt gleich um ___ Ecke.', noun: 'die Ecke', answer: 'die', also: [], uk: 'Парк розташований одразу за рогом.', why: 'um + Akkusativ: die Ecke лишається die (за рогом).', traps: [{ text: 'der', why: 'der — Dativ жіночого роду; um вимагає Akkusativ: die.' }, { text: 'dem', why: 'dem — Dativ; після um стоїть Akkusativ: die.' }] },
  { prep: 'um', p: 1, de: 'Wir sitzen um ___ Tisch herum.', noun: 'der Tisch', answer: 'den', also: [], uk: 'Ми сидимо навколо столу.', why: 'um + Akkusativ: der Tisch → den Tisch (навколо столу).', traps: [{ text: 'dem', why: 'dem — Dativ; тут um з Akkusativ, бо це навколо.' }, { text: 'der', why: 'der — Nominativ; після um стоїть Akkusativ: den.' }] },
  { prep: 'aus', p: 0, de: 'Ich komme aus ___ Schweiz.', noun: 'die Schweiz', answer: 'der', also: [], uk: 'Я зі Швейцарії.', why: 'aus + Dativ: die Schweiz → der Schweiz (з країни).', traps: [{ text: 'die', why: 'die — Nominativ; після aus завжди Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; aus вимагає Dativ: der.' }] },
  { prep: 'von', p: 0, de: 'Der Brief ist von ___ Oma.', noun: 'die Oma', answer: 'der', also: [], uk: 'Лист від бабусі.', why: 'von + Dativ: die Oma → der Oma (від людини).', traps: [{ text: 'die', why: 'die — Nominativ; після von завжди Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; von вимагає Dativ: der.' }] },
  { prep: 'mit', p: 0, de: 'Ich spiele gern mit ___ Freunden.', noun: 'die Freunde', answer: 'den', also: [], uk: 'Я люблю гратися з друзями.', why: 'mit + Dativ мн.: die Freunde → den Freunden (з друзями).', traps: [{ text: 'die', why: 'die — Akkusativ мн.; mit вимагає Dativ: den.' }, { text: 'dem', why: 'dem — Dativ однини; тут множина: den.' }] },
  { prep: 'mit', p: 0, de: 'Sie schneidet das Brot mit ___ Messer.', noun: 'das Messer', answer: 'dem', also: [], uk: 'Вона ріже хліб ножем.', why: 'mit + Dativ: das Messer → dem Messer (чим ріже — ножем).', traps: [{ text: 'das', why: 'das — Nominativ/Akkusativ; після mit стоїть Dativ: dem.' }, { text: 'einen', why: 'einen — Akkusativ; mit вимагає Dativ: dem.' }] },
  { prep: 'nach', p: 0, de: 'Nach ___ Regen kommt die Sonne.', noun: 'der Regen', answer: 'dem', also: [], uk: 'Після дощу з’являється сонце.', why: 'nach + Dativ: der Regen → dem Regen (після дощу).', traps: [{ text: 'den', why: 'den — Akkusativ; nach з Dativ, коли це «після».' }, { text: 'der', why: 'der — Nominativ; після nach стоїть Dativ: dem.' }] },
  { prep: 'seit', p: 0, de: 'Ich lerne seit ___ Sommer Deutsch.', noun: 'der Sommer', answer: 'dem', also: [], uk: 'Я вчу німецьку з літа.', why: 'seit + Dativ: der Sommer → dem Sommer (з літа досі).', traps: [{ text: 'den', why: 'den — Akkusativ; seit вимагає Dativ: dem.' }, { text: 'der', why: 'der — Nominativ; після seit стоїть Dativ: dem.' }] },
  { prep: 'außer', p: 0, de: 'Außer ___ Eltern kommt niemand.', noun: 'die Eltern', answer: 'den', also: [], uk: 'Окрім батьків ніхто не прийде.', why: 'außer + Dativ мн.: die Eltern → den Eltern (окрім батьків).', traps: [{ text: 'die', why: 'die — Nominativ; після außer стоїть Dativ мн.: den.' }, { text: 'der', why: 'der — Dativ однини; тут множина: den.' }] },
  { prep: 'gegenüber', p: 0, de: 'Die Bank liegt ___ Park gegenüber.', noun: 'der Park', answer: 'dem', also: [], uk: 'Банк розташований навпроти парку.', why: 'gegenüber + Dativ: der Park → dem Park (навпроти парку).', traps: [{ text: 'den', why: 'den — Akkusativ; gegenüber вимагає Dativ: dem.' }, { text: 'der', why: 'der — Dativ жіночого роду; тут чоловічий: dem.' }] },
  { prep: 'bei', p: 0, de: 'Ich wohne bei ___ Onkel.', noun: 'der Onkel', answer: 'dem', also: [], uk: 'Я живу у дядька.', why: 'bei + Dativ: der Onkel → dem Onkel (у дядька).', traps: [{ text: 'den', why: 'den — Akkusativ; bei вимагає Dativ: dem.' }, { text: 'der', why: 'der — Dativ жіночого роду; тут чоловічий: dem.' }] },
  { prep: 'zu', p: 0, de: 'Morgen gehen wir zu ___ Oma.', noun: 'die Oma', answer: 'der', also: [], uk: 'Завтра ми йдемо до бабусі.', why: 'zu + Dativ: die Oma → der Oma (до бабусі).', traps: [{ text: 'die', why: 'die — Nominativ/Akkusativ; після zu стоїть Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; zu вимагає Dativ: der.' }] },
  { prep: 'in', p: 1, de: 'Wir gehen ___ Park.', noun: 'in + der Park', answer: 'in den', also: [], uk: 'Ми йдемо в парк.', why: 'in + Akkusativ: рух у парк → in den Park.', traps: [{ text: 'im', why: 'im — Dativ (де?). Йдемо куди? → in den.' }, { text: 'in dem', why: 'in dem — Dativ. Рух у парк: in den.' }] },
  { prep: 'an', p: 1, de: 'Ich gehe ___ Meer.', noun: 'an + das Meer', answer: 'ans', also: ['an das'], uk: 'Я йду до моря.', why: 'an + Akkusativ: рух до моря → ans Meer (an das Meer).', traps: [{ text: 'am', why: 'am — Dativ (де?). Йду куди? → ans.' }, { text: 'an dem', why: 'an dem — Dativ. Рух до моря: an das = ans.' }] },
  { prep: 'auf', p: 1, de: 'Ich gehe ___ Balkon.', noun: 'auf + der Balkon', answer: 'auf den', also: [], uk: 'Я виходжу на балкон.', why: 'auf + Akkusativ: рух на балкон → auf den Balkon.', traps: [{ text: 'auf dem', why: 'dem — Dativ (де?). Виходжу куди? → den.' }, { text: 'in den', why: 'in — всередину. Балкон горизонтальний: auf.' }] },
  { prep: 'außer', p: 0, de: 'Außer ___ Katze haben wir keine Tiere.', noun: 'die Katze', answer: 'der', also: [], uk: 'Окрім кішки тварин у нас немає.', why: 'außer + Dativ: die Katze → der Katze (окрім кішки).', traps: [{ text: 'die', why: 'die — Nominativ; після außer стоїть Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; außer вимагає Dativ: der.' }] },
  { prep: 'gegenüber', p: 0, de: 'Das Café liegt ___ Schule gegenüber.', noun: 'die Schule', answer: 'der', also: [], uk: 'Кафе розташоване навпроти школи.', why: 'gegenüber + Dativ: die Schule → der Schule (навпроти школи).', traps: [{ text: 'die', why: 'die — Nominativ/Akkusativ; gegenüber вимагає Dativ: der.' }, { text: 'den', why: 'den — Akkusativ; gegenüber вимагає Dativ: der.' }] },
];

/** Module words of «Wo чи Wohin?» (the user's own cards). */
export const TWO_WAY_WORDS: readonly ModuleWord[] = [
  { id: 'wp-w-000', de: 'liegen', uk: 'лежати', group: 'verbs', note: 'Wo? + Dativ' },
  { id: 'wp-w-001', de: 'legen', uk: 'класти', group: 'verbs', note: 'Wohin? + Akkusativ' },
  { id: 'wp-w-002', de: 'stehen', uk: 'стояти', group: 'verbs', note: 'Wo? + Dativ' },
  { id: 'wp-w-003', de: 'stellen', uk: 'ставити', group: 'verbs', note: 'Wohin? + Akkusativ' },
  { id: 'wp-w-004', de: 'sitzen', uk: 'сидіти', group: 'verbs', note: 'Wo? + Dativ' },
  { id: 'wp-w-005', de: 'setzen', uk: 'садити', group: 'verbs', note: 'Wohin? + Akkusativ' },
  { id: 'wp-w-006', de: 'hängen', uk: 'висіти', group: 'verbs', note: 'Wo? + Dativ' },
  { id: 'wp-w-007', de: 'hängen', uk: 'вішати', group: 'verbs', note: 'Wohin? + Akkusativ' },
  { id: 'wp-w-008', de: 'stecken', uk: 'стирчати', group: 'verbs', note: 'Wo? + Dativ' },
  { id: 'wp-w-009', de: 'stecken', uk: 'вставляти', group: 'verbs', note: 'Wohin? + Akkusativ' },
  { id: 'wp-w-010', de: 'an', uk: 'на (вертикальній поверхні) або біля', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-011', de: 'auf', uk: 'на (горизонтальній поверхні)', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-012', de: 'hinter', uk: 'за або позаду', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-013', de: 'in', uk: 'в або у', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-014', de: 'neben', uk: 'біля або поруч', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-015', de: 'über', uk: 'над', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-016', de: 'unter', uk: 'під', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-017', de: 'vor', uk: 'перед', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-018', de: 'zwischen', uk: 'між', group: 'words', note: 'Wo? Dativ · Wohin? Akkusativ' },
  { id: 'wp-w-019', de: 'auf dem Tisch', uk: 'на столі', group: 'phrases', note: 'Wo? Dativ' },
  { id: 'wp-w-020', de: 'auf den Tisch', uk: 'на стіл', group: 'phrases', note: 'Wohin? Akkusativ' },
  { id: 'wp-w-021', de: 'in der Küche', uk: 'на кухні', group: 'phrases', note: 'Wo? Dativ' },
  { id: 'wp-w-022', de: 'in die Küche', uk: 'на кухню', group: 'phrases', note: 'Wohin? Akkusativ' },
  { id: 'wp-w-023', de: 'an der Wand', uk: 'на стіні', group: 'phrases', note: 'Wo? Dativ' },
  { id: 'wp-w-024', de: 'an die Wand', uk: 'на стіну', group: 'phrases', note: 'Wohin? Akkusativ' },
  { id: 'wp-w-025', de: 'im Kino', uk: 'у кінотеатрі', group: 'phrases', note: 'Wo? Dativ' },
  { id: 'wp-w-026', de: 'ins Kino', uk: 'в кінотеатр', group: 'phrases', note: 'Wohin? Akkusativ' },
];
