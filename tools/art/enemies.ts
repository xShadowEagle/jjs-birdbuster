import { ascii, at, stack, type Img } from './lib/pixels.ts';
import { asciiImage, image, sheet } from './lib/assets.ts';
import { noise, segDist } from './lib/shapes.ts';
import { OUTLINE, COCONUT, FLO_COLORS, PLUMAGE, SNOW } from './palette.ts';
import { RIVAL_IDS } from '../../src/rivals.ts';

/** Faces right: the game flips it. */
const ROGUE_FRAMES = [
  [
    '........................',
    '......L.................',
    '.......LLL..............',
    '........LLLLLMM.........',
    '........LLLLMMMM........',
    '.......LLLLMMMMMD.......',
    '.......LLLMfffffD.......',
    '......LLLMMfffffDD......',
    '.......LMMfffEfEf....KK.',
    '.......MMMMffefeD...KK..',
    '......LLMMMfffff...kk...',
    '......LLMMDDDDDD..kk....',
    '......LLMMMMMMDDptk.....',
    '.....bbFbbbbbggptt......',
    '.....LLFMMMMMMDDp.......',
    '.....LFFFMMMMMMDD.......',
    '.....LyYyMMMMMMDD.......',
    '....LLyYyMMMMMMDDD......',
    '....LLFFFMMMMMMDDD......',
    '....hh.hh.hh.hh.hh......',
    '....hh.hh.hh.hh.hh......',
    '........pp..pp..........',
  ],
  [
    '........................',
    '........................',
    '......L.................',
    '.......LLL..............',
    '........LLLLLMM.........',
    '........LLLLMMMM........',
    '.......LLLLMMMMMD.......',
    '.......LLLMfffffD.......',
    '......LLLMMfffffDD......',
    '.......LMMfffEfEf....KK.',
    '.......MMMMffefeD...KK..',
    '......LLMMMfffff...kk...',
    '......LLMMDDDDDD..kk....',
    '......LLMMMMMMDDptk.....',
    '.....bFbbbbbbggptt......',
    '.....LFMMMMMMMDDp.......',
    '.....FFFMMMMMMMDD.......',
    '....LyYyMMMMMMMDDD......',
    '....LyYyMMMMMMMDDD......',
    '....hFFFh.hh.hh.hh......',
    '....hh.hh.hh.hh.hh......',
    '.........pp..pp.........',
  ],
  [
    '........................',
    '........................',
    '........................',
    '........................',
    '......L.................',
    '.......LLL..............',
    '.K......LLLLLMM.........',
    '.KK.....LLLLMMMM........',
    '.KK....LLLLMMMMMD.......',
    '..Kk...LLLMfffffD.......',
    '..Kk..LLLMMfffffDD......',
    '...kk..LMMfffEfEf.......',
    '...kk..MMMMffefeD.......',
    '....ttLLMMMfffff........',
    '...pptpLMMDDDDDD........',
    '....ppFFMMMMMMDDD.......',
    '.....bFFbbbbbggbb.......',
    '.....FFFFMMMMMMDD.......',
    '....LyYYyMMMMMMDDD......',
    '....hyYYy.hh.hh.hh......',
    '....hFFFF.hh.hh.hh......',
    '........pp..pp..........',
  ],
  [
    '........................',
    '......L.................',
    '.......LLL..............',
    '........LLLLLMM.........',
    '........LLLLMMMM........',
    '.......LLLLMMMMMD.......',
    '.......LLLMfffffD.......',
    '......LLLMMfffffDD......',
    '.......LMMfffEfEf.......',
    '.......MMMMffefeD.......',
    '......LLMMMfffff.MMp....',
    '......LLMMDDDDDMMMMM....',
    '......LLMMMMMMMMMM......',
    '.....bFFbbbbbggbb.......',
    '.....LFFMMMMMMDDD.......',
    '.....FFFFMMMMMMDD.......',
    '.....yYYyMMMMMMDD.......',
    '....LyYYyMMMMMMDDD......',
    '....LFFFFMMMMMMDDD......',
    '....hh.hh.hh.hh.hh......',
    '....hh.hh.hh.hh.hh......',
    '........pp..pp..........',
  ],
  [
    '........................',
    '........................',
    '........................',
    '....LLL.................',
    '.....MMMMMMMM...........',
    '......MMMMMLLLLMM.......',
    '........MMLLLLfffM......',
    '.......LLLLLLfffffM.....',
    '..hhLLLLLLLLMffEfEM.....',
    '..hhMMMMMLLMMffefeM...KK',
    '...hMMMMMLMMMfffffMkkkkk',
    '..hhMMMMMbDDDDDDpttk....',
    '..hhDDDDDgDDDDDDppp.....',
    '...hDDDDDbDDD...........',
    '..hhDD.yYy..............',
    '.....ppyYy..............',
    '.......yYy..............',
    '.......FFF..............',
    '........................',
    '........................',
    '........................',
    '........................',
  ],
];
const ROGUE_COLORS = {
  L: 0x5aa05e, M: 0x3a7a46, D: 0x285a32, h: 0x1c4024,      // coat, light to dark, and its hem
  f: 0x0e1a12, e: 0xffd84a, E: 0xfff8c8, p: 0xd8c0a0,      // the face's shadow, glowing eyes, paws
  b: 0x3e2616, g: 0xe0b84a,                                  // belt and buckle
  k: 0xdce4f0, K: 0xffffff, t: 0x5a3a2a,                     // knife: blade, edge, hilt
  F: 0x4a3a2e, y: 0xffd04a, Y: 0xfff4b8,                     // lantern: frame, glow, flame
};
const KNIFE = [
  '............',
  '............',
  '.tttkkkkkkk.',
  '............',
  '............',
];

