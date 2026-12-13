// Apparatus kinds and sizes, from real dimensions (mm). The board scale: 1 tile = 25 mm.
// Round glass is a lathe: an outer profile [height mm, radius mm] from the foot up.

export type Role =
  | 'container'
  | 'pipette'
  | 'burette'
  | 'balance'
  | 'hotplate'
  | 'probe'
  | 'syringe'
  | 'condenser'
  /** Reads a sample: in a cuvette or tube in its slot, or in its own sample cell. */
  | 'instrument'
  | 'centrifuge'
  /** A funnel on a stand: liquid runs through into the container under it, solids stay. */
  | 'filter';
export type Group = 'Glassware' | 'Volumetric' | 'Devices' | 'Instruments';

export interface LatheSpec {
  /** Outer profile, bottom to top: [z mm, r mm]. */
  profile: [number, number][];
  wall: number;
  /** Inner floor height, mm. */
  floor: number;
  /** Raised by this much (a foot or a holder), mm. */
  lift?: number;
  /** A drawn foot below the glass: disc radius and height, mm. */
  foot?: { r: number; h: number; color: 'glass' | 'cork' | 'plastic' };
  /** Graduation marks every this many mL (drawn on the right side). */
  marks?: number;
  /** A single ring mark at this volume (volumetric glass). */
  ring?: number;
  /** Rubber bulb on top (droppers), mm. */
  bulb?: { r: number; h: number };
}

export interface Variant {
  id: string;
  label: string;
  /** Nominal volume, mL. */
  nominal?: number;
  /** Glass mass, g. */
  glass?: number;
  lathe?: LatheSpec;
  /** Box devices: width (x), depth (y), height, mm. */
  box?: { w: number; d: number; h: number };
  /** Balances: a glass draft shield this tall stands on the housing, mm. */
  shield?: number;
}

export interface Kind {
  id: string;
  name: string;
  group: Group;
  role: Role;
  variants: Variant[];
  /** Default variant index. */
  def: number;
  /** Instruments with their own sample cell: its volume, mL. */
  cell?: number;
  /** Insulated, with a lid: little heat lost, no evaporation. */
  insulated?: boolean;
  /** Takes a rubber stopper in its mouth. */
  stoppable?: boolean;
}

/** Funnel tip height above the bench on a filter stand, mm. */
export const FILTER_TIP_MM = 160;

const beaker = (mL: number, r: number, h: number, glass: number): Variant => ({
  id: String(mL),
  label: `${mL} mL`,
  nominal: mL,
  glass,
  lathe: {
    profile: [
      [0, r - 2],
      [2, r],
      [h - 1, r],
      [h, r + 1],
    ],
    wall: 1.6,
    floor: 2,
    marks: mL <= 100 ? 10 : mL <= 250 ? 50 : 100,
  },
});

const erlenmeyer = (mL: number, R: number, H: number, rn: number, neck: number, glass: number): Variant => ({
  id: String(mL),
  label: `${mL} mL`,
  nominal: mL,
  glass,
  lathe: {
    profile: [
      [0, R - 3],
      [3, R],
      [H - neck, rn],
      [H - 1.5, rn],
      [H, rn + 1.5],
    ],
    wall: 1.6,
    floor: 2,
    marks: mL <= 100 ? 25 : 50,
  },
});

const sphere = (r: number, z0: number, rn: number): [number, number][] => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    const rr = r * Math.cos(a);
    const z = z0 + r + r * Math.sin(a);
    if (i > 12 && rr < rn) {
      pts.push([z, rn]);
      break;
    }
    pts.push([z, Math.max(i === 0 ? 0.5 : rr, 0.5)]);
  }
  return pts;
};

const roundFlask = (mL: number, r: number, rn: number, neck: number, glass: number): Variant => {
  const body = sphere(r, 0, rn);
  const top = body[body.length - 1][0];
  return {
    id: String(mL),
    label: `${mL} mL`,
    nominal: mL,
    glass,
    lathe: {
      profile: [...body, [top + neck - 1.5, rn], [top + neck, rn + 1.5]],
      wall: 1.5,
      floor: 1.5,
      lift: 10,
      foot: { r: r * 0.62, h: 12, color: 'cork' },
    },
  };
};

