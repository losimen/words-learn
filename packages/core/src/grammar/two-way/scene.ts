// The drawings of «Картинка»: a flat drawing (viewBox 240×160) of a mover and a landmark, with no <text>, no scripts and no
// external references. The depth is the order of the layers: a later layer covers an earlier one. `vor` draws the mover over
// the landmark, `hinter` draws the mover first, so the landmark hides a part of it. `wohin` adds a solid start mover, a ghost
// of the mover at the target and a dashed arrow from the start to the ghost.
import type { PlaceLandmark, PlaceMover, TwoWayPrep } from '../types';

const INK = '#2b2f3a';
const PAPER = '#f6f1e7';
const FLOOR = '#e3d6bf';
const WALL = '#efe6d4';
const WALLPAPER = '#ece2cc';
const DOT = '#d8c9ac';
const WOOD = '#a8693a';
const WOOD_LIGHT = '#c7925a';
const WOOD_DARK = '#8a5a2a';
const CAT = '#e09a4a';
const BLUE = '#3d6fb6';
const GREEN = '#4f9d69';
const GOLD = '#f0c43a';
const PINK = '#e57a9a';
const SHEET = '#f4f1e8';
const SOFA = '#7a9cc6';
const SOFA_ARM = '#6a8cb6';
const SOFA_SEAT = '#9ab5d6';
const GLASS = '#bfe3f5';
const ARROW = '#d64545';
const GROUND = 128;

/** A number as the drawing writes it: at most one decimal. */
const n = (v: number): string => String(Math.round(v * 10) / 10);

type Attr = Record<string, string | number | undefined>;
interface Pt { x: number; y: number }
/** A place of the mover: its centre x, its bottom y on the screen and the scale; bow and aim shape the arrow to it. */
interface Spot extends Pt { s: number; bow?: number; aim?: Pt }
/** The part of a landmark drawn before the mover (`back`) and the part drawn over it (`front`). */
interface Layers { back: string; front: string }
/** Each mover's pose: a cat sits, lies or sleeps; a book lies flat or stands upright on a shelf. */
type Pose = 'sit' | 'lie' | 'sleep' | 'flat' | 'upright';

const pt = (p: Pt): string => `${n(p.x)} ${n(p.y)}`;
const at = (x: number, y: number, s = 1, extra: { bow?: number; aim?: Pt } = {}): Spot => ({ x, y, s, ...extra });

function el(tag: string, attr: Attr, inner?: string): string {
  const attrs = Object.entries(attr)
    .filter((e): e is [string, string | number] => e[1] !== undefined)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? n(v) : v}"`)
    .join('');
  return inner === undefined ? `<${tag}${attrs}/>` : `<${tag}${attrs}>${inner}</${tag}>`;
}
const shape = (fill: string, width = 1.2): Attr => ({ fill, stroke: INK, 'stroke-width': width });
const rect = (x: number, y: number, w: number, h: number, a: Attr = {}): string => el('rect', { x, y, width: w, height: h, ...a });
const circle = (cx: number, cy: number, r: number, a: Attr = {}): string => el('circle', { cx, cy, r, ...a });
const ellipse = (cx: number, cy: number, rx: number, ry: number, a: Attr = {}): string => el('ellipse', { cx, cy, rx, ry, ...a });
const path = (d: string, a: Attr = {}): string => el('path', { d, ...a });
const poly = (points: string, a: Attr = {}): string => el('polygon', { points, ...a });
const line = (x1: number, y1: number, x2: number, y2: number, a: Attr = {}): string => el('line', { x1, y1, x2, y2, ...a });
const group = (inner: string, a: Attr = {}): string => el('g', a, inner);
const tail = (d: string): string => path(d, { fill: 'none', stroke: CAT, 'stroke-width': 3, 'stroke-linecap': 'round' });

// ── movers: drawn around the origin at their bottom centre, about 26–40 px tall ──