const KAKTU_MID_STRIDE = [
  '........................',
  '........................',
  '...........PPP..........',
  '..........pPyPp.........',
  '..........ppypp.........',
  '..........DMMM..........',
  '.........LDMMMD.........',
  '.......ssLDMMMD.........',
  '........LLDeMeDDs.......',
  '..LL....LLDeMeDD....DD..',
  '..LLLLLLLLDMMMDDDDDDDD..',
  '...LLLLLLLDMmMDDDDDDD...',
  '........LLDMMMDD........',
  '........LLDMMMDD........',
  '........LLDMMMDDs.......',
  '.......sLLDMMMDD........',
  '........LLDMMMDD........',
  '........LLDMMMDD........',
  '.........LDMMMD.........',
  '.........MM..DD.........',
  '.........MM..DD.........',
  '.........MM..DD.........',
  '.........MM..DD.........',
  '.........MM..DD.........',
  '.........MM..DD.........',
  '.........MM..DD.........',
  '.......XXXX..XXXX.......',
  '........................',
];
const KAKTU_FRAMES = [
  [
    '........................',
    '........................',
    '........................',
    '...........PPP..........',
    '..........pPyPp.........',
    '..........ppypp.........',
    '..........DMMM..........',
    '...LL....LDMMMD.........',
    '...LL..ssLDMMMD.........',
    '...LL...LLDeMeDDs.......',
    '...LL...LLDeMeDD........',
    '...LLLLLLLDMMMDDDDDD....',
    '....LLLLLLDMmMDDDDDD....',
    '........LLDMMMDD..DD....',
    '........LLDMMMDD..DD....',
    '........LLDMMMDDs.DD....',
    '.......sLLDMMMDD..DD....',
    '........LLDMMMDD........',
    '........LLDMMMDD........',
    '.........LDMMMD.........',
    '.........MM...DD........',
    '.........MM...DDD.......',
    '.........MM....DDD......',
    '.........MM....DD.......',
    '.........MM....DD.......',
    '.........MM....XXX......',
    '.......XXXX...XXXX......',
    '........................',
  ],
  KAKTU_MID_STRIDE,
  [
    '........................',
    '........................',
    '........................',
    '...........PPP..........',
    '..........pPyPp.........',
    '..........ppypp.........',
    '..........DMMM..........',
    '.........LDMMMD....DD...',
    '.......ssLDMMMD....DD...',
    '........LLDeMeDDs..DD...',
    '........LLDeMeDD...DD...',
    '....LLLLLLDMMMDDDDDDD...',
    '....LLLLLLDMmMDDDDDD....',
    '....LL..LLDMMMDD........',
    '....LL..LLDMMMDD........',
    '....LL..LLDMMMDDs.......',
    '....LL.sLLDMMMDD........',
    '........LLDMMMDD........',
    '........LLDMMMDD........',
    '.........LDMMMD.........',
    '........DD...MM.........',
    '.......DDD...MM.........',
    '......DDD....MM.........',
    '.......DD....MM.........',
    '.......DD....MM.........',
    '......XXX....MM.........',
    '......XXXX...XXXX.......',
    '........................',
  ],
  KAKTU_MID_STRIDE,
  [
    '........................',
    '...........PPP..........',
    '..........PPyPP.........',
    '..........ppypp.........',
    '..........p...p.........',
    '..........DMMM..........',
    '...LL....LDMMMD....DD...',
    '...LL..sLLDMMMDD...DD...',
    '...LL...LLDMMMDDs..DD...',
    '...LL...LLeeMeeD...DD...',
    '...LLLLLLLDMMMDDDDDDD...',
    '...LLLLLLLDMmmDDDDDDD...',
    '........LLDMmmDD........',
    '........LLDMMMDD........',
    '........LLDMMMDDs.......',
    '.......sLLDMMMDD........',
    '........LLDMMMDD........',
    '........LLDMMMDD........',
    '........LLDMMMDD........',
    '.........MM..DD.........',
    '.........MM..DD.........',
    '.........MM..DD.........',
    '.........MM..DD.........',
    '.........MM..DD.........',
    '.........MM..DD.........',
    '.........MM..DD.........',
    '.......XXXX..XXXX.......',
    '........................',
  ],
];
const KAKTU_COLORS = {
  L: 0x8ad06a, M: 0x4aa05a, D: 0x2a7044, X: 0x1a4a30,      // body, light to dark; feet
  s: 0xf4f0c8,                                               // spines
  p: 0xff6aa8, P: 0xffb8d8, y: 0xffe04a,                     // the flower
  e: 0x1a1a24, m: 0x5a2030,                                  // face
  g: 0xeaff7a, c: 0xffffe0,                                  // the glowing belly
  b: 0xc8b890,                                               // a needle's base
};
const KAKTU_BELLY = ['.gg.', 'gccg', 'gccg', '.gg.'];
const KAKTU_BELLY_TOP = [13, 12, 13, 12, 12];
const litKaktu = (rows: string[], belly: string[], x: number, top: number) => rows.map((r, y) => {
  const b = belly[y - top];
  return b ? r.slice(0, x) + [...b].map((ch, i) => (ch === '.' || r[x + i] === 'm' ? r[x + i] : ch)).join('') + r.slice(x + b.length) : r;
});
const NEEDLE = [
  '.........',
  '.........',
  '.bbsssss.',
  '.........',
  '.........',
];

