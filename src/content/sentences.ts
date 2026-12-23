/**
 * The sentences (SPEC §6, level 8): a table only, src/content/curriculum.ts makes the content model
 * from it. The texts are NFC and uppercase, without the full stop. The sentences stand under the last
 * step the child needs to read them, the easy ones first; tests/content/sentences.test.ts checks every
 * rule.
 *
 * - A sentence says who does what with what, and its picture shows who and what. The child finds it
 *   among pictures where one or the other is somebody or something else, so both words must be read.
 * - The words it is about (the second column) are words of the program with a picture, and the child
 *   has mastered them. The other words and forms (MA, RYBĘ) stand only here and have files of their own.
 * - No word of one letter (I, A, O, W, Z): the hint reads word by word, and a single sound never comes
 *   from the generated voice (G19).
 * - Forms with two accepted versions (jem banan / banana) are left out: the plural serves instead.
 * - Nobody has what their picture shows anyway: the king wears a crown, the elephant has a trunk (trąbka)
 *   and the snail a house, so any picture of theirs would be right.
 */

/** [the sentence, whose pictures show it: who, and what] */
export type SentenceRow = readonly [text: string, scene: string];

// prettier-ignore
export const SENTENCES: Readonly<Record<string, readonly SentenceRow[]>> = {
  d: [
    ['MAMA MA LODY',              'MAMA LODY'],
    ['TATA MA MEDALE',            'TATA MEDALE'],
    ['LAMA MA LODY',              'LAMA LODY'],
  ],
  k: [
    ['MAMA MA KIWI',              'MAMA KIWI'],
    ['KOALA MA MEDALE',           'KOALA MEDALE'],
  ],
  s: [
    ['SOWA MA LODY',              'SOWA LODY'],
    ['TATA MA SAMOLOTY',          'TATA SAMOLOTY'],
  ],
  b: [
    ['KOALA LUBI KIWI',           'KOALA KIWI'],
    ['TATA LUBI LODY',            'TATA LODY'],
    ['LAMA MA BUTY',              'LAMA BUTY'],
  ],
  n: [
    ['LAMA LUBI BANANY',          'LAMA BANANY'],
    ['SOWA MA BALONY',            'SOWA BALONY'],
    ['KOALA LUBI ANANASY',        'KOALA ANANASY'],
    ['MAMA LUBI TULIPANY',        'MAMA TULIPANY'],
  ],
  r: [
    ['SOWA MA OKULARY',           'SOWA OKULARY'],
    ['KURA MA BUTY',              'KURA BUTY'],
    ['TATA LUBI MOTORY',          'TATA MOTORY'],
    ['KURA LUBI POMIDORY',        'KURA POMIDORY'],
  ],
  'closed-1': [
    ['LIS LUBI SER',              'LIS SER'],
    ['MAMA MA KOTA',              'MAMA KOT'],
    ['KOT MA OKULARY',            'KOT OKULARY'],
    ['LIS MA BALONY',             'LIS BALONY'],
    ['KURA MA DOM',               'KURA DOM'],
  ],
  g: [
    ['PAPUGA LUBI BANANY',        'PAPUGA BANANY'],
  ],
  z: [
    ['KOZA MA BUTY',              'KOZA BUTY'],
  ],
  'closed-2': [
    ['ROBOT MA ROWER',            'ROBOT ROWER'],
    ['PANDA MA BALON',            'PANDA BALON'],
    ['KOT MA SAMOLOT',            'KOT SAMOLOT'],
    ['PANDA LUBI LODY',           'PANDA LODY'],
  ],
  j: [
    ['KURA MA JAJO',              'KURA JAJO'],
    ['TATA PIJE SOK',             'TATA SOK'],
    ['KOZA JE POMIDORY',          'KOZA POMIDORY'],
    ['MAMA KUPUJE BUTY',          'MAMA BUTY'],
    ['TATA MYJE ROWER',           'TATA ROWER'],
    ['ROBOT MALUJE DOM',          'ROBOT DOM'],
  ],
  c: [
    ['MAMA MALUJE SERCE',         'MAMA SERCE'],
  ],
  h: [
    ['HIPOPOTAM JE BANANY',       'HIPOPOTAM BANANY'],
    ['HIPOPOTAM MA ROWER',        'HIPOPOTAM ROWER'],
  ],
  f: [
    ['FOKA MA BALON',             'FOKA BALON'],
    ['FOKA PIJE SOK',             'FOKA SOK'],
  ],
  clusters: [
    ['TO JEST KOT',               'KOT'],
    ['TO JEST SMOK',              'SMOK'],
    ['SMOK MA ZAMEK',             'SMOK ZAMEK'],
    ['KROWA MA PLECAK',           'KROWA PLECAK'],
    ['ZEBRA JE TORT',             'ZEBRA TORT'],
    ['WILK MA PREZENT',           'WILK PREZENT'],
    ['TYGRYS LUBI FRYTKI',        'TYGRYS FRYTKI'],
    ['TO JEST KROKODYL',          'KROKODYL'],
    ['MAMA MYJE OKNO',            'MAMA OKNO'],
    ['KANGUR PIJE SOK',           'KANGUR SOK'],
    ['TATA MALUJE SMOKA',         'TATA SMOK'],
  ],
  'l-stroke': [
    ['MIKOŁAJ MA PREZENT',        'MIKOŁAJ PREZENT'],
    ['MAŁPA JE BANANY',           'MAŁPA BANANY'],
    ['KOT MA PUDEŁKO',            'KOT PUDEŁKO'],
    ['BAŁWAN MA PLECAK',          'BAŁWAN PLECAK'],
  ],
  'o-acute': [
    ['KRÓL MA ZAMEK',             'KRÓL ZAMEK'],
    ['KRÓLIK MA OŁÓWEK',          'KRÓLIK OŁÓWEK'],
    ['KRÓL MA SMOKA',             'KRÓL SMOK'],
  ],
  'z-dot': [
    ['ŻABA MA ŁÓŻKO',             'ŻABA ŁÓŻKO'],
    ['ŻÓŁW MA ROWER',             'ŻÓŁW ROWER'],
    ['ŻYRAFA JE TORT',            'ŻYRAFA TORT'],
  ],
  'soft-i': [
    ['PIES MA NAMIOT',            'PIES NAMIOT'],
    ['TATA JE PIEROGI',           'TATA PIEROGI'],
    ['MAMA MA PSA',               'MAMA PIES'],
    ['KOT JEST NA KANAPIE',       'KOT KANAPA'],
    ['WIEWIÓRKA MA LATAWIEC',     'WIEWIÓRKA LATAWIEC'],
  ],
  'e-ogonek': [
    ['KOT JE RYBĘ',               'KOT RYBA'],
    ['PIES MA PIŁKĘ',             'PIES PIŁKA'],
    ['MAMA PIJE KAWĘ',            'MAMA KAWA'],
    ['ŻABA MA KORONĘ',            'ŻABA KORONA'],
    ['KROKODYL MYJE ZĘBY',        'KROKODYL ZĘBY'],
    ['LIS MA GITARĘ',             'LIS GITARA'],
    ['BAŁWAN MA MIOTŁĘ',          'BAŁWAN MIOTŁA'],
    ['TATA JE ZUPĘ',              'TATA ZUPA'],
    ['KRÓLIK MA RAKIETĘ',         'KRÓLIK RAKIETA'],
  ],
  sz: [
    ['MYSZ JE SER',               'MYSZ SER'],
    ['KOZA JE KAPELUSZ',          'KOZA KAPELUSZ'],
    ['PINGWIN MA SZALIK',         'PINGWIN SZALIK'],
    ['JEŻ JE GRUSZKĘ',            'JEŻ GRUSZKA'],
    ['KROWA MA KOSZYK',           'KROWA KOSZYK'],
  ],
  'n-acute': [
    ['PIES GONI KOTA',            'PIES KOT'],
    ['KOT GONI MYSZ',             'KOT MYSZ'],
    ['PTAK MA GNIAZDO',           'PTAK GNIAZDO'],
    ['SŁOŃ GRA NA PIANINIE',      'SŁOŃ PIANINO'],
    ['KOŃ MA KAPELUSZ',           'KOŃ KAPELUSZ'],
  ],
  'a-ogonek': [
    ['WĄŻ MA SZALIK',             'WĄŻ SZALIK'],
    ['MYSZ MA TRĄBKĘ',            'MYSZ TRĄBKA'],
    ['PAJĄK MA GITARĘ',           'PAJĄK GITARA'],
  ],
  cz: [
    ['TATA CZYTA GAZETĘ',         'TATA GAZETA'],
    ['KACZKA MA CZAPKĘ',          'KACZKA CZAPKA'],
    ['MYSZ MA KLUCZ',             'MYSZ KLUCZ'],
  ],
  's-acute': [
    ['ŚLIMAK MA CZAPKĘ',          'ŚLIMAK CZAPKA'],
    ['MIŚ JE CZEKOLADĘ',          'MIŚ CZEKOLADA'],
    ['MIŚ CZYTA KSIĄŻKĘ',         'MIŚ KSIĄŻKA'],
    ['ŚWINIA JE WIŚNIE',          'ŚWINIA WIŚNIE'],
    ['OSIOŁ NIESIE KOSZYK',       'OSIOŁ KOSZYK'],
    ['KOT ŚPI NA ŁÓŻKU',          'KOT ŁÓŻKO'],
    ['GĘŚ NOSI OKULARY',          'GĘŚ OKULARY'],
  ],
  rz: [
    ['JEŻ NIESIE GRZYBY',         'JEŻ GRZYBY'],
    ['SOWA ŚPI NA DRZEWIE',       'SOWA DRZEWO'],
    ['NIETOPERZ MA LATARKĘ',      'NIETOPERZ LATARKA'],
    ['ORZEŁ MA GNIAZDO',          'ORZEŁ GNIAZDO'],
  ],
  'c-acute': [
    ['PIES MA KOŚĆ',              'PIES KOŚĆ'],
    ['BABCIA MA KWIAT',           'BABCIA KWIAT'],
    ['MRÓWKA NIESIE LIŚĆ',        'MRÓWKA LIŚĆ'],
    ['MYSZ JE CIASTKO',           'MYSZ CIASTKO'],
    ['BABCIA CZYTA KSIĄŻKĘ',      'BABCIA KSIĄŻKA'],
  ],
  'dz-dot': [
    ['MIŚ JE DŻEM',               'MIŚ DŻEM'],
    ['OSIOŁ MA DŻINSY',           'OSIOŁ DŻINSY'],
  ],
  'z-acute': [
    ['KOŃ WOZI MISIE',            'KOŃ MISIE'],
  ],
  dz: [
    ['KURA JE KUKURYDZĘ',         'KURA KUKURYDZA'],
    ['KROWA MA DZWONEK',          'KROWA DZWONEK'],
    ['MAŁPA MA PĘDZEL',           'MAŁPA PĘDZEL'],
  ],
  ch: [
    ['KRÓLIK JE MARCHEWKĘ',       'KRÓLIK MARCHEWKA'],
    ['BABCIA KUPUJE CHLEB',       'BABCIA CHLEB'],
    ['ŻABA GONI MUCHĘ',           'ŻABA MUCHA'],
    ['DUCH MA KLUCZ',             'DUCH KLUCZ'],
    ['CHOMIK JE OGÓREK',          'CHOMIK OGÓREK'],
  ],
  'dz-acute': [
    ['DZIADEK CZYTA GAZETĘ',      'DZIADEK GAZETA'],
    ['DZIECKO MA LATAWIEC',       'DZIECKO LATAWIEC'],
    ['KOT WIDZI PTAKA',           'KOT PTAK'],
    ['BABCIA JEDZIE TRAKTOREM',   'BABCIA TRAKTOR'],
    ['DZIADEK MA WĘDKĘ',          'DZIADEK WĘDKA'],
    ['MAŁPA SIEDZI NA DRZEWIE',   'MAŁPA DRZEWO'],
    ['DZIECKO JEDZIE POCIĄGIEM',  'DZIECKO POCIĄG'],
    ['DZIK LUBI KUKURYDZĘ',       'DZIK KUKURYDZA'],
  ],
};
