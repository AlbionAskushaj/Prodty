/**
 * The Sleeping Stag, measured. Boughs, things never to be covered, and the parchments.
 * Everything is in scene units (see types.ts).
 */
import type { Bough, Light, Scene, Sheet, Size } from './types'

const boughs = (list: [number, number, number][]): Bough[] => list.map(([x, y, wood]) => ({ x, y, wood }))

/** On the painted wood of night-wide / dawn-wide drawn at 1592 by 900. */
const WIDE_BOUGHS = boughs([
  [330,415,44], [250,385,44], [182,352,40], [128,300,36], [112,255,34], [135,195,30], [190,150,26], [262,114,22], [340,85,16], [420,68,10],
  [262,245,14], [298,318,18], [358,372,20], [415,402,20],
  [445,385,34], [448,330,34], [478,278,30], [525,238,30], [585,208,26], [660,188,20], [730,175,16], [798,155,10],
  [768,255,12], [828,285,12], [870,318,14], [905,265,14], [940,215,16], [945,140,12],
  [660,440,30], [722,432,40], [788,432,40], [858,388,40], [918,345,34], [978,322,30], [1045,312,28], [1112,310,24],
  [1185,290,16], [1232,240,14], [1270,185,12], [1300,160,10],
  [1190,338,26], [1262,360,24], [1325,352,24], [1385,305,22], [1425,225,20], [1462,145,14],
  [1295,420,16], [1365,436,20], [1440,420,16], [1490,385,14],
  [895,440,10], [962,455,9], [1040,452,8],
])

/** On the painted wood of the tall picture, drawn 390 wide. */
const PHONE_BOUGHS = boughs([
  [30,105,14], [55,95,16], [50,150,16], [80,142,14], [115,150,14], [140,178,12], [165,195,10], [200,190,8], [230,182,8], [25,195,16],
  [350,120,22], [340,160,28], [330,200,30], [350,225,30], [370,255,30], [265,248,16], [300,262,18], [330,270,16],
  [215,350,10], [180,365,10], [150,350,10], [125,345,10], [240,325,12], [270,305,16], [310,300,14], [30,320,30], [40,345,30], [25,375,28],
  [60,410,16], [95,420,16], [130,430,14], [165,450,14], [190,440,10], [125,458,14], [165,470,14], [200,490,16], [245,498,18],
  [290,505,22], [330,515,24], [355,530,22], [20,528,26], [50,525,18], [80,500,14], [60,590,16], [95,570,14], [130,590,14], [150,620,14],
  [180,640,10], [340,590,20], [320,615,20], [325,645,26], [350,665,26], [180,720,10], [210,712,14], [250,700,16], [280,680,18],
  [310,668,20], [20,795,26], [55,775,18], [90,765,14], [130,760,12], [170,765,10], [205,745,12], [240,720,12], [340,800,28], [360,830,26],
  [30,964,14], [70,974,16], [90,989,14], [130,1004,12], [150,1014,14], [200,1029,14], [240,1039,16], [280,1049,18], [320,1059,22],
  [350,1089,30], [370,1039,30], [70,1104,12], [105,1084,14], [155,1119,12], [190,1139,12], [220,1129,10],
  [40,1210,16], [42,1280,20], [90,1275,18], [135,1268,16], [178,1256,14], [228,1240,12], [275,1226,12], [320,1196,14],
  [110,1320,12], [150,1322,12], [52,1430,26], [90,1402,22], [130,1397,16], [168,1362,12], [205,1345,10],
  [170,1445,34], [202,1412,32], [238,1393,32], [290,1370,32], [325,1342,32], [358,1315,30],
  [205,1465,14], [238,1460,14], [282,1475,14], [310,1375,14], [348,1405,20],
])

export const STAG: Record<Size, Scene> = {
  wide: {
    w: 1592,
    h: 900,
    boughs: WIDE_BOUGHS,
    keepClear: [
      { x: 0, y: 0, w: 340, h: 108 }, // embers and Camp
      { x: 690, y: 0, w: 210, h: 110 }, // the tree's name
      { x: 1405, y: 0, w: 187, h: 90 }, // sound
      { x: 210, y: 560, w: 290, h: 250 }, // the wizard
      { x: 570, y: 565, w: 620, h: 200 }, // the stag's face, eye to nose
      { x: 470, y: 765, w: 660, h: 135 }, // his words and the bar
      { x: 0, y: 0, w: 72, h: 900 }, // the edges a screen may crop
      { x: 1512, y: 0, w: 80, h: 900 },
    ],
  },
  phone: {
    w: 390,
    h: 1778,
    boughs: PHONE_BOUGHS,
    keepClear: [
      { x: 0, y: 0, w: 390, h: 68 }, // the signs
      { x: 60, y: 1562, w: 330, h: 145 }, // the stag's face
      { x: 0, y: 1608, w: 106, h: 130 }, // the wizard
      { x: 0, y: 1662, w: 390, h: 116 }, // his words and the bar
    ],
  },
}