const KAKTU_BIG_MID_STRIDE = [
  '................................',
  '..............PPPP..............',
  '.............PPPPPP.............',
  '.............pPyyPp.............',
  '............pppyyppp............',
  '............ppp..ppp............',
  '................................',
  '.............DMMMMM.............',
  '............LDMMMMMD............',
  '.........ssLLDMMMMMDD...........',
  '...........LeDMMMMMeD.s.........',
  '...........LLeeMMeeDD.s.........',
  '.LLLL.....LLLeeMMeeDDD.....DDDD.',
  '.LLLLLLLLLLLLeeMMeeDDDDDDDDDDDD.',
  '..LLLLLLLLLLLDMMMMMDDDDDDDDDDD..',
  '....LLLLLLLLLDMmmMMDDDDDDDDD....',
  '.........sLLLDMmmMMDDD..........',
  '.........sLLLDMMMMMDDD..........',
  '..........LLLDMMMMMDDDs.........',
  '..........LLLDMMMMMDDDs.........',
  '.........sLLLDMMMMMDDD..........',
  '..........LLLDMMMMMDDD..........',
  '..........LLLDMMMMMDDD..........',
  '..........LLLDMMMMMDDD..........',
  '..........LLLDMMMMMDDD..........',
  '..........LLLDMMMMMDDD..........',
  '............LDMMMMMD............',
  '............MMM..DDD............',
  '............MMM..DDD............',
  '............MMM..DDD............',
  '............MMM..DDD............',
  '............MM....DD............',
  '............MM....DD............',
  '............MM....DD............',
  '...........MMM....DDD...........',
  '.........XXXXX....XXXXX.........',
  '.........XXXXX....XXXXX.........',
  '.........XXXXX....XXXXX.........',
  '................................',
];
/** Letters as in KAKTU_COLORS. */
const KAKTU_BIG_FRAMES = [
  [
    '................................',
    '................................',
    '..............PPPP..............',
    '.............PPPPPP.............',
    '.............pPyyPp.............',
    '............pppyyppp............',
    '............ppp..ppp............',
    '................................',
    '.............DMMMMM.............',
    '....LL......LDMMMMMD............',
    '....LLL..ssLLDMMMMMDD...........',
    '....LLL....LeDMMMMMeD.s.........',
    '....LLL....LLeeMMeeDD.s.........',
    '....LLL...LLLeeMMeeDDD..........',
    '....LLLLLLLLLeeMMeeDDDDDDDD.....',
    '....LLLLLLLLLDMMMMMDDDDDDDDD....',
    '.....LLLLLLLLDMmmMMDDDDDDDDD....',
    '.........sLLLDMmmMMDDD...DDD....',
    '.........sLLLDMMMMMDDD...DDD....',
    '..........LLLDMMMMMDDDs..DDD....',
    '..........LLLDMMMMMDDDs..DDD....',
    '.........sLLLDMMMMMDDD...DDD....',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '............LDMMMMMDD...........',
    '............MMM...DDDD..........',
    '............MMM....DDDD.........',
    '............MMM.....DDDD........',
    '............MMM......DDD........',
    '............MM.......DDD........',
    '............MM......DDD.........',
    '...........MMM......DDD.........',
    '.........XXXXX.....DXXXX........',
    '.........XXXXX......XXXX........',
    '.........XXXXX..................',
    '................................',
  ],
  KAKTU_BIG_MID_STRIDE,
  [
    '................................',
    '................................',
    '..............PPPP..............',
    '.............PPPPPP.............',
    '.............pPyyPp.............',
    '............pppyyppp............',
    '............ppp..ppp............',
    '................................',
    '.............DMMMMM.............',
    '............LDMMMMMD......DD....',
    '.........ssLLDMMMMMDD....DDD....',
    '...........LeDMMMMMeD.s..DDD....',
    '...........LLeeMMeeDD.s..DDD....',
    '..........LLLeeMMeeDDD...DDD....',
    '.....LLLLLLLLeeMMeeDDDDDDDDD....',
    '....LLLLLLLLLDMMMMMDDDDDDDDD....',
    '....LLLLLLLLLDMmmMMDDDDDDDD.....',
    '....LLL..sLLLDMmmMMDDD..........',
    '....LLL..sLLLDMMMMMDDD..........',
    '....LLL...LLLDMMMMMDDDs.........',
    '....LLL...LLLDMMMMMDDDs.........',
    '....LLL..sLLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '..........LLLDMMMMMDDD..........',
    '...........DLDMMMMMD............',
    '..........DDDD...MMM............',
    '.........DDDD....MMM............',
    '........DDDD.....MMM............',
    '........DDD......MMM............',
    '........DDD.......MM............',
    '.........DDD......MM............',
    '.........DDD......MMM...........',
    '........XXXXD.....XXXXX.........',
    '........XXXX......XXXXX.........',
    '..................XXXXX.........',
    '................................',
  ],
  KAKTU_BIG_MID_STRIDE,
];
const KAKTU_BIG_BELLY = [
  '.gggg.',
  'ggccgg',
  'gccccg',
  'gccccg',
  'ggccgg',
  '.gggg.',
];
const KAKTU_BIG_BELLY_TOP = [18, 17, 18, 17];