const tube = (mL: number, r: number, h: number, label: string): Variant => {
  const pts = sphere(r, 0, r).filter(([z]) => z <= r);
  return {
    id: String(mL),
    label,
    nominal: mL,
    glass: 8 + mL * 0.6,
    lathe: {
      profile: [...pts, [h - 1, r], [h, r + 0.8]],
      wall: 1,
      floor: 1,
      lift: 4,
      foot: { r: r + 5, h: 6, color: 'plastic' },
    },
  };
};

const cylinder = (mL: number, r: number, h: number, base: number, glass: number): Variant => ({
  id: String(mL),
  label: `${mL} mL`,
  nominal: mL,
  glass,
  lathe: {
    profile: [
      [0, r],
      [h - 2, r],
      [h, r + 2],
    ],
    wall: 1.4,
    floor: 3,
    lift: 7,
    foot: { r: base, h: 7, color: 'glass' },
    marks: mL <= 10 ? 1 : mL <= 25 ? 5 : mL <= 100 ? 10 : 25,
  },
});

const volumetric = (mL: number, R: number, rn: number, neck: number, glass: number): Variant => {
  const body = sphere(R, -R * 0.35, rn).filter(([z]) => z >= 0);
  const prof: [number, number][] = [[0, R * 0.94], ...body];
  const top = prof[prof.length - 1][0];
  return {
    id: String(mL),
    label: `${mL} mL`,
    nominal: mL,
    glass,
    lathe: { profile: [...prof, [top + neck - 1.5, rn], [top + neck, rn + 1.5]], wall: 1.4, floor: 2, ring: mL },
  };
};

const dish = (mL: number, R: number, h: number, glass: number): Variant => {
  const prof: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const z = (i / 10) * h;
    prof.push([z, R * (0.42 + 0.58 * Math.sin((Math.PI / 2) * (i / 10)))]);
  }
  return { id: String(mL), label: `${mL} mL`, nominal: mL, glass, lathe: { profile: prof, wall: 2, floor: 2.5 } };
};

const pipette = (mL: number, len: number, bulbR: number, glass: number): Variant => ({
  id: String(mL),
  label: `${mL} mL`,
  nominal: mL,
  glass,
  lathe: {
    profile: [
      [0, 1.2],
      [len * 0.3, 3],
      [len * 0.38, bulbR],
      [len * 0.55, bulbR],
      [len * 0.6, 3.2],
      [len, 3.2],
    ],
    wall: 0.8,
    floor: 1,
    lift: 20,
    foot: { r: 12, h: 20, color: 'plastic' },
    ring: mL,
  },
});

const funnel = (id: string, label: string, top: number, h: number, glass: number): Variant => ({
  id,
  label,
  glass,
  box: { w: 100, d: 150, h: 12 },
  lathe:
    id === 'buchner'
      ? { profile: [[0, 4], [30, 4], [32, top], [32 + h, top]], wall: 2, floor: 1, lift: FILTER_TIP_MM }
      : { profile: [[0, 3], [40, 3.5], [44, 6], [44 + h, top]], wall: 1.4, floor: 1, lift: FILTER_TIP_MM },
});

