// The module words that were ONE comma list before they were split into a card per meaning (decisions «Module words»).
// Key: the id of the first meaning, which keeps the id of the old word. Value: the Ukrainian side the old word had, which
// is the text the cards made from it still carry. Read only by the startup reconcile (CardsService.reconcileModuleSplits);
// the new meanings themselves live in modal-words.ts and haben-sein-words.ts. Append entries; never remove one.
export const MODULE_WORD_SPLIT_LEGACY_UK: Readonly<Record<string, string>> = {
  'mv-w-000': 'могти, вміти',
  'mv-w-002': 'мусити, бути змушеним',
  'mv-w-004': 'мати дозвіл, могти (можна)',
  'mv-w-005': 'любити, подобатися',
  'mv-w-010': 'я можу, я вмію',
  'mv-w-035': 'залишатися, лишатися',
  'mv-w-036': 'запис, зустріч',
  'hs-w-032': 'готовий, закінчений',
};