/** The front legs' tips, on the bottom row, hold the coconut it carries. */
const ARCHID_FRAMES = [
  [
    '..........................',
    '....h.....LLLLMM.....h....',
    '...lhl...LLLLMMMM...lhl...',
    '...l.ll.LLLLwwMMMM.ll.l...',
    '..ll..llLLLMwwMMMDll..ll..',
    '..l....lLLwwMMwwDDl....l..',
    '.tth....LMwwyywwDD....htt.',
    '.t.hlll.MMMWWWWDDD.lllh.t.',
    '..ll.lllMMMWWWWDDDlll.ll..',
    '..l.....lMMMDDDDDl.....l..',
    '..l.......MeMMeD.......l..',
    '.tl......LLMMMMMM......lt.',
    '.t...llllLwMMMwMMllll...t.',
    '.t..hll..MweMMweM..llh..t.',
    '...ll....MeeMMeeM....ll...',
    '...l.....DDDDDDDD.....l...',
    '..tl.....l.DDDD.l.....lt..',
    '..tt....ll......ll....tt..',
    '..t....hh........hh....t..',
    '........ll......ll........',
    '.........ttt..ttt.........',
    '..........tt..tt..........',
  ],
  [
    '..........................',
    '....hl....LLLLMM....lh....',
    '...llll..LLLLMMMM..llll...',
    '...l.lllLLLLwwMMMMlll.l...',
    '..ll..llLLLMwwMMMDll..ll..',
    '..l....lLLwwMMwwDDl....l..',
    '.tl.....LMwwyywwDD.....lt.',
    '.tthll..MMMWWWWDDD..llhtt.',
    '.tllllllMMMWWWWDDDllllllt.',
    '..l.....lMMMDDDDDl.....l..',
    '.tl.......MeMMeD.......lt.',
    '.tt......LLMMMMMM......tt.',
    '.t....lllLwMMMwMMlll....t.',
    '....hlll.MweMMweM.lllh....',
    '...lh....MeeMMeeM....hl...',
    '...ll....DDDDDDDD....ll...',
    '...l.....l.DDDD.l.....l...',
    '..tl....ll......ll....lt..',
    '..tt...hh........hh...tt..',
    '..t.....ll......ll.....t..',
    '.........ttt..ttt.........',
    '..........tt..tt..........',
  ],
  [
    '.ttthh..............hhttt.',
    '....hh....LLLLMM....hh....',
    'tt...ll..LLLLMMMM..ll...tt',
    'ttthh.llLLLLwwMMMMll.hhttt',
    '...hhl.lLLLMwwMMMDl.lhh...',
    '....lll.LLwwMMwwDD.lll....',
    '.....lllLMwwyywwDDlll.....',
    'tt....llMMMWWWWDDDll....tt',
    'ttthh..lMMMWWWWDDDl..hhttt',
    '..thhl..lMMMDDDDDl..lhht..',
    '..tttlll..MeMMeD..lllttt..',
    '....lhhllLLMMMMMMllhhl....',
    '.....hhl.LwMMMwMM.lhh.....',
    '.......llMweMMweMll.......',
    '........lMeeMMeeMl........',
    '.........DDDDDDDD.........',
    '...........DDDD...........',
    '..........................',
    '..........................',
    '..........................',
    '..........................',
    '..........................',
  ],
];
const ARCHID_COLORS = {
  L: 0xe0c0f0, M: 0xb488d8, D: 0x7e58a8,      // body, light to dark
  l: 0xf0a0cc, h: 0xffd0e8, t: 0xd0609a,      // legs: petal pink, a light knee, darker tips
  w: 0xffffff, W: 0xffd8ec, y: 0xffe04a,      // the flower on its back; white also the eyes' glints
  e: 0x14101c,                                // eyes
};

