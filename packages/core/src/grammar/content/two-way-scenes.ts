// The drawings of «Картинка» (topic «Wo чи Wohin?»): each row is one place, asked twice: standing there (Wo?) and moving
// there (Wohin?). The answers come from the landmark and the preposition (two-way/items.ts). Ids are positional: only
// append.

import type { PlaceSceneRow } from '../types';

export const PLACE_SCENES: readonly PlaceSceneRow[] = [
  // auf
  { mover: 'cat', prep: 'auf', landmark: 'table', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить на столі.' }, move: { de: 'Die Katze springt ___.', verb: 'springt', uk: 'Кішка стрибає на стіл.' } },
  { mover: 'book', prep: 'auf', landmark: 'table', stay: { de: 'Das Buch liegt ___.', verb: 'liegt', uk: 'Книжка лежить на столі.' }, move: { de: 'Ich lege das Buch ___.', verb: 'lege', uk: 'Я кладу книжку на стіл.' } },
  { mover: 'cat', prep: 'auf', landmark: 'sofa', stay: { de: 'Die Katze liegt ___.', verb: 'liegt', uk: 'Кішка лежить на дивані.' }, move: { de: 'Die Katze springt ___.', verb: 'springt', uk: 'Кішка стрибає на диван.' } },
  { mover: 'book', prep: 'auf', landmark: 'box', stay: { de: 'Das Buch liegt ___.', verb: 'liegt', uk: 'Книжка лежить на ящику.' }, move: { de: 'Ich lege das Buch ___.', verb: 'lege', uk: 'Я кладу книжку на ящик.' } },
  { mover: 'cat', prep: 'auf', landmark: 'shelf', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить на стелажі.' }, move: { de: 'Die Katze springt ___.', verb: 'springt', uk: 'Кішка стрибає на стелаж.' } },
  // unter
  { mover: 'ball', prep: 'unter', landmark: 'table', stay: { de: 'Der Ball liegt ___.', verb: 'liegt', uk: 'М’яч лежить під столом.' }, move: { de: 'Der Ball rollt ___.', verb: 'rollt', uk: 'М’яч котиться під стіл.' } },
  { mover: 'ball', prep: 'unter', landmark: 'bed', stay: { de: 'Der Ball liegt ___.', verb: 'liegt', uk: 'М’яч лежить під ліжком.' }, move: { de: 'Der Ball rollt ___.', verb: 'rollt', uk: 'М’яч котиться під ліжко.' } },
  { mover: 'cat', prep: 'unter', landmark: 'bench', stay: { de: 'Die Katze schläft ___.', verb: 'schläft', uk: 'Кішка спить під лавкою.' }, move: { de: 'Die Katze läuft ___.', verb: 'läuft', uk: 'Кішка біжить під лавку.' } },
  // neben
  { mover: 'lamp', prep: 'neben', landmark: 'wardrobe', stay: { de: 'Die Lampe steht ___.', verb: 'steht', uk: 'Лампа стоїть біля шафи.' }, move: { de: 'Ich stelle die Lampe ___.', verb: 'stelle', uk: 'Я ставлю лампу біля шафи.' } },
  { mover: 'lamp', prep: 'neben', landmark: 'bed', stay: { de: 'Die Lampe steht ___.', verb: 'steht', uk: 'Лампа стоїть біля ліжка.' }, move: { de: 'Ich stelle die Lampe ___.', verb: 'stelle', uk: 'Я ставлю лампу біля ліжка.' } },
  { mover: 'bag', prep: 'neben', landmark: 'door', stay: { de: 'Die Tasche steht ___.', verb: 'steht', uk: 'Сумка стоїть біля дверей.' }, move: { de: 'Ich stelle die Tasche ___.', verb: 'stelle', uk: 'Я ставлю сумку біля дверей.' } },
  // vor
  { mover: 'cat', prep: 'vor', landmark: 'wardrobe', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить перед шафою.' }, move: { de: 'Die Katze läuft ___.', verb: 'läuft', uk: 'Кішка вибігає перед шафу.' } },
  { mover: 'ball', prep: 'vor', landmark: 'sofa', stay: { de: 'Der Ball liegt ___.', verb: 'liegt', uk: 'М’яч лежить перед диваном.' }, move: { de: 'Der Ball rollt ___.', verb: 'rollt', uk: 'М’яч котиться перед диван.' } },
  { mover: 'bag', prep: 'vor', landmark: 'door', stay: { de: 'Die Tasche steht ___.', verb: 'steht', uk: 'Сумка стоїть перед дверима.' }, move: { de: 'Ich stelle die Tasche ___.', verb: 'stelle', uk: 'Я ставлю сумку перед двері.' } },
  // hinter
  { mover: 'ball', prep: 'hinter', landmark: 'wardrobe', stay: { de: 'Der Ball liegt ___.', verb: 'liegt', uk: 'М’яч лежить за шафою.' }, move: { de: 'Der Ball rollt ___.', verb: 'rollt', uk: 'М’яч котиться за шафу.' } },
  { mover: 'cat', prep: 'hinter', landmark: 'sofa', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить за диваном.' }, move: { de: 'Die Katze läuft ___.', verb: 'läuft', uk: 'Кішка забігає за диван.' } },
  { mover: 'cat', prep: 'hinter', landmark: 'door', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить за дверима.' }, move: { de: 'Die Katze läuft ___.', verb: 'läuft', uk: 'Кішка забігає за двері.' } },
  // über
  { mover: 'pendant', prep: 'über', landmark: 'table', stay: { de: 'Die Lampe hängt ___.', verb: 'hängt', uk: 'Лампа висить над столом.' }, move: { de: 'Ich hänge die Lampe ___.', verb: 'hänge', uk: 'Я вішаю лампу над столом.' } },
  { mover: 'picture', prep: 'über', landmark: 'sofa', stay: { de: 'Das Bild hängt ___.', verb: 'hängt', uk: 'Картина висить над диваном.' }, move: { de: 'Ich hänge das Bild ___.', verb: 'hänge', uk: 'Я вішаю картину над диваном.' } },
  { mover: 'pendant', prep: 'über', landmark: 'bed', stay: { de: 'Die Lampe hängt ___.', verb: 'hängt', uk: 'Лампа висить над ліжком.' }, move: { de: 'Ich hänge die Lampe ___.', verb: 'hänge', uk: 'Я вішаю лампу над ліжком.' } },
  // in
  { mover: 'book', prep: 'in', landmark: 'wardrobe', stay: { de: 'Das Buch liegt ___.', verb: 'liegt', uk: 'Книжка лежить у шафі.' }, move: { de: 'Ich lege das Buch ___.', verb: 'lege', uk: 'Я кладу книжку в шафу.' } },
  { mover: 'cat', prep: 'in', landmark: 'box', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить у ящику.' }, move: { de: 'Die Katze springt ___.', verb: 'springt', uk: 'Кішка стрибає в ящик.' } },
  { mover: 'book', prep: 'in', landmark: 'shelf', stay: { de: 'Das Buch steht ___.', verb: 'steht', uk: 'Книжка стоїть у стелажі.' }, move: { de: 'Ich stelle das Buch ___.', verb: 'stelle', uk: 'Я ставлю книжку в стелаж.' } },
  // an: на вертикальному або впритул
  { mover: 'picture', prep: 'an', landmark: 'wall', stay: { de: 'Das Bild hängt ___.', verb: 'hängt', uk: 'Картина висить на стіні.' }, move: { de: 'Ich hänge das Bild ___.', verb: 'hänge', uk: 'Я вішаю картину на стіну.' } },
  { mover: 'picture', prep: 'an', landmark: 'door', stay: { de: 'Das Bild hängt ___.', verb: 'hängt', uk: 'Картина висить на дверях.' }, move: { de: 'Ich hänge das Bild ___.', verb: 'hänge', uk: 'Я вішаю картину на двері.' } },
  { mover: 'cat', prep: 'an', landmark: 'window', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить біля вікна.' }, move: { de: 'Die Katze geht ___.', verb: 'geht', uk: 'Кішка йде до вікна.' } },
  // zwischen
  { mover: 'cat', prep: 'zwischen', landmark: 'chairs', stay: { de: 'Die Katze sitzt ___.', verb: 'sitzt', uk: 'Кішка сидить між стільцями.' }, move: { de: 'Die Katze springt ___.', verb: 'springt', uk: 'Кішка стрибає між стільці.' } },
  { mover: 'ball', prep: 'zwischen', landmark: 'chairs', stay: { de: 'Der Ball liegt ___.', verb: 'liegt', uk: 'М’яч лежить між стільцями.' }, move: { de: 'Der Ball rollt ___.', verb: 'rollt', uk: 'М’яч котиться між стільці.' } },
];
