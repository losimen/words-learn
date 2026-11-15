// Word packs: lists of words that a startup step puts into the cards of every user, once per user
// (CardsService.reconcileWordPacks). A noun carries its article: the article is part of the word, and the trainer asks
// for it in the direction to German. One meaning per card, as in the module words.
// A shipped pack is never changed: the users who already had it would not get the change. Add a new pack instead.

export interface WordPackWord {
  de: string;
  uk: string;
}

export interface WordPack {
  /** stable: the marker of a user who has had the pack is written under it */
  id: string;
  words: readonly WordPackWord[];
}

export const WORD_PACKS: readonly WordPack[] = [
  {
    id: 'places-2026-11',
    words: [
      { de: 'die Bank, die Banken', uk: 'банк' },
      { de: 'das Geschäft, die Geschäfte', uk: 'магазин' },
      { de: 'der Park, die Parks', uk: 'парк' },
      { de: 'die Fabrik, die Fabriken', uk: 'фабрика' },
      { de: 'die Apotheke, die Apotheken', uk: 'аптека' },
      { de: 'die Post (Sg.)', uk: 'пошта' },
      { de: 'das Restaurant, die Restaurants', uk: 'ресторан' },
      { de: 'der Flughafen, die Flughäfen', uk: 'аеропорт' },
      { de: 'der Bahnhof, die Bahnhöfe', uk: 'вокзал' },
      { de: 'die Disco, die Discos', uk: 'дискотека' },
      { de: 'das Krankenhaus, die Krankenhäuser', uk: 'лікарня' },
      { de: 'das Hotel, die Hotels', uk: 'готель' },
      { de: 'das Schwimmbad, die Schwimmbäder', uk: 'басейн' },
      { de: 'die Bar, die Bars', uk: 'бар' },
      { de: 'die Haltestelle, die Haltestellen', uk: 'зупинка' },
      { de: 'der Supermarkt, die Supermärkte', uk: 'супермаркет' },
      { de: 'der Sportplatz, die Sportplätze', uk: 'спортмайданчик' },
      { de: 'der Parkplatz, die Parkplätze', uk: 'парковка' },
      { de: 'das Kino, die Kinos', uk: 'кінотеатр' },
    ],
  },
];