const FAE_FRAMES = [
  [
    '..........................',
    '..........................',
    '......LMML......MMMM......',
    '.....LMMLMM....MMMMMM.....',
    '.....MMLMML....MMMMMM.....',
    '.....MLMML......MMMMM.....',
    '.......MLMM....MMMM.......',
    '......MLMML....MMMMM......',
    '........MLM....MMM........',
    '........LMM....MMM........',
    '........MML....MMM........',
    '.........MM....MM.........',
    '.........DD....DD.........',
    '.........DD....DD.........',
    '.........wW....wW.........',
    '.........Ww.LL.Ww.........',
    '.........LDLLLLDM.........',
    '.........LLLLLMMM.........',
    '........LLLLMLMMMM........',
    '......LLLLMMMMMMLMMM......',
    '.......LLMGyLMMGyMM.......',
    '.......MLMyyMMMyyMM.......',
    '......MMMMMLMMMMMDMD......',
    '......MLMGmGmGmGmDDD......',
    '.....ssMMMmmmmmmDMDss.....',
    '....ss.MMMMttttDDDD.ss....',
    '...ss..MMMDDttDDMDD..ss...',
    '..ss...MMDDDMDDDDDD...ss..',
    '...s......DDDDDM......s...',
    '...s......sM..Ds......s...',
    '..........s....s..........',
    '..........s....s..........',
    '..........s....s..........',
    '..........................',
    '..........................',
  ],
  [
    '..........................',
    '..........................',
    '..........................',
    '......LM..........MM......',
    '.....LMML........MMMM.....',
    '....LMMLM........MMMMM....',
    '....MMLMML......MMMMMM....',
    '....MLMMLM......MMMMMM....',
    '......MLMML....MMMMM......',
    '......LMMLM....MMMMM......',
    '.......MLMM....MMMM.......',
    '........MML....MMM........',
    '.........MM....MM.........',
    '.........DD....DD.........',
    '.........DD....DD.........',
    '.........wW....wW.........',
    '.........Ww.LL.Ww.........',
    '.........LDLLLLDM.........',
    '.........LLLLLMMM.........',
    '........LLLLMLMMMM........',
    '......LLLLMMMMMMLMMM......',
    '.......LLMGyLMMGyMM.......',
    '.......MLMyyMMMyyMM.......',
    '......MMMMMLMMMMMDMD......',
    '......MLMGmGmGmGmDDD......',
    '.....ssMMMmmmmmmDMDss.....',
    '....ss.MMMMttttDDDD.ss....',
    '...ss..MMMDDttDDMDD..ss...',
    '..ss...MMDDDMDDDDDD...ss..',
    '...s......DDDDDM......s...',
    '...s......sM..Ds......s...',
    '..........s....s..........',
    '..........s....s..........',
    '..........s....s..........',
    '..........................',
  ],
];
const FAE_HOLDING = [
  '......sMMMmmmmmmDMDs......',
  '.....ssMMMMttttDDDDss.....',
  '....ss.MMMDDttDDMDD.ss....',
  '....s..MMDDDMDDDDDD..s....',
  '....s.....DDDDDM.....s....',
  '....ss....sM..Ds....ss....',
  '.....s....s....s....s.....',
  '....sss...s....s...ss.....',
  '....sss...s....s...ss.....',
];
const FAE_HOLDING_TOP = [24, 25];
const FAE_COLORS = {
  D: 0x1c2448, M: 0x2e3c72, L: 0x5266a8,      // fur, dark to light
  w: 0xd8c098, W: 0x9a8060,                   // the cloth wrapped round its ears
  y: 0xffe84a, G: 0xffffff,                   // eyes (recolored for a key) and their glints; teeth
  m: 0x5a0e1e, t: 0xff7a9a, s: 0x161018,      // mouth, tongue, stick limbs
};
const FAE_SPARK = [
  '.........',
  '....y....',
  '....y....',
  '...yYy...',
  '.yyYGYyy.',
  '...yYy...',
  '....y....',
  '....y....',
  '.........',
];

