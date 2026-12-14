// English place names from Natural Earth, made consistent (specs/020 research R2).

/** Words that stay lower case inside a name. */
const SMALL_WORDS = new Set(['of', 'the', 'and', 'de', 'al', 'el', 'la', 'du', 'des']);

/** "PLATEAU OF TIBET" → "Plateau of Tibet"; hyphenated parts are capitalised too. */
export function titleCase(name: string): string {
  return name
    .toLowerCase()
    .split(' ')
    .map((word, i) =>
      i > 0 && SMALL_WORDS.has(word)
        ? word
        : word
            .split('-')
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join('-'),
    )
    .join(' ');
}

/** Names that title case alone gets wrong (keys are compared in lower case). */
const OVERRIDES: Readonly<Record<string, string>> = {
  'caucasus mts.': 'Caucasus Mountains',
  'península ibérica': 'Iberian Peninsula',
  'north pacific ocean': 'Pacific Ocean',
  'south pacific ocean': 'Pacific Ocean',
  'north atlantic ocean': 'Atlantic Ocean',
  'south atlantic ocean': 'Atlantic Ocean',
  'mainland tasmania': 'Tasmania',
  'mainland southeast asia': 'Indochina Peninsula',
  'pamir mountains': 'Pamir Mountains',
  "people's republic of china": 'China',
  'turkish republic of northern cyprus': 'Northern Cyprus',
  'united states of america': 'United States',
  'french southern and antarctic lands': 'French Southern Lands',
  // Country names as the route's stops spell them.
  'czech republic': 'Czechia',
  'the gambia': 'Gambia',
  'the bahamas': 'Bahamas',
  'east timor': 'Timor-Leste',
  'lago de nicaragua': 'Lake Nicaragua',
  'lago titicaca': 'Lake Titicaca',
};

/** The display name of a Natural Earth feature. */
export function cleanName(name: string): string {
  const trimmed = name.trim();
  return OVERRIDES[trimmed.toLowerCase()] ?? titleCase(trimmed);
}

const REGION_TYPES: Readonly<Record<string, string>> = {
  'range/mtn': 'range',
  desert: 'desert',
  plateau: 'plateau',
  plain: 'plain',
  basin: 'basin',
  'pen/cape': 'peninsula',
  peninsula: 'peninsula',
  'island group': 'island-group',
  island: 'island',
  tundra: 'tundra',
  geoarea: 'geoarea',
  isthmus: 'isthmus',
  valley: 'valley',
};

/** Natural Earth `FEATURECLA` → data-model `regionType`. */
export function regionTypeOf(featureClass: string): string {
  return REGION_TYPES[featureClass.trim().toLowerCase()] ?? 'other';
}

/** ASCII id part: "Rub’ al Khali" → "rub-al-khali". */
export function slug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’‘]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