export const KINDS: Kind[] = [
  {
    id: 'beaker',
    stoppable: true,
    name: 'Beaker',
    group: 'Glassware',
    role: 'container',
    def: 2,
    variants: [beaker(50, 21, 60, 30), beaker(100, 25, 70, 45), beaker(250, 35, 95, 80), beaker(500, 43, 120, 130), beaker(1000, 53, 145, 220)],
  },
  {
    id: 'erlenmeyer',
    stoppable: true,
    name: 'Erlenmeyer flask',
    group: 'Glassware',
    role: 'container',
    def: 2,
    variants: [erlenmeyer(50, 25, 80, 10, 15, 30), erlenmeyer(100, 32, 105, 11, 20, 50), erlenmeyer(250, 42, 140, 15, 25, 100), erlenmeyer(500, 52, 175, 17, 30, 170)],
  },
  {
    id: 'roundflask',
    stoppable: true,
    name: 'Round-bottom flask',
    group: 'Glassware',
    role: 'container',
    def: 1,
    variants: [roundFlask(100, 30, 12, 40, 60), roundFlask(250, 41, 13, 45, 100), roundFlask(500, 52, 15, 50, 160)],
  },
  {
    id: 'testtube',
    stoppable: true,
    name: 'Test tube',
    group: 'Glassware',
    role: 'container',
    def: 1,
    variants: [tube(10, 6.5, 100, '13 x 100'), tube(20, 8, 150, '16 x 150'), tube(50, 12.5, 150, '25 x 150')],
  },
  {
    id: 'dish',
    name: 'Evaporating dish',
    group: 'Glassware',
    role: 'container',
    def: 0,
    variants: [dish(60, 40, 26, 90), dish(150, 52, 36, 160)],
  },
  {
    id: 'cuvette',
    name: 'Cuvette',
    group: 'Glassware',
    role: 'container',
    def: 0,
    // 10 mm light path, read in a spectrophotometer or turbidimeter
    variants: [{ id: '3.5', label: '10 mm', nominal: 3.5, glass: 6, lathe: { profile: [[0, 6.25], [45, 6.25]], wall: 1.25, floor: 1.5 } }],
  },
  {
    id: 'calorimeter',
    name: 'Calorimeter',
    group: 'Glassware',
    role: 'container',
    def: 0,
    insulated: true,
    // two nested foam cups with a lid
    variants: [{ id: '200', label: '200 mL', nominal: 200, glass: 8, lathe: { profile: [[0, 30], [95, 40], [97, 41]], wall: 3, floor: 3 } }],
  },
  {
    id: 'cylinder',
    stoppable: true,
    name: 'Graduated cylinder',
    group: 'Volumetric',
    role: 'container',
    def: 2,
    variants: [cylinder(10, 7.5, 130, 22, 30), cylinder(25, 10, 160, 28, 50), cylinder(50, 12.5, 190, 34, 80), cylinder(100, 15.5, 230, 40, 120), cylinder(250, 22, 300, 50, 230)],
  },
  {
    id: 'volflask',
    stoppable: true,
    name: 'Volumetric flask',
    group: 'Volumetric',
    role: 'container',
    def: 1,
    variants: [volumetric(50, 25, 6.5, 70, 40), volumetric(100, 32, 7.5, 90, 60), volumetric(250, 43, 9, 110, 110)],
  },
  {
    id: 'pipette',
    name: 'Volumetric pipette',
    group: 'Volumetric',
    role: 'pipette',
    def: 1,
    variants: [pipette(5, 190, 6, 10), pipette(10, 220, 8, 14), pipette(25, 250, 11, 22)],
  },
  {
    id: 'dropper',
    name: 'Dropper',
    group: 'Volumetric',
    role: 'pipette',
    def: 0,
    variants: [
      {
        id: '3',
        label: '3 mL',
        nominal: 3,
        glass: 6,
        lathe: {
          profile: [
            [0, 1],
            [45, 3],
            [110, 3.5],
          ],
          wall: 0.7,
          floor: 0.8,
          lift: 20,
          foot: { r: 10, h: 20, color: 'plastic' },
          bulb: { r: 6.5, h: 28 },
        },
      },
    ],
  },
  {
    id: 'burette',
    name: 'Burette on stand',
    group: 'Volumetric',
    role: 'burette',
    def: 1,
    variants: [
      { id: '25', label: '25 mL', nominal: 25, glass: 60, box: { w: 100, d: 150, h: 12 } },
      { id: '50', label: '50 mL', nominal: 50, glass: 80, box: { w: 100, d: 150, h: 12 } },
    ],
  },
  {
    id: 'balance',
    name: 'Electronic balance',
    group: 'Devices',
    role: 'balance',
    def: 0,
    variants: [
      { id: 'std', label: '0.01 g', box: { w: 120, d: 150, h: 32 } },
      // with a glass draft shield round the pan
      { id: 'analytical', label: '0.1 mg', box: { w: 140, d: 200, h: 34 }, shield: 150 },
    ],
  },
  {
    id: 'hotplate',
    name: 'Hot plate stirrer',
    group: 'Devices',
    role: 'hotplate',
    def: 0,
    variants: [{ id: 'std', label: '350 °C', box: { w: 150, d: 170, h: 55 } }],
  },
  {
    id: 'mantle',
    name: 'Heating mantle',
    group: 'Devices',
    role: 'hotplate',
    def: 0,
    variants: [{ id: 'std', label: '450 °C', box: { w: 150, d: 150, h: 90 } }],
  },
  {
    id: 'bath',
    name: 'Water bath',
    group: 'Devices',
    role: 'hotplate',
    def: 0,
    variants: [{ id: 'std', label: '15 to 95 °C', box: { w: 220, d: 180, h: 110 } }],
  },
  {
    id: 'icebath',
    name: 'Ice bath',
    group: 'Devices',
    role: 'hotplate',
    def: 0,
    variants: [{ id: 'std', label: '0 °C', box: { w: 170, d: 170, h: 80 } }],
  },
  {
    id: 'centrifuge',
    name: 'Centrifuge',
    group: 'Devices',
    role: 'centrifuge',
    def: 0,
    variants: [{ id: 'std', label: '6000 rpm', box: { w: 170, d: 190, h: 110 } }],
  },
  {
    id: 'filter',
    name: 'Filter funnel on stand',
    group: 'Devices',
    role: 'filter',
    def: 0,
    variants: [funnel('paper', 'Paper', 40, 46, 60), funnel('buchner', 'Buchner', 40, 38, 260)],
  },
  {
    id: 'condenser',
    name: 'Condenser on stand',
    group: 'Devices',
    role: 'condenser',
    def: 0,
    variants: [{ id: 'liebig', label: 'Liebig 300 mm', glass: 180, box: { w: 100, d: 250, h: 12 } }],
  },
  {
    id: 'thermometer',
    name: 'Thermometer probe',
    group: 'Devices',
    role: 'probe',
    def: 0,
    variants: [{ id: 'std', label: '0.1 °C' }],
  },
  {
    id: 'phmeter',
    name: 'pH probe',
    group: 'Devices',
    role: 'probe',
    def: 0,
    variants: [{ id: 'std', label: '0.01' }],
  },
  {
    id: 'syringe',
    name: 'Gas syringe',
    group: 'Devices',
    role: 'syringe',
    def: 0,
    variants: [{ id: '100', label: '100 mL', nominal: 100, box: { w: 220, d: 40, h: 40 } }],
  },
  {
    id: 'condmeter',
    name: 'Conductivity probe',
    group: 'Instruments',
    role: 'probe',
    def: 0,
    variants: [{ id: 'std', label: '0.1 µS/cm' }],
  },
  {
    id: 'spectro',
    name: 'Spectrophotometer',
    group: 'Instruments',
    role: 'instrument',
    def: 0,
    variants: [{ id: 'uvvis', label: '340 to 900 nm', box: { w: 260, d: 200, h: 90 } }],
  },
  {
    id: 'turbidimeter',
    name: 'Turbidimeter',
    group: 'Instruments',
    role: 'instrument',
    def: 0,
    variants: [{ id: 'std', label: '0 to 4000 NTU', box: { w: 130, d: 170, h: 70 } }],
  },
  {
    id: 'polarimeter',
    name: 'Polarimeter',
    group: 'Instruments',
    role: 'instrument',
    def: 0,
    cell: 10,
    variants: [{ id: 'std', label: '1 dm cell', box: { w: 330, d: 110, h: 80 } }],
  },
  {
    id: 'refractometer',
    name: 'Refractometer',
    group: 'Instruments',
    role: 'instrument',
    def: 0,
    cell: 1,
    variants: [{ id: 'abbe', label: 'nD 1.3 to 1.7', box: { w: 120, d: 170, h: 60 } }],
  },
];

export const KIND: Record<string, Kind> = Object.fromEntries(KINDS.map((k) => [k.id, k]));

export const variantOf = (kind: string, variant: string): Variant => {
  const k = KIND[kind];
  return k.variants.find((v) => v.id === variant) ?? k.variants[k.def];
};

/** Kinds that hold chemicals: vessels, pipettes, burettes, filter funnels, instruments with a sample cell. */
export const isContainer = (kind: string) => {
  const k = KIND[kind];
  const r = k?.role;
  return r === 'container' || r === 'pipette' || r === 'burette' || r === 'filter' || !!k?.cell;
};