const SNOWMAN = { coal: 0x2a2a3a, button: 0x4a4a5a, carrot: 0xff8a2a, carrotDark: 0xc8601a, scarf: 0xd8283a, scarfDark: 0x9a1828, twig: 0x6a4a2a, twigDark: 0x4a321c, hatLit: 0x4a4a62, holly: 0x2a8a4a, berry: 0xe8283a };

/** a ball of snow lit from the top left, `r` px, in 4 tones */
const snowBall = (px: number, py: number, cx: number, cy: number, r: number): number | null => {
  const d = Math.hypot(px - cx, py - cy);
  if (d > r) return null;
  const k = (px - cx + (py - cy)) / r;
  if (d > r - 1.2 && k > 0.2) return SNOW.deep;
  return k > 0.8 ? SNOW.deep : k > 0.35 ? SNOW.shade : k > -0.3 ? SNOW.mid : SNOW.lit;
};
/** [x0, y0, x1, y1] each: thin twigs, darker where they point down */
const twigs = (px: number, py: number, segs: number[][]): number | null => {
  for (const [x0, y0, x1, y1] of segs) if (segDist(px, py, x0, y0, x1, y1) < 0.65) return y1 < y0 ? SNOWMAN.twig : SNOWMAN.twigDark;
  return null;
};