function catSit(): string {
  return (
    tail('M7 -3Q16 -4 15 -15') +
    ellipse(0, -10, 8.5, 10.5, shape(CAT)) +
    poly('-6.5,-27 -7.5,-35 -0.8,-30.3', shape(CAT)) +
    poly('6.5,-27 7.5,-35 0.8,-30.3', shape(CAT)) +
    circle(0, -24, 7.5, shape(CAT)) +
    circle(-2.8, -24.5, 1, { fill: INK }) +
    circle(2.8, -24.5, 1, { fill: INK }) +
    poly('-1,-21.5 1,-21.5 0,-20.2', { fill: PINK }) +
    ellipse(-3.6, -1.4, 3.2, 1.6, shape(CAT, 0.9)) +
    ellipse(3.6, -1.4, 3.2, 1.6, shape(CAT, 0.9))
  );
}

function catLie(sleep: boolean): string {
  return (
    tail('M10 -4Q21 -3 19 -11') +
    ellipse(0, -6, 13, 6, shape(CAT)) +
    poly('-16.5,-13 -16.5,-19.5 -10.5,-14.5', shape(CAT)) +
    poly('-9.5,-14.5 -7.5,-19.5 -5.5,-12.5', shape(CAT)) +
    circle(-12, -9, 6, shape(CAT)) +
    (sleep
      ? path('M-15.5 -9.5Q-14 -8 -12.5 -9.5M-11.5 -9.5Q-10 -8 -8.5 -9.5', { fill: 'none', stroke: INK, 'stroke-width': 1 })
      : circle(-14.2, -9.5, 1, { fill: INK }) + circle(-9.8, -9.5, 1, { fill: INK }))
  );
}

const ball = (): string =>
  circle(0, -11, 11, shape(GREEN)) +
  path('M-9 -15Q-4 -20 1 -19', { fill: 'none', stroke: '#ffffff', 'stroke-width': 2, 'stroke-linecap': 'round' });

const bookFlat = (): string =>
  rect(-15, -9, 30, 9, { ...shape(BLUE), rx: 1.5 }) + rect(-13, -4, 26, 2.5, { fill: SHEET, stroke: INK, 'stroke-width': 0.8 });

const bookUpright = (): string =>
  rect(-4.5, -24, 9, 24, { ...shape(BLUE), rx: 1 }) + rect(-4.5, -19, 9, 2.5, { fill: GOLD, stroke: INK, 'stroke-width': 0.6 });

const lamp = (): string =>
  rect(-7, -3, 14, 3, { ...shape('#5a6170', 1), rx: 1.5 }) +
  rect(-1.2, -27, 2.4, 25, { fill: '#5a6170' }) +
  poly('-9,-26 -5.5,-38 5.5,-38 9,-26', shape(GOLD));

/** The shade of a ceiling lamp; its cord is drawn up to the top edge by `placed`. */
const shade = (): string =>
  circle(0, 2, 2.4, { fill: '#fff7c2', stroke: INK, 'stroke-width': 0.8 }) + path('M-13 0Q-13 -14 0 -14Q13 -14 13 0Z', shape('#e0703a'));

const picture = (): string =>
  path('M-10 -24L0 -30L10 -24', { fill: 'none', stroke: INK, 'stroke-width': 0.9 }) +
  rect(-15, -24, 30, 24, { ...shape(WOOD_LIGHT), rx: 1 }) +
  rect(-12, -21, 24, 18, { fill: SHEET, stroke: INK, 'stroke-width': 0.8 }) +
  path('M-12 -6L-5 -13L0 -8L5 -14L12 -6V-3H-12Z', { fill: GREEN }) +
  circle(7, -17, 2.5, { fill: GOLD }) +
  circle(0, -30, 1.6, { fill: INK });