/** Every tree is the stag until the others are painted. This is the one spot that will choose. */
export function placeFor(treeName: string): 'stag' {
  void treeName
  return 'stag'
}

/** Where the wizard's flame and the stag's nose are. */
export const FLAME: Record<Size, [number, number]> = { wide: [322, 679], phone: [28, 1666] }
export const NOSE: Record<Size, [number, number]> = { wide: [1148, 641], phone: [373, 1642] }

export interface Parchment {
  /** Natural size of the painted sheet (rope, rod and paper), for its shape. */
  w: number
  h: number
  /**
   * How far the baked picture reaches past the board on every side, for glow and shadow, as a
   * fraction of the board's WIDTH: draw it at left = top = -pad * width, with
   * width * (1 + 2 * pad) by height + 2 * pad * width.
   */
  pad: number
  /** The knot at the top of the rope, as a fraction of width. */
  knot: number
  /** Where the clean paper starts below rope and rod, as a fraction of HEIGHT. */
  top: number
  /** The clean writing area, as fractions of width. It ends at about 0.95 of the height. */
  left: number
  width: number
}

const PAD = 0.34
// Writing starts a little under the rod, clear of its knots.
const BELOW_ROD = 0.035
const sheet = (w: number, h: number, knot: number, rod: number, left: number, width: number): Parchment => ({
  w, h, pad: PAD, knot, top: Math.round(((rod * w) / h + BELOW_ROD) * 1000) / 1000, left, width,
})

export const PARCH: Record<Sheet, Parchment> = {
  'l-1': sheet(621, 472, 0.5, 0.232, 0.08, 0.83),
  'l-2': sheet(599, 467, 0.505, 0.232, 0.09, 0.8),
  'l-3': sheet(618, 467, 0.49, 0.232, 0.08, 0.82),
  'm-1': sheet(397, 444, 0.505, 0.3, 0.13, 0.74),
  'm-2': sheet(410, 435, 0.52, 0.3, 0.13, 0.74),
  's-1': sheet(415, 300, 0.525, 0.275, 0.17, 0.7),
  's-2': sheet(426, 298, 0.5, 0.275, 0.12, 0.74),
  's-3': sheet(465, 297, 0.485, 0.275, 0.12, 0.69),
}

/** The baked picture of one parchment in one light. */
export const parchUrl = (which: Sheet, light: Light): string => `art/tree/stag/parch-${which}-${light}.webp`

export interface Fit {
  /** Screen pixels per scene unit. */
  scale: number
  /** Where the view starts when the screen opens, in screen pixels. */
  left: number
  top: number
}

/** Beyond this much overflow, as a part of the window's width, a wide scene opens on its crown. */
const NARROW = 0.15

/** Where a window `span` scene units wide starts so as to hold the most boughs, centred on what it holds. */
export function crowd(scene: Scene, span: number): number {
  const xs = scene.boughs.map((b) => b.x).sort((a, b) => a - b)
  let best = { count: 0, from: 0 }
  let end = 0
  for (let i = 0; i < xs.length; i++) {
    while (end < xs.length && xs[end] <= xs[i] + span) end++
    if (end - i > best.count) best = { count: end - i, from: (xs[i] + xs[end - 1] - span) / 2 }
  }
  return Math.min(Math.max(0, scene.w - span), Math.max(0, best.from))
}

/** How the scene covers a window: a wide screen is filled and centred, a phone opens at the foot. */
export function fit(size: Size, width: number, height: number, scene: Scene = STAG[size]): Fit {
  const { w, h } = scene
  if (size === 'wide') {
    const scale = Math.max(width / w, height / h, 0.7) * 1.006
    const over = w * scale - width
    // A window far narrower than the scene opens where most of the boughs are; the rest is a scroll away.
    const left = over > width * NARROW ? Math.min(over, Math.max(0, crowd(scene, width / scale) * scale)) : over * 0.46
    return { scale, left: Math.max(0, left), top: 0 }
  }
  const scale = Math.max(width / w, height / h)
  return { scale, left: Math.max(0, (w * scale - width) / 2), top: Math.max(0, h * scale - height) }
}