/** Flo hiding in one: his head, letters as in FLO_COLORS (h: its shine). */
const FLO_IN_SNOW = [
  '...kkkkk...',
  '..khhkkkk..',
  '.khhkkkkkk.',
  '.kkkkkkkkk.',
  '.sssssssss.',
  '.rrrsssrrr.',
  'nsewsssewsn',
  'nssssnssssn',
  'nbbsssssbbn',
  '.bbbbbbbbb.',
  '.bbbmmmbbb.',
  '..bbbbbbb..',
];
const floInSnow = ascii(FLO_IN_SNOW, { ...FLO_COLORS, h: 0xfbe6d0 });

/** Faces left, toward the bird. */
const snowmanHead = (x: number, y: number) => {
  const S = SNOWMAN;
  if (y === 4 && (x === 10 || x === 13)) return S.coal;
  if (y === 6 && x >= 4 && x <= 10) return S.carrot;
  if (y === 7 && x >= 8 && x <= 10) return S.carrotDark;
  if ((y === 9 && (x === 10 || x === 14)) || (y === 10 && x >= 11 && x <= 13)) return S.coal;
  return null;
};
const snowmanBody = (x: number, y: number) => {
  const px = x + 0.5, py = y + 0.5, S = SNOWMAN;
  if ((x === 12 || x === 13) && (y === 16 || y === 20 || y === 25)) return x === 12 ? S.coal : S.button;
  const arms = twigs(px, py, [[7, 17, 1.5, 11], [3, 13, 0.5, 13.5], [3, 13, 2.5, 9.5], [18, 17, 24.5, 11], [22.5, 13, 25, 13.5], [22.5, 13, 23, 9.5]]);
  if (arms) return arms;
  if (y >= 11 && y <= 12 && Math.abs(px - 12.5) < 7) return x > 15 ? S.scarfDark : S.scarf;
  if (x >= 16 && x <= 17 && y >= 12 && y <= 18) return y === 18 ? (x % 2 ? S.scarf : null) : x === 17 ? S.scarfDark : S.scarf;
  return snowBall(px, py, 12.5, 27, 9.6) ?? snowBall(px, py, 12.5, 16.8, 7.2);
};

const snowmanHat = (x: number, y: number) => {
  const S = SNOWMAN;
  if (y >= 1 && y <= 5 && x >= 4 && x <= 11) return y === 4 ? S.scarf : x === 11 ? S.hatLit : S.coal;
  if (y === 6 && x >= 1 && x <= 14) return x >= 12 ? S.hatLit : S.coal;
  if ((y === 3 && x === 3) || (y === 2 && x === 2)) return S.holly;
  if (y === 3 && x === 2) return S.berry;
  return null;
};