const bag = (): string =>
  path('M-6 -22Q-6 -32 0 -32Q6 -32 6 -22', { fill: 'none', stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round' }) +
  rect(-11, -23, 22, 23, { ...shape(BLUE), rx: 3 }) +
  rect(-5, -14, 10, 6, { fill: SHEET, stroke: INK, 'stroke-width': 0.8 });

function moverBody(mover: PlaceMover, pose: Pose): string {
  switch (mover) {
    case 'cat': return pose === 'sit' ? catSit() : catLie(pose === 'sleep');
    case 'ball': return ball();
    case 'book': return pose === 'upright' ? bookUpright() : bookFlat();
    case 'lamp': return lamp();
    case 'pendant': return shade();
    case 'picture': return picture();
    case 'bag': return bag();
  }
}

/** The bounding box of a mover at scale 1: width and height above its bottom anchor. */
function boxOf(mover: PlaceMover, pose: Pose): { w: number; h: number } {
  switch (mover) {
    case 'cat': return pose === 'sit' ? { w: 22, h: 35 } : { w: 38, h: 20 };
    case 'ball': return { w: 22, h: 22 };
    case 'book': return pose === 'upright' ? { w: 9, h: 24 } : { w: 30, h: 9 };
    case 'lamp': return { w: 18, h: 38 };
    case 'pendant': return { w: 26, h: 16 };
    case 'picture': return { w: 30, h: 30 };
    case 'bag': return { w: 22, h: 32 };
  }
}

/** One mover on the screen: a ceiling lamp hangs from the top edge by its cord, the others stand on their anchor. */
function placed(mover: PlaceMover, pose: Pose, s: Spot): string {
  if (mover === 'pendant') {
    return (
      line(s.x, 0, s.x, s.y - 14 * s.s, { stroke: INK, 'stroke-width': 1.2 }) +
      group(moverBody(mover, pose), { transform: `translate(${n(s.x)} ${n(s.y)}) scale(${s.s})` })
    );
  }
  return group(moverBody(mover, pose), { transform: `translate(${n(s.x)} ${n(s.y)}) scale(${s.s})` });
}

/** The mover at a spot; a ghost is the same drawing, faded (stronger when the landmark hides a part of it). */
function moverAt(mover: PlaceMover, pose: Pose, s: Spot, ghost: 'no' | 'faint' | 'strong'): string {
  const figure = placed(mover, pose, s);
  return ghost === 'no' ? figure : group(figure, { opacity: ghost === 'faint' ? '0.32' : '0.5' });
}

// ── landmarks: the furniture or the wall, with its parts drawn in order ──

const solid = (back: string): Layers => ({ back, front: '' });

function tableSvg(): string {
  return (
    rect(119, 98, 6, 30, shape(WOOD)) +
    rect(175, 98, 6, 30, shape(WOOD)) +
    rect(118, 90, 64, 8, shape(WOOD)) +
    rect(112, 84, 76, 6, { ...shape(WOOD_LIGHT), rx: 2 })
  );
}

function sofaSvg(): string {
  return (
    rect(96, 124, 5, 4, { fill: INK }) +
    rect(199, 124, 5, 4, { fill: INK }) +
    rect(100, 88, 100, 24, { ...shape(SOFA), rx: 7 }) +
    rect(92, 100, 16, 24, { ...shape(SOFA_ARM), rx: 6 }) +
    rect(192, 100, 16, 24, { ...shape(SOFA_ARM), rx: 6 }) +
    rect(106, 110, 88, 14, { ...shape(SOFA_SEAT), rx: 3 }) +
    line(150, 112, 150, 122, { stroke: INK, 'stroke-width': 0.8 })
  );
}

function bedSvg(): string {
  return (
    rect(112, 98, 6, 30, shape(WOOD)) +
    rect(190, 98, 6, 30, shape(WOOD)) +
    rect(108, 90, 96, 8, { ...shape(WOOD), rx: 2 }) +
    rect(112, 82, 86, 8, { ...shape(SHEET), rx: 3 }) +
    rect(150, 80, 50, 10, { ...shape(PINK), rx: 3 }) +
    rect(116, 73, 24, 9, { ...shape('#ffffff'), rx: 4 }) +
    rect(196, 64, 8, 34, { ...shape(WOOD_LIGHT), rx: 2 })
  );
}

function benchSvg(): string {
  return rect(102, 100, 7, 28, shape(WOOD)) + rect(191, 100, 7, 28, shape(WOOD)) + rect(94, 92, 112, 8, { ...shape(WOOD_LIGHT), rx: 2 });
}

/** An open wooden crate: the back and the inside first, the front wall over whatever stands inside. */
function boxLayers(): Layers {
  return {
    back: rect(120, 92, 60, 36, shape(WOOD_LIGHT)) + rect(124, 96, 52, 28, { fill: WOOD_DARK }),
    front:
      rect(120, 108, 60, 20, shape(WOOD_LIGHT)) +
      path('M120 114H180M120 121H180', { fill: 'none', stroke: WOOD_DARK, 'stroke-width': 0.9 }),
  };
}

function shelfSvg(): string {
  return (
    rect(108, 40, 84, 88, shape(WOOD)) +
    rect(116, 46, 68, 76, { fill: WOOD_DARK }) +
    rect(116, 74, 68, 5, shape(WOOD_LIGHT)) +
    rect(116, 100, 68, 5, shape(WOOD_LIGHT)) +
    rect(108, 40, 84, 6, shape(WOOD_LIGHT)) +
    rect(108, 122, 84, 6, shape(WOOD_LIGHT))
  );
}

/** The closed wardrobe; `open` swings both doors out and shows the inside with an inner shelf. */
function wardrobeSvg(open: boolean): string {
  const cornice = rect(106, 46, 88, 8, { ...shape(WOOD_LIGHT), rx: 2 });
  if (open) {
    return (
      rect(94, 58, 16, 68, shape(WOOD_LIGHT)) +
      rect(190, 58, 16, 68, shape(WOOD_LIGHT)) +
      rect(110, 54, 80, 74, shape('#6b4424')) +
      rect(110, 96, 80, 4, shape(WOOD_LIGHT)) +
      cornice
    );
  }
  return (
    rect(110, 54, 80, 74, shape(WOOD)) +
    rect(114, 60, 33, 62, { ...shape(WOOD_LIGHT), rx: 2 }) +
    rect(153, 60, 33, 62, { ...shape(WOOD_LIGHT), rx: 2 }) +
    circle(144, 92, 2, { fill: GOLD, stroke: INK, 'stroke-width': 0.6 }) +
    circle(156, 92, 2, { fill: GOLD, stroke: INK, 'stroke-width': 0.6 }) +
    cornice
  );
}

function doorSvg(): string {
  return (
    rect(118, 48, 64, 80, shape(WOOD_LIGHT)) +
    rect(124, 54, 52, 74, shape(WOOD)) +
    rect(130, 62, 40, 27, { ...shape('#bd8050', 0.8), rx: 2 }) +
    rect(130, 96, 40, 27, { ...shape('#bd8050', 0.8), rx: 2 }) +
    circle(168, 110, 2.4, { fill: GOLD, stroke: INK, 'stroke-width': 0.8 })
  );
}

function windowSvg(): string {
  return (
    rect(112, 34, 76, 66, { ...shape(WOOD_LIGHT), rx: 2 }) +
    rect(119, 41, 62, 52, shape(GLASS, 1)) +
    path('M150 41V93M119 67H181', { fill: 'none', stroke: WOOD, 'stroke-width': 2.5 }) +
    rect(104, 100, 92, 5, { ...shape(WOOD), rx: 1.5 })
  );
}

function chairSvg(x0: number): string {
  return (
    rect(x0 + 3, 70, 28, 34, { ...shape(WOOD), rx: 3 }) +
    rect(x0 + 7, 78, 20, 3, { fill: WOOD_LIGHT }) +
    rect(x0 + 2, 111, 4, 17, shape(WOOD)) +
    rect(x0 + 28, 111, 4, 17, shape(WOOD)) +
    rect(x0, 104, 34, 7, { ...shape(WOOD_LIGHT), rx: 2 })
  );
}

function landmarkLayers(landmark: PlaceLandmark, prep: TwoWayPrep): Layers {
  switch (landmark) {
    case 'table': return solid(tableSvg());
    case 'sofa': return solid(sofaSvg());
    case 'bed': return solid(bedSvg());
    case 'box': return boxLayers();
    case 'bench': return solid(benchSvg());
    case 'wardrobe': return solid(wardrobeSvg(prep === 'in'));
    case 'door': return solid(doorSvg());
    case 'shelf': return solid(shelfSvg());
    case 'wall': return solid('');
    case 'window': return solid(windowSvg());
    case 'chairs': return solid(chairSvg(56) + chairSvg(152));
  }
}

/** The room behind everything: a wall with its wallpaper for `wall`, a wall above the floor for `window`, else paper. */
function background(landmark: PlaceLandmark): string {
  if (landmark === 'wall') {
    let dots = '';
    for (let y = 12; y < 160; y += 24) for (let x = 12; x < 240; x += 24) dots += `M${x} ${y}h0`;
    return rect(0, 0, 240, 160, { rx: 12, fill: WALLPAPER }) + path(dots, { fill: 'none', stroke: DOT, 'stroke-width': 3, 'stroke-linecap': 'round' });
  }
  const paper = rect(0, 0, 240, 160, { rx: 12, fill: PAPER });
  const floor = path('M0 128H240V148A12 12 0 0 1 228 160H12A12 12 0 0 1 0 148Z', { fill: FLOOR });
  if (landmark === 'window') {
    return paper + path('M0 12A12 12 0 0 1 12 0H228A12 12 0 0 1 240 12V128H0Z', { fill: WALL }) + floor;
  }
  return paper + floor;
}

// ── where things are: the target of each preposition, the start of a movement, the pose ──

/** The target of each preposition on each landmark (the mover's bottom and scale); `hinter` hides part of it. */
const SPOTS: Record<PlaceLandmark, Partial<Record<TwoWayPrep, (m: PlaceMover) => Spot>>> = {
  table: {
    auf: () => at(150, 84),
    unter: () => at(150, GROUND),
    neben: () => at(88, GROUND),
    vor: () => at(150, GROUND + 12, 1.15),
    hinter: (m) => (m === 'ball' ? at(182, 108, 0.85) : at(150, 98, 0.85)),
    über: () => at(150, 70),
  },
  sofa: {
    auf: () => at(150, 110),
    vor: () => at(150, GROUND + 12, 1.15),
    hinter: (m) => (m === 'ball' ? at(200, 98, 0.85) : at(150, 100, 0.85)),
    über: () => at(150, 74),
  },
  bed: {
    unter: () => at(156, GROUND),
    neben: () => at(90, GROUND),
    über: () => at(156, 60),
  },
  box: {
    auf: () => at(150, 92),
    in: () => at(150, 124, 0.9, { bow: 50, aim: { x: 138, y: 98 } }),
  },
  bench: {
    unter: () => at(150, GROUND),
  },
  wardrobe: {
    neben: () => at(88, GROUND),
    vor: () => at(150, GROUND + 12, 1.15),
    hinter: () => at(104, 112),
    in: () => at(150, 96),
  },
  door: {
    neben: () => at(98, GROUND),
    vor: () => at(150, GROUND + 12, 1.15),
    hinter: () => at(113, 110, 0.85),
    an: () => at(150, 92),
  },
  shelf: {
    auf: () => at(150, 40),
    in: () => at(150, 74),
  },
  wall: {
    an: () => at(150, 100),
  },
  window: {
    an: () => at(146, 100),
  },
  chairs: {
    // the cat arcs over the left chair; the ball rolls low, between the legs
    zwischen: (m) => (m === 'ball' ? at(121, GROUND, 1, { bow: 4 }) : at(121, GROUND, 1, { bow: 95 })),
  },
};

function targetOf(landmark: PlaceLandmark, prep: TwoWayPrep, mover: PlaceMover): Spot {
  const spots = SPOTS[landmark];
  const spot = spots[prep] ?? spots.auf ?? spots.an;
  return spot ? spot(mover) : at(150, GROUND);
}

/** Where a moving mover starts: on the left of the floor, or in the air on the left for the hanging ones. */
function startOf(mover: PlaceMover): Spot {
  return mover === 'pendant' || mover === 'picture' ? at(40, 58) : at(36, GROUND);
}

function poseOf(mover: PlaceMover, landmark: PlaceLandmark, prep: TwoWayPrep): Pose {
  if (mover === 'cat') {
    // a cat under furniture is asleep, low enough to fit; a cat on the sofa lies down
    if (prep === 'unter') return 'sleep';
    return landmark === 'sofa' && prep === 'auf' ? 'lie' : 'sit';
  }
  if (mover === 'book') return landmark === 'shelf' ? 'upright' : 'flat';
  return 'sit';
}

/** The centre of a mover on the screen, from its spot. */
function centreOf(mover: PlaceMover, pose: Pose, s: Spot): Pt {
  return { x: s.x, y: s.y - (boxOf(mover, pose).h / 2) * s.s };
}

/** The distance from the centre of a mover to its edge in the direction (ux, uy): an ellipse around the drawing. */
function edgeOf(mover: PlaceMover, pose: Pose, s: Spot, ux: number, uy: number): number {
  const { w, h } = boxOf(mover, pose);
  return 1 / Math.hypot(ux / ((w / 2) * s.s), uy / ((h / 2) * s.s));
}

/** The dashed arrow from the start to the ghost: it starts and ends just outside the two drawings. */
function arrowSvg(mover: PlaceMover, pose: Pose, from: Spot, to: Spot): string {
  const a = centreOf(mover, pose, from);
  const b = centreOf(mover, pose, to);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const p0 = { x: a.x + ux * (edgeOf(mover, pose, from, ux, uy) + 3), y: a.y + uy * (edgeOf(mover, pose, from, ux, uy) + 3) };
  const back = edgeOf(mover, pose, to, -ux, -uy) + 3;
  const p2 = to.aim ?? { x: b.x - ux * back, y: b.y - uy * back };
  const c = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 - (to.bow ?? 22) };
  const hx = p2.x - c.x;
  const hy = p2.y - c.y;
  const hl = Math.hypot(hx, hy);
  const ex = hx / hl;
  const ey = hy / hl;
  const base = { x: p2.x - ex * 9, y: p2.y - ey * 9 };
  const wing1 = { x: base.x - ey * 5, y: base.y + ex * 5 };
  const wing2 = { x: base.x + ey * 5, y: base.y - ex * 5 };
  return group(
    path(`M${pt(p0)}Q${pt(c)} ${pt(p2)}`, {
      fill: 'none', stroke: ARROW, 'stroke-width': 3, 'stroke-dasharray': '6 4', 'stroke-linecap': 'round',
    }) + poly(`${pt(p2)} ${pt(wing1)} ${pt(wing2)}`, { fill: ARROW }),
    { 'data-arrow': 1 },
  );
}

/**
 * The drawing of a scene: one <svg> (viewBox 0 0 240 160). Standing (wohin=false): the mover at its place. Moving
 * (wohin=true): the mover at the start, its ghost at the place and the arrow between them.
 */
export function placeSvg(mover: PlaceMover, prep: TwoWayPrep, landmark: PlaceLandmark, wohin: boolean): string {
  const pose = poseOf(mover, landmark, prep);
  const target = targetOf(landmark, prep, mover);
  const lm = landmarkLayers(landmark, prep);
  const figure = moverAt(mover, pose, target, !wohin ? 'no' : prep === 'hinter' ? 'strong' : 'faint');
  const layers = prep === 'hinter' ? [figure, lm.back, lm.front] : [lm.back, figure, lm.front];
  const parts = [background(landmark), ...layers];
  if (wohin) {
    const from = startOf(mover);
    parts.push(moverAt(mover, pose, from, 'no'), arrowSvg(mover, pose, from, target));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">${parts.join('')}</svg>`;
}