/** It rolls: the code turns it. */
const SNOWBALL_R = 21.8;
const snowball = (x: number, y: number) => {
  const c = SNOWBALL_R + 1.2, px = x + 0.5, py = y + 0.5;
  const b = snowBall(px, py, c, c, SNOWBALL_R);
  if (b === null) return null;
  if (Math.hypot(px - (c - 8), py - (c - 8)) < 3) return 0xffffff;
  return b === SNOW.mid && noise(x >> 1, y >> 1) > 0.9 ? SNOW.shade : b;
};

export function makeEnemies(out: Img[]): void {
  image(out, 'enemy.snowman', 26, 37, stack(snowmanHead, snowmanBody, (x, y) => snowBall(x + 0.5, y + 0.5, 12.5, 6.4, 5.4)), OUTLINE);
  image(out, 'enemy.snowman_flo', 26, 37, stack(at(floInSnow, 7, 1), snowmanBody), OUTLINE);
  image(out, 'enemy.snowman_hat', 16, 9, snowmanHat, OUTLINE);
  image(out, 'enemy.snowball', 46, 46, snowball, OUTLINE);
  sheet(out, 'enemy.rogue', ROGUE_FRAMES.map(rows => ascii(rows, ROGUE_COLORS)), OUTLINE);
  asciiImage(out, 'enemy.rogue_knife', KNIFE, ROGUE_COLORS, OUTLINE);
  const kaktu = [...KAKTU_FRAMES, ...KAKTU_FRAMES.map((rows, i) => litKaktu(rows, KAKTU_BELLY, 10, KAKTU_BELLY_TOP[i]))];
  sheet(out, 'enemy.kaktu', kaktu.map(rows => ascii(rows, KAKTU_COLORS)), OUTLINE);
  asciiImage(out, 'enemy.kaktu_needle', NEEDLE, KAKTU_COLORS, OUTLINE);
  const big = [...KAKTU_BIG_FRAMES, ...KAKTU_BIG_FRAMES.map((rows, i) => litKaktu(rows, KAKTU_BIG_BELLY, 13, KAKTU_BIG_BELLY_TOP[i]))];
  sheet(out, 'enemy.kaktu_big', big.map(rows => ascii(rows, KAKTU_COLORS)), OUTLINE);
  sheet(out, 'enemy.archid', ARCHID_FRAMES.map(rows => ascii(rows, ARCHID_COLORS)), OUTLINE);
  // wrapped in silk (S, s)
  asciiImage(out, 'enemy.archid_coconut', [
    '......s......',
    '......s......',
    '....lllmm....',
    '...llememms..',
    '..Sllmemssm..',
    '..lSSmmsfmm..',
    '.llmmssmmmdS.',
    '.lmssmmSSSSd.',
    '..smmmmSSSS..',
    '..mmmmSddddS.',
    '...mSSdddd...',
    '...S.ddd.....',
    '.............',
  ], { ...COCONUT, S: 0xfafaf4, s: 0xd6d6de }, OUTLINE);
  const fae = (rows: string[], eyes = FAE_COLORS.y) => ascii(rows, { ...FAE_COLORS, y: eyes });
  const holding = FAE_FRAMES.map((rows, i) => rows.map((r, y) => FAE_HOLDING[y - FAE_HOLDING_TOP[i]] ?? r));
  sheet(out, 'enemy.fae', [...FAE_FRAMES.map(rows => fae(rows)),
    ...RIVAL_IDS.flatMap(r => holding.map(rows => fae(rows, PLUMAGE[r].light)))], OUTLINE);
  asciiImage(out, 'enemy.fae_spark', FAE_SPARK, { y: FAE_COLORS.y, Y: 0xfff6b0, G: 0xffffff }, OUTLINE);
}
