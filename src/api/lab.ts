// Headless lab: build, run and read experiments without the interface. Everything the app can do to an
// experiment goes through here as a method; the result is the same experiment file the app opens.
import { footprint, rotateOffset, slotOf } from '../apparatus/geometry';
import { isContainer, KIND, KINDS, variantOf, type Kind, type Role } from '../apparatus/registry';
import { balance, deltaH, kindOf, reactionReady, speciesList, type CustomReaction, type Term } from '../chem/custom';
import { COMPONENTS, GASES, M_WATER, MOLAR_GAS_ML, PHASES } from '../chem/data';
import { liquidColor, liquidML, massG, speciate } from '../chem/mixture';
import { REAGENT, REAGENTS, type Reagent } from '../chem/reagents';
import {
  applySubstances,
  blankSubstance,
  gasRho,
  freshSubstanceId,
  molarMass,
  PRESETS,
  reagentId,
  substanceOk,
  type CustomSubstance,
} from '../chem/substances';
import { labels } from '../model/labels';
import { instrumentReading, sampleOf, spectrum, WAVE_MAX, WAVE_MIN } from '../sim/instruments';
import { tutorialExperiment } from '../model/tutorial';
import { MAX_SCENE_S, checkExperiment } from '../sim/validate';
import { newExperiment, snapT, Timeline, type Experiment, type Scene } from '../sim/timeline';
import {
  accepts,
  balanceDecimals,
  balanceReading,
  balanceText,
  benchFree,
  buretteReading,
  DT,
  holds as shut,
  POP_RANGE,
  pressureAtm,
  probeReading,
  type Obj,
  type OpBody,
  type Rot,
  type World,
} from '../sim/world';

/** A mistake in a call: what went wrong, and what would work instead. */
export class LabError extends Error {
  constructor(
    /** What went wrong, without the hint. */
    public reason: string,
    public hint?: string,
  ) {
    super(hint ? `${reason} ${hint}` : reason);
    this.name = 'LabError';
  }
}

/** An object on the bench: its id, a name given with `as`, or its label such as "Beaker 1". */
export type Ref = number | string;

export interface PlaceOptions {
  /** Size, e.g. "250" for a 250 mL beaker; the default size when left out. Numbers are accepted. */
  variant?: string | number;
  /** Bench position in tiles (1 tile = 25 mm). Left out: the nearest free spot to the origin. */
  x?: number;
  y?: number;
  /** Quarter turns, for box devices. */
  rot?: number;
  /** Stand it on a balance, hot plate, mantle, burette stand or condenser; or put a probe into a container. */
  on?: Ref;
  /** A name to refer to it by in later calls. */
  as?: string;
}

export interface ReactionSpec {
  name?: string;
  /** "2 H2O2 -> 2 H2O + g:O2"; terms are separated by " + " with spaces. Use this or left/right. */
  equation?: string;
  left?: Term[];
  right?: Term[];
  /** Rate constant at 25 °C; the rate is k times the product of reactant concentrations, mol/(L s). */
  k?: number;
  /** Activation energy, kJ/mol. */
  Ea?: number;
  /** Optional ΔG° at 25 °C, kJ/mol: the reaction also runs back (at k/K) and settles at Q = K. */
  dG?: number;
  on?: boolean;
}

export type SubstanceSpec = Partial<Omit<CustomSubstance, 'id'>> & { name: string };

export interface Contents {
  volumeML: number;
  massG: number;
  tempC: number;
  /** null when there is no liquid to measure. */
  pH: number | null;
  boiling: boolean;
  spilledML: number;
  /** Liquid colour as #rrggbb. */
  colour: string;
  /** The water in it, as a volume of pure water. */
  waterML: number;
  /** Free dissolved species, mol/L, largest first. */
  dissolved: { species: string; name: string; M: number }[];
  /** Solids and pure liquids not dissolved. */
  undissolved: { phase: string; name: string; formula: string; g: number }[];
  /** Gas given off so far, mL at 25 °C. */
  gasReleasedML: Record<string, number>;
  /** Stoppered: gas held over the contents, mL at 25 °C and 1 atm, and the pressure inside, atm. */
  gasInsideML?: Record<string, number>;
  pressureAtm?: number;
  /** When the pressure blew the stopper out, s. */
  stopperPoppedAt?: number;
}

export interface ObjectState {
  id: number;
  name: string;
  kind: string;
  variant: string;
  role: Role;
  x: number;
  y: number;
  rot: number;
  /** What it stands on or is inserted into. */
  on: string | null;
  settings: Record<string, number>;
  contents?: Contents;
  /** What its display shows: grams, °C, pH, burette mL, collected gas mL, distillate mL/s, plate °C. */
  reading?: { value: number | null; unit: string; text: string };
}

export interface Snapshot {
  scene: number;
  sceneName: string;
  t: number;
  objects: ObjectState[];
  tubes: { id: number; from: string; to: string }[];
  /** Steps that could not apply (their object was gone). */
  failed: { id: number; t: number; step: string }[];
}

/** Things worth knowing that are not mistakes: an overflow, an unbalanced equation. */
export type Warning = string;

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const hex = (rgb: readonly number[]) => '#' + rgb.map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, '0')).join('');
const HEAT_RANGE: Record<string, [number, number]> = { hotplate: [0, 350], mantle: [0, 450], bath: [15, 95] };

function kindOrThrow(kind: string): Kind {
  const k = KIND[kind] ?? KINDS.find((x) => x.name.toLowerCase() === kind.toLowerCase());
  if (!k) throw new LabError(`Unknown apparatus "${kind}".`, `Use one of: ${KINDS.map((x) => x.id).join(', ')}.`);
  return k;
}

function variantOrThrow(k: Kind, v: string | number | undefined): string {
  if (v === undefined) return k.variants[k.def].id;
  const s = String(v).replace(/\s*mL$/i, '');
  const hit = k.variants.find((x) => x.id === s || x.label === String(v));
  if (!hit) throw new LabError(`${k.id} has no size "${v}".`, `Sizes: ${k.variants.map((x) => x.id).join(', ')}.`);
  return hit.id;
}

/** One line of plain English for a step. */
export function describeStep(exp: Experiment, op: OpBody): string {
  const L = (id: number) => labels(exp).get(id) ?? `Object ${id}`;
  const R = (id: string) => REAGENT[id]?.name ?? id;
  switch (op.type) {
    case 'place':
      return op.on !== null ? `Place ${L(op.obj)} on ${L(op.on)}` : `Place ${L(op.obj)} at (${op.x}, ${op.y})`;
    case 'move':
      return op.on !== null ? `Move ${L(op.obj)} onto ${L(op.on)}` : `Move ${L(op.obj)} to (${op.x}, ${op.y})`;
    case 'rotate':
      return `Rotate ${L(op.obj)} to ${op.rot * 90} degrees`;
    case 'remove':
      return `Remove ${L(op.obj)}`;
    case 'set':
      return op.key === 'stir' ? `${op.value ? 'Start' : 'Stop'} stirring on ${L(op.obj)}` : `Set ${op.key} of ${L(op.obj)} to ${op.value}${{ heat: ' °C', valve: ' mL/s', spin: ' rpm', wavelength: ' nm' }[op.key] ?? ''}`;
    case 'tare':
      return `Tare ${L(op.obj)}`;
    case 'add':
      return `Add ${op.amount} ${REAGENT[op.reagent]?.unit ?? ''} ${R(op.reagent)} to ${L(op.obj)}`;
    case 'transfer':
      return op.mL < 0 ? `Pour all of ${L(op.from)} into ${L(op.to)}` : `Transfer ${op.mL} mL from ${L(op.from)} to ${L(op.to)}`;
    case 'empty':
      return `Empty ${L(op.obj)}`;
    case 'link':
      return `Connect a tube from ${L(op.a)} to ${L(op.b)}`;
    case 'unlink':
      return `Remove tube ${op.link}`;
  }
}

function holds(kind: string): string {
  const sl = slotOf(kind)!;
  if (kind === 'burette' || kind === 'filter') return 'a container under its tip';
  if (kind === 'condenser') return 'a container at its outlet';
  if (sl.only) return `one of: ${sl.only.join(', ')}`;
  return 'one container on top';
}

const READS: Record<string, string> = {
  balance: 'mass, g (analytical: 4 decimals)',
  thermometer: 'temperature, °C',
  phmeter: 'pH',
  condmeter: 'conductivity, mS/cm (shown in µS/cm below 1)',
  spectro: 'absorbance at the set wavelength, against its blank; spectrum() for a scan',
  turbidimeter: 'turbidity, NTU',
  polarimeter: 'optical rotation through 1 dm, degrees (cell must be full)',
  refractometer: 'refractive index nD',
  centrifuge: 'speed, rpm',
  bath: 'water temperature, °C',
};

/** What exists: apparatus with sizes, reagents, reaction species, substance presets, device settings. */
export function catalog() {
  return {
    apparatus: KINDS.map((k) => ({
      kind: k.id,
      name: k.name,
      role: k.role,
      sizes: k.variants.map((v) => ({ variant: v.id, label: v.label, ...(v.nominal ? { nominalML: v.nominal } : {}) })),
      defaultSize: k.variants[k.def].id,
      ...(slotOf(k.id) ? { holds: holds(k.id) } : {}),
      ...(k.cell ? { sampleCellML: k.cell } : {}),
      ...(READS[k.id] ? { reads: READS[k.id] } : {}),
    })),
    reagents: REAGENTS.map((r) => ({ id: r.id, name: r.name, label: r.label, group: r.group, unit: r.unit })),
    species: speciesList().map((s) => ({ id: s.sp, label: s.label, group: s.group, ...(s.name ? { name: s.name } : {}) })),
    substancePresets: PRESETS.map((p) => ({ key: p.key, ...p.make() })),
    settings: {
      hotplate: { heat: '°C, 0 is off, up to 350', stir: '0 or 1' },
      mantle: { heat: '°C, 0 is off, up to 450' },
      burette: { valve: 'mL/s, 0 to 2' },
      balance: { tare: 'use tare()' },
      bath: { heat: '°C, 15 to 95, 0 is off; heats and cools' },
      icebath: { note: 'holds 0 °C, no setting' },
      centrifuge: { spin: 'rpm, 0 to 6000' },
      spectro: { wavelength: `nm, ${WAVE_MIN} to ${WAVE_MAX}`, tare: 'use tare() with a blank in it' },
    },
    timeStepS: DT,
    maxSceneS: MAX_SCENE_S,
  };
}

export class Lab {
  private exp: Experiment;
  private timeline = new Timeline();
  private names = new Map<string, number>();
  private cur = { scene: 0, t: 0 };
  /** Notes about calls that worked but may not do what was meant. */
  readonly warnings: Warning[] = [];

  /** A new experiment with one empty scene, or a copy of the one given. */
  constructor(exp?: Experiment | unknown) {
    if (exp === undefined) {
      this.exp = newExperiment();
      this.exp.title = 'Untitled';
    } else {
      const checked = checkExperiment(JSON.parse(JSON.stringify(exp)));
      if (!checked) throw new LabError('Not an experiment file the app can open.');
      this.exp = checked;
    }
    applySubstances(this.exp.substances);
  }

  /** Read an experiment from JSON text (an exported file). */
  static fromJSON(text: string): Lab {
    return new Lab(JSON.parse(text));
  }

  /** The built-in tutorial with its steps done, to read or to build on. */
  static tutorial(): Lab {
    return new Lab(tutorialExperiment(true));
  }

  /** The experiment as the app saves it. Open it with "Open file" in the app. */
  toJSON(): Experiment {
    const out = checkExperiment(JSON.parse(JSON.stringify(this.exp)));
    if (!out) throw new LabError('The experiment did not pass its own check; this is a bug in the lab.');
    return out;
  }

  get experiment(): Readonly<Experiment> {
    return this.exp;
  }

  title(text: string): this {
    this.edit({ ...this.exp, title: text.slice(0, 80) });
    return this;
  }

  // ---- scenes and time ----

  /** Add a scene after the last one and work in it from t = 0. It starts where the scene before ended. */
  addScene(opts: { name?: string; length?: number; note?: string } = {}): this {
    const id = this.exp.nextId;
    const scene: Scene = { id, name: opts.name ?? `Scene ${this.exp.scenes.length + 1}`, length: 60, ops: [], ...(opts.note ? { note: opts.note } : {}) };
    if (opts.length !== undefined) scene.length = this.lengthOk(opts.length);
    this.edit({ ...this.exp, scenes: [...this.exp.scenes, scene], nextId: id + 1 });
    this.cur = { scene: this.exp.scenes.length - 1, t: 0 };
    return this;
  }

  /** Work in scene i (0-based) from t = 0. */
  scene(i: number): this {
    if (!Number.isInteger(i) || i < 0 || i >= this.exp.scenes.length) throw new LabError(`No scene ${i}.`, `There are ${this.exp.scenes.length} (0 to ${this.exp.scenes.length - 1}).`);
    this.cur = { scene: i, t: 0 };
    return this;
  }

  /** Change the current scene's name, length (s) or note. */
  sceneInfo(p: { name?: string; length?: number; note?: string }): this {
    this.editScene((s) => ({
      ...s,
      ...(p.name !== undefined ? { name: p.name.slice(0, 40) } : {}),
      ...(p.length !== undefined ? { length: this.lengthOk(p.length) } : {}),
      ...(p.note !== undefined ? { note: p.note.slice(0, 600) } : {}),
    }));
    return this;
  }

  /** Later calls happen at t seconds into the current scene (rounded to the 0.25 s step). */
  at(t: number): this {
    if (!(t >= 0) || t > MAX_SCENE_S) throw new LabError(`Time ${t} s is outside 0 to ${MAX_SCENE_S} s.`);
    this.cur.t = snapT(t);
    if (this.cur.t > this.sceneObj().length) this.sceneInfo({ length: Math.ceil(this.cur.t) });
    return this;
  }

  /** Move the time for later calls on by dt seconds. */
  wait(dt: number): this {
    return this.at(this.cur.t + dt);
  }

  get now(): { scene: number; t: number } {
    return { ...this.cur };
  }

  // ---- apparatus ----

  /** Put apparatus on the bench (or on a device, or a probe into a container). Returns its id. */
  place(kind: string, o: PlaceOptions = {}): number {
    const k = kindOrThrow(kind);
    const variant = variantOrThrow(k, o.variant);
    const rot = this.rotOk(o.rot ?? 0);
    const w = this.world();
    let x: number;
    let y: number;
    let on: number | null = null;
    if (o.on !== undefined) {
      const host = this.objAt(w, o.on);
      ({ x, y } = this.seat(w, host, k, variant, new Set()));
      on = host.id;
    } else if (o.x !== undefined || o.y !== undefined) {
      x = o.x ?? 0;
      y = o.y ?? 0;
      if (!benchFree(w, k.id, variant, rot, x, y, new Set())) throw new LabError(`No room for ${k.id} at (${x}, ${y}).`, 'Leave x and y out to take the nearest free spot.');
    } else ({ x, y } = this.freeSpot(w, k.id, variant, rot));
    const id = this.exp.nextId;
    this.push([{ type: 'place', obj: id, kind: k.id, variant, x, y, rot: k.role === 'probe' ? 0 : rot, on }], 1);
    if (o.as) this.alias(o.as, id);
    return id;
  }

  /** Move to a bench position, or onto a device (or a probe into another container). */
  move(ref: Ref, to: { x?: number; y?: number; on?: Ref }): this {
    const w = this.world();
    const ob = this.objAt(w, ref);
    const ignore = this.withChildren(w, ob.id);
    if (to.on !== undefined) {
      const host = this.objAt(w, to.on);
      const { x, y } = this.seat(w, host, KIND[ob.kind], ob.variant, ignore);
      this.push([{ type: 'move', obj: ob.id, x, y, on: host.id }]);
    } else {
      if (KIND[ob.kind].role === 'probe') throw new LabError('A probe on its own goes into a container.', 'Pass { on: container }.');
      const x = to.x ?? ob.x;
      const y = to.y ?? ob.y;
      if (!benchFree(w, ob.kind, ob.variant, ob.rot, x, y, ignore)) throw new LabError(`No room at (${x}, ${y}).`);
      this.push([{ type: 'move', obj: ob.id, x, y, on: null }]);
    }
    return this;
  }

  rotate(ref: Ref, rot: number): this {
    const w = this.world();
    const ob = this.objAt(w, ref);
    if (!variantOf(ob.kind, ob.variant).box) throw new LabError(`${this.nameOf(ob.id)} is round; only box devices turn.`);
    const r = this.rotOk(rot);
    if (!benchFree(w, ob.kind, ob.variant, r, ob.x, ob.y, this.withChildren(w, ob.id))) throw new LabError('It does not fit turned that way here.');
    this.push([{ type: 'rotate', obj: ob.id, rot: r }]);
    return this;
  }

  /** Take it off the bench. Things standing on it stay where they are; probes in it go with it. */
  remove(ref: Ref): this {
    const ob = this.objAt(this.world(), ref);
    this.push([{ type: 'remove', obj: ob.id }]);
    return this;
  }

  // ---- contents ----

  /** Add a reagent (id, name or label from the catalog, or a substance you made). Amount in its unit: g, mL or drops.
   *  A gas (gas:CO2) is bubbled through the contents: its amount is mL of gas at 25 °C. */
  add(ref: Ref, reagent: string, amount: number): this {
    const w = this.world();
    const ob = this.objAt(w, ref);
    if (!isContainer(ob.kind) || !ob.mix) throw new LabError(`${this.nameOf(ob.id)} does not hold chemicals.`);
    const r = this.reagentOrThrow(reagent);
    if (!(amount > 0) || amount >= 1e5) throw new LabError(`Amount ${amount} is not a positive number below 100000.`);
    const amt = r.unit === 'drops' ? Math.round(amount) : amount;
    if (r.unit === 'mL' && !r.gas) this.warnOverflow(ob, amt);
    this.push([{ type: 'add', obj: ob.id, reagent: r.id, amount: amt }]);
    return this;
  }

  /** Pour or pipette liquid from one vessel into another; "all" takes everything, loose solids too. */
  transfer(from: Ref, to: Ref, mL: number | 'all'): this {
    const w = this.world();
    const a = this.objAt(w, from);
    const b = this.objAt(w, to);
    if (a.id === b.id) throw new LabError('From and to are the same.');
    for (const o of [a, b]) if (!o.mix) throw new LabError(`${this.nameOf(o.id)} does not hold liquid.`);
    if (mL !== 'all' && !(mL > 0)) throw new LabError('mL must be positive, or "all".');
    const have = liquidML(a.mix!);
    if (have <= 0 && !(mL === 'all' && Object.keys(a.mix!.phases).length)) this.warn(`${this.nameOf(a.id)} is empty at ${this.cur.t} s; nothing moves.`);
    else this.warnOverflow(b, mL === 'all' ? have : Math.min(mL, have));
    this.push([{ type: 'transfer', from: a.id, to: b.id, mL: mL === 'all' ? -1 : mL }]);
    return this;
  }

  /** Throw the contents away (or let the gas out of a syringe). */
  empty(ref: Ref): this {
    const ob = this.objAt(this.world(), ref);
    if (!ob.mix && KIND[ob.kind].role !== 'syringe') throw new LabError(`${this.nameOf(ob.id)} has nothing to empty.`);
    this.push([{ type: 'empty', obj: ob.id }]);
    return this;
  }

  // ---- devices ----

  /** Hot plate, heating mantle or water bath set point, °C; 0 turns it off. A water bath also cools. */
  heat(ref: Ref, celsius: number): this {
    const ob = this.device(ref, 'hotplate');
    const range = HEAT_RANGE[ob.kind];
    if (!range) throw new LabError(`${this.nameOf(ob.id)} has no setting; an ice bath stays at 0 °C.`);
    if (!(celsius === 0 || (celsius >= range[0] && celsius <= range[1]))) throw new LabError(`Set ${this.nameOf(ob.id)} from ${range[0]} to ${range[1]} °C, or 0 for off.`);
    return this.setting(ob.id, 'heat', celsius);
  }

  /** Centrifuge speed, rpm (0 stops it; up to 6000). */
  spin(ref: Ref, rpm: number): this {
    const ob = this.device(ref, 'centrifuge');
    if (!(rpm >= 0 && rpm <= 6000)) throw new LabError('The centrifuge runs from 0 to 6000 rpm.');
    return this.setting(ob.id, 'spin', rpm);
  }

  /** Spectrophotometer wavelength, nm. */
  wavelength(ref: Ref, nm: number): this {
    const ob = this.objAt(this.world(), ref);
    if (ob.kind !== 'spectro') throw new LabError(`${this.nameOf(ob.id)} is not a spectrophotometer.`);
    if (!(nm >= WAVE_MIN && nm <= WAVE_MAX)) throw new LabError(`The wavelength goes from ${WAVE_MIN} to ${WAVE_MAX} nm.`);
    return this.setting(ob.id, 'wavelength', Math.round(nm));
  }

  /**
   * The absorbance spectrum of what is in a spectrophotometer (or of any container, through 1 cm),
   * at the current time unless given.
   */
  spectrum(ref: Ref, o: { scene?: number; t?: number; from?: number; to?: number; step?: number } = {}): { nm: number; A: number }[] {
    const scene = o.scene ?? this.cur.scene;
    const w = this.timeline.at(this.exp, scene, o.t ?? this.cur.t);
    const ob = w.objs[this.idOf(ref)];
    if (!ob) throw new LabError(`${this.nameOf(this.idOf(ref))} is not on the bench then.`);
    const s = ob.kind === 'spectro' ? sampleOf(w, ob) : ob.mix ? { mix: ob.mix, pathCm: 1 } : null;
    if (!s) throw new LabError(`There is no sample in ${this.nameOf(ob.id)}.`);
    const blank = ob.kind === 'spectro' ? (ob.set.tare ?? 0) : 0;
    return spectrum(s.mix, s.pathCm, o.from ?? 380, o.to ?? 780, o.step ?? 5).map((p) => ({ nm: p.nm, A: Math.round((p.A - blank) * 1e4) / 1e4 }));
  }

  /** Close a vessel with a rubber stopper, or open it. Closed, the gas it gives off stays in it (or goes
   *  on through a tube leading out); past maxAtm (2.5 unless given) the stopper is blown out. */
  stopper(ref: Ref, on = true, opts: { maxAtm?: number } = {}): this {
    const ob = this.objAt(this.world(), ref);
    if (!KIND[ob.kind].stoppable) throw new LabError(`${this.nameOf(ob.id)} takes no stopper.`, 'Beakers, flasks, test tubes and cylinders do.');
    if (opts.maxAtm !== undefined) {
      const [lo, hi] = POP_RANGE;
      if (!(opts.maxAtm >= lo && opts.maxAtm <= hi)) throw new LabError(`maxAtm is ${lo} to ${hi} atm.`);
      this.setting(ob.id, 'popAtm', opts.maxAtm);
    }
    return this.setting(ob.id, 'stopper', on ? 1 : 0);
  }

  stir(ref: Ref, on = true): this {
    const ob = this.device(ref, 'hotplate');
    if (ob.kind !== 'hotplate') throw new LabError('Only the hot plate stirrer stirs.');
    return this.setting(ob.id, 'stir', on ? 1 : 0);
  }

  /** Burette tap, mL/s (0 closes it). */
  valve(ref: Ref, mLps: number): this {
    const ob = this.device(ref, 'burette');
    if (!(mLps >= 0 && mLps <= 2)) throw new LabError('The valve goes from 0 to 2 mL/s.');
    return this.setting(ob.id, 'valve', mLps);
  }

  /** Zero a balance with what is on it now, or a spectrophotometer with the sample in it (a blank). */
  tare(ref: Ref): this {
    const ob = this.objAt(this.world(), ref);
    if (KIND[ob.kind].role !== 'balance' && ob.kind !== 'spectro') throw new LabError(`${this.nameOf(ob.id)} has no zero.`, 'Tare a balance or a spectrophotometer.');
    this.push([{ type: 'tare', obj: ob.id }]);
    return this;
  }

  /** A gas tube from a (where gas forms) to b (a vessel, gas syringe or condenser). Returns its id. */
  tube(from: Ref, to: Ref, as?: string): number {
    const w = this.world();
    const a = this.objAt(w, from);
    const b = this.objAt(w, to);
    if (a.id === b.id) throw new LabError('A tube needs two different objects.');
    const role = KIND[b.kind].role;
    if (!b.mix && role !== 'syringe' && role !== 'condenser') throw new LabError(`A tube cannot end at ${this.nameOf(b.id)}.`, 'End it at a vessel, a gas syringe or a condenser.');
    if (Object.values(w.links).some((l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id))) throw new LabError('These two are already connected.');
    const id = this.exp.nextId;
    this.push([{ type: 'link', link: id, a: a.id, b: b.id }], 1);
    if (as) this.alias(as, id);
    return id;
  }

  removeTube(ref: Ref): this {
    const id = typeof ref === 'number' ? ref : this.names.get(ref);
    if (id === undefined || !this.world().links[id]) throw new LabError(`No tube ${ref} at this time.`);
    this.push([{ type: 'unlink', link: id }]);
    return this;
  }

  // ---- your own substances ----

  /**
   * Define a molecular substance (dissolves without splitting into ions, or not at all). Give a preset key
   * ("Glucose", "Urea", "Glycerol", "Sulfur dioxide", "Naphthalene") or the values. state 'g' makes a gas:
   * added in mL, it bubbles through and what does not dissolve leaves. Returns the reagent id to add() it with.
   */
  substance(spec: string | SubstanceSpec): string {
    let base: Omit<CustomSubstance, 'id'>;
    if (typeof spec === 'string') {
      const p = PRESETS.find((x) => x.key.toLowerCase() === spec.toLowerCase());
      if (!p) throw new LabError(`No preset "${spec}".`, `Presets: ${PRESETS.map((x) => x.key).join(', ')}.`);
      base = p.make();
    } else {
      const fromFormula = spec.formula ? molarMass(spec.formula) : null;
      if (spec.formula && !fromFormula && spec.M === undefined) throw new LabError(`Cannot read the formula "${spec.formula}".`, 'Give M (g/mol) as well.');
      const M = spec.M ?? fromFormula;
      if (!M) throw new LabError('Give a formula or a molar mass M.');
      const state = spec.state ?? 's';
      base = { ...blankSubstance(), miscible: false, ...spec, M, state, formula: spec.formula ?? '' };
      if (state === 'g' && spec.rho === undefined) base.rho = gasRho(M);
      if (state === 'l' && spec.miscible === undefined && spec.solubility === undefined) base.miscible = true;
      if (spec.name.trim() === '') throw new LabError('A substance needs a name.');
    }
    if ((this.exp.substances ?? []).some((s) => s.name.toLowerCase() === base.name.toLowerCase())) throw new LabError(`There is already a substance named "${base.name}".`);
    const s: CustomSubstance = { ...base, id: freshSubstanceId(this.exp) };
    if (!substanceOk(s)) throw new LabError('Those values cannot be simulated.', 'M and rho must be positive, solubility null or 0 or more (g per 100 g water).');
    this.setSubstances([...(this.exp.substances ?? []), s]);
    return reagentId(s.id);
  }

  /** Change values of a substance you made. Steps that add it keep working. */
  editSubstance(nameOrId: string, patch: Partial<Omit<CustomSubstance, 'id'>>): this {
    const s = this.substanceOrThrow(nameOrId);
    const next = { ...s, ...patch, id: s.id };
    if (patch.formula && patch.M === undefined) next.M = molarMass(patch.formula) ?? s.M;
    if (!substanceOk(next)) throw new LabError('Those values cannot be simulated.');
    this.setSubstances((this.exp.substances ?? []).map((x) => (x.id === s.id ? next : x)));
    return this;
  }

  removeSubstance(nameOrId: string): this {
    const s = this.substanceOrThrow(nameOrId);
    const uses = this.exp.scenes.reduce((n, sc) => n + sc.ops.filter((o) => o.type === 'add' && o.reagent === reagentId(s.id)).length, 0);
    if (uses) this.warn(`${uses} add steps used ${s.name}; they will now fail.`);
    this.setSubstances((this.exp.substances ?? []).filter((x) => x.id !== s.id));
    return this;
  }

  get substances(): readonly CustomSubstance[] {
    return this.exp.substances ?? [];
  }

  // ---- reactions ----

  /**
   * Write a reaction. Species are catalog ids or labels: "Ag+", "Cu2+", "H2O", "OH-", "ph:AgCl" or "AgCl(s)",
   * "g:O2" or "O2(g)", your substances by name ("Glucose", "Glucose(s)"). Returns its id and a balance check.
   */
  reaction(spec: ReactionSpec): { id: number; balanced: boolean; massOffG: number; chargeOff: number; dH: number } {
    let left = spec.left;
    let right = spec.right;
    if (spec.equation) [left, right] = this.parseEquation(spec.equation);
    if (!left?.length || !right?.length) throw new LabError('A reaction needs reactants and products.', 'Pass equation: "A + B -> C" or left and right.');
    left = left.map((t) => ({ ...t, sp: this.speciesOrThrow(t.sp) }));
    right = right.map((t) => ({ ...t, sp: this.speciesOrThrow(t.sp) }));
    if (left.some((t) => kindOf(t.sp) === 'gas')) throw new LabError('Gases can only be products.');
    for (const t of [...left, ...right]) if (!(t.n > 0 && t.n <= 100)) throw new LabError(`Coefficient ${t.n} must be above 0 and at most 100.`);
    const list = this.exp.reactions ?? [];
    const id = Math.max(this.exp.nextId - 1, ...list.map((r) => r.id)) + 1;
    const r: CustomReaction = { id, name: (spec.name ?? `Reaction ${list.length + 1}`).slice(0, 80), on: spec.on ?? true, left, right, k: spec.k ?? 1, Ea: spec.Ea ?? 50, ...(spec.dG !== undefined ? { dG: spec.dG } : {}) };
    if (!(r.k >= 0) || !(r.Ea >= 0 && r.Ea <= 500)) throw new LabError('k must be 0 or more and Ea from 0 to 500 kJ/mol.');
    if (r.dG !== undefined && !(Math.abs(r.dG) <= 2000)) throw new LabError('dG must be a number from -2000 to 2000 kJ/mol.');
    for (const t of left) if (t.o !== undefined && !(t.o >= 0 && t.o <= 10)) throw new LabError(`Order ${t.o} must be from 0 to 10.`);
    if (r.on && !reactionReady(r)) throw new LabError('This reaction cannot run.', 'Check the species and that k is above 0.');
    this.edit({ ...this.exp, reactions: [...list, r], nextId: Math.max(this.exp.nextId, id + 1) });
    const b = balance(r);
    if (!b.mass || !b.charge) this.warn(`${r.name} is not balanced (mass off ${b.dm.toFixed(2)} g/mol, charge off ${b.dq}).`);
    return { id, balanced: b.mass && b.charge, massOffG: r3(b.dm), chargeOff: b.dq, dH: r3(deltaH(r)) };
  }

  /** Turn a reaction on or off, or change its rate. */
  editReaction(nameOrId: string | number, patch: Partial<Pick<CustomReaction, 'on' | 'k' | 'Ea' | 'name' | 'dG'>>): this {
    const r = this.reactionOrThrow(nameOrId);
    this.edit({ ...this.exp, reactions: (this.exp.reactions ?? []).map((x) => (x.id === r.id ? { ...x, ...patch } : x)) });
    return this;
  }

  removeReaction(nameOrId: string | number): this {
    const r = this.reactionOrThrow(nameOrId);
    const rest = (this.exp.reactions ?? []).filter((x) => x.id !== r.id);
    const { reactions: _r, ...exp } = this.exp;
    void _r;
    this.edit(rest.length ? { ...exp, reactions: rest } : exp);
    return this;
  }

  get reactions(): readonly CustomReaction[] {
    return this.exp.reactions ?? [];
  }

  // ---- reading the results ----

  /** Everything on the bench at a time (default: the current scene and time). */
  snapshot(when: { scene?: number; t?: number } = {}): Snapshot {
    const scene = when.scene ?? this.cur.scene;
    const sc = this.exp.scenes[scene];
    if (!sc) throw new LabError(`No scene ${scene}.`);
    const t = snapT(Math.max(0, Math.min(sc.length, when.t ?? this.cur.t)));
    const w = this.timeline.at(this.exp, scene, t);
    const byId = new Map(sc.ops.map((o) => [o.id, o]));
    return {
      scene,
      sceneName: sc.name,
      t,
      objects: Object.values(w.objs).map((o) => this.stateOf(w, o)),
      tubes: Object.values(w.links).map((l) => ({ id: l.id, from: this.nameOf(l.a), to: this.nameOf(l.b) })),
      failed: w.failed.map((id) => {
        const op = byId.get(id);
        return { id, t: op?.t ?? 0, step: op ? describeStep(this.exp, op) : '' };
      }),
    };
  }

  /** One object at a time (default: the current scene and time). */
  read(ref: Ref, when: { scene?: number; t?: number } = {}): ObjectState {
    const snap = this.snapshot(when);
    const id = this.idOf(ref);
    const o = snap.objects.find((x) => x.id === id);
    if (!o) throw new LabError(`${this.nameOf(id)} is not on the bench at ${snap.t} s of scene ${snap.scene}.`);
    return o;
  }

  /** The end of a scene (default: the last one). */
  end(scene = this.exp.scenes.length - 1): Snapshot {
    return this.snapshot({ scene, t: this.exp.scenes[scene]?.length ?? 0 });
  }

  /**
   * A quantity over time: "pH", "tempC", "volumeML", "massG", "reading", a dissolved species (mol/L)
   * or an undissolved phase (g). Samples every `every` seconds from `from` to `to`.
   */
  series(ref: Ref, quantity: string, o: { scene?: number; from?: number; to?: number; every?: number } = {}): { t: number; value: number | null }[] {
    const scene = o.scene ?? this.cur.scene;
    const sc = this.exp.scenes[scene];
    if (!sc) throw new LabError(`No scene ${scene}.`);
    const from = Math.max(0, o.from ?? 0);
    const to = Math.min(sc.length, o.to ?? sc.length);
    const every = Math.max(DT, o.every ?? 1);
    if ((to - from) / every > 20000) throw new LabError('That is more than 20000 samples.', 'Raise every.');
    const id = this.idOf(ref);
    const out: { t: number; value: number | null }[] = [];
    for (let t = from; t <= to + 1e-9; t += every) {
      const w = this.timeline.at(this.exp, scene, t);
      const ob = w.objs[id];
      out.push({ t: snapT(t), value: ob ? measure(this.stateOf(w, ob), quantity) : null });
    }
    return out;
  }

  /** The steps of a scene in time order, in plain English. */
  steps(scene = this.cur.scene): { id: number; t: number; step: string; op: OpBody }[] {
    const sc = this.exp.scenes[scene];
    if (!sc) throw new LabError(`No scene ${scene}.`);
    return sc.ops.map((op) => {
      const { id, t, ...body } = op;
      return { id, t, step: describeStep(this.exp, body as OpBody), op: body as OpBody };
    });
  }

  /** Every object placed so far, with the names it can be referred to by. */
  objects(): { id: number; name: string; alias?: string; kind: string }[] {
    const ls = labels(this.exp);
    const alias = new Map([...this.names].map(([k, v]) => [v, k]));
    const out: { id: number; name: string; alias?: string; kind: string }[] = [];
    for (const sc of this.exp.scenes)
      for (const op of sc.ops) if (op.type === 'place' && !out.some((x) => x.id === op.obj)) out.push({ id: op.obj, name: ls.get(op.obj) ?? '', kind: op.kind, ...(alias.has(op.obj) ? { alias: alias.get(op.obj) } : {}) });
    return out;
  }

  // ---- internals ----

  private edit(exp: Experiment) {
    this.exp = exp;
    applySubstances(exp.substances);
  }

  private sceneObj() {
    return this.exp.scenes[this.cur.scene];
  }

  private editScene(f: (s: Scene) => Scene) {
    this.edit({ ...this.exp, scenes: this.exp.scenes.map((s, i) => (i === this.cur.scene ? f(s) : s)) });
  }

  private lengthOk(s: number): number {
    if (!(s >= 1 && s <= MAX_SCENE_S)) throw new LabError(`Scene length must be 1 to ${MAX_SCENE_S} s.`);
    return s;
  }

  private rotOk(r: number): Rot {
    if (![0, 1, 2, 3].includes(r)) throw new LabError('rot is a number of quarter turns: 0, 1, 2 or 3.');
    return r as Rot;
  }

  /** Add steps at the current time. `reserve` ids beyond the steps' own (for a new object or tube). */
  private push(bodies: OpBody[], reserve = 0) {
    let nextId = this.exp.nextId + reserve;
    const t = this.cur.t;
    const sc = this.sceneObj();
    const ops = [...sc.ops];
    for (const b of bodies) {
      // after the last step at or before t, so steps at the same time keep the order they were made in
      let i = ops.length;
      while (i > 0 && ops[i - 1].t > t) i--;
      ops.splice(i, 0, { ...b, id: nextId++, t });
    }
    if (ops.some((o) => o.t > t)) this.warn(`A step at ${t} s was put before later steps of scene ${this.cur.scene}; check snapshot().failed.`);
    this.edit({ ...this.exp, nextId, scenes: this.exp.scenes.map((s, i) => (i === this.cur.scene ? { ...s, ops } : s)) });
  }

  private setting(id: number, key: string, value: number): this {
    this.push([{ type: 'set', obj: id, key, value }]);
    return this;
  }

  private setSubstances(list: CustomSubstance[]) {
    const { substances: _s, ...rest } = this.exp;
    void _s;
    this.edit(list.length ? { ...rest, substances: list } : rest);
  }

  private warn(w: Warning) {
    this.warnings.push(w);
  }

  private warnOverflow(o: Obj, addML: number) {
    const v = variantOf(o.kind, o.variant);
    const cap = v.nominal ? v.nominal * 1.1 : 0;
    if (cap && o.mix && liquidML(o.mix) + addML > cap) this.warn(`${this.nameOf(o.id)} (${v.label}) may overflow at ${this.cur.t} s.`);
  }

  private world(): World {
    return this.timeline.at(this.exp, this.cur.scene, this.cur.t);
  }

  private alias(name: string, id: number) {
    if (this.names.has(name)) throw new LabError(`The name "${name}" is taken.`);
    this.names.set(name, id);
  }

  private idOf(ref: Ref): number {
    if (typeof ref === 'number') return ref;
    const a = this.names.get(ref);
    if (a !== undefined) return a;
    const want = ref.trim().toLowerCase();
    for (const [id, label] of labels(this.exp)) if (label.toLowerCase() === want) return id;
    throw new LabError(`Nothing is called "${ref}".`, `Known: ${this.objects().map((o) => o.alias ?? o.name).join(', ') || 'nothing yet'}.`);
  }

  private nameOf(id: number): string {
    return labels(this.exp).get(id) ?? `Object ${id}`;
  }

  private objAt(w: World, ref: Ref): Obj {
    const id = this.idOf(ref);
    const o = w.objs[id];
    if (!o) throw new LabError(`${this.nameOf(id)} is not on the bench at ${this.cur.t} s of scene ${this.cur.scene}.`);
    return o;
  }

  private device(ref: Ref, role: Role): Obj {
    const o = this.objAt(this.world(), ref);
    if (KIND[o.kind].role !== role) throw new LabError(`${this.nameOf(o.id)} is not a ${role === 'hotplate' ? 'hot plate or heating mantle' : role}.`);
    return o;
  }

  private withChildren(w: World, id: number): Set<number> {
    const s = new Set<number>([id]);
    const add = (p: number) => {
      for (const o of Object.values(w.objs))
        if (o.on === p && !s.has(o.id)) {
          s.add(o.id);
          add(o.id);
        }
    };
    add(id);
    return s;
  }

  /** Where `k` goes when stood on or put into `host`, after checking it may. */
  private seat(w: World, host: Obj, k: Kind, variant: string, ignore: Set<number>): { x: number; y: number } {
    if (k.role === 'probe') {
      if (!accepts(w, host, k.id, variant, ignore)) throw new LabError(`${k.name} cannot go into ${this.nameOf(host.id)}.`, 'A probe goes into a container, one of each kind per container.');
      return { x: host.x, y: host.y };
    }
    if (k.role !== 'container') throw new LabError(`${k.name} stands on the bench only.`);
    const sl0 = slotOf(host.kind);
    if (!sl0) throw new LabError(`${this.nameOf(host.id)} does not hold anything.`, 'Containers go on a balance, hot plate, mantle, bath, under a burette or filter, at a condenser outlet, in a centrifuge, spectrophotometer or turbidimeter.');
    if (sl0.only && !sl0.only.includes(k.id)) throw new LabError(`${this.nameOf(host.id)} takes only: ${sl0.only.join(', ')}.`);
    if (!accepts(w, host, k.id, variant, ignore)) throw new LabError(`${k.name} ${variant} does not fit on ${this.nameOf(host.id)}.`, 'It may be taken, stacked itself, or the vessel too wide.');
    const sl = slotOf(host.kind)!;
    const r = rotateOffset(sl.dx, sl.dy, host.rot);
    return { x: host.x + r.dx, y: host.y + r.dy };
  }

  private freeSpot(w: World, kind: string, variant: string, rot: number): { x: number; y: number } {
    const f = footprint(kind, variant, rot);
    const gap = 0.5;
    const size = f.r !== undefined ? f.r * 2 : Math.max(f.w ?? 1, f.d ?? 1);
    const step = Math.max(0.5, Math.ceil((size + gap) * 2) / 2);
    const cands: [number, number][] = [];
    for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) cands.push([i * step, j * step]);
    cands.sort((a, b) => Math.hypot(a[0], a[1] * 1.6) - Math.hypot(b[0], b[1] * 1.6));
    for (const [x, y] of cands) if (benchFree(w, kind, variant, rot, x, y, new Set()) && this.roomy(w, kind, variant, rot, x, y)) return { x, y };
    throw new LabError('The bench is full.');
  }

  /** Free with a little space around, so automatic places do not touch. */
  private roomy(w: World, kind: string, variant: string, rot: number, x: number, y: number): boolean {
    return [-0.25, 0.25].every((d) => benchFree(w, kind, variant, rot, x + d, y, new Set()) && benchFree(w, kind, variant, rot, x, y + d, new Set()));
  }

  private reagentOrThrow(name: string): Reagent {
    const sub = (this.exp.substances ?? []).find((s) => s.name.toLowerCase() === name.toLowerCase());
    const id = sub ? reagentId(sub.id) : name;
    const r = REAGENT[id] ?? REAGENTS.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.label.toLowerCase() === name.toLowerCase());
    if (!r) throw new LabError(`Unknown reagent "${name}".`, 'See catalog().reagents for ids, or make one with substance().');
    return r;
  }

  private substanceOrThrow(nameOrId: string): CustomSubstance {
    const s = (this.exp.substances ?? []).find((x) => x.name.toLowerCase() === nameOrId.toLowerCase() || reagentId(x.id) === nameOrId);
    if (!s) throw new LabError(`No substance "${nameOrId}".`, `Made so far: ${(this.exp.substances ?? []).map((x) => x.name).join(', ') || 'none'}.`);
    return s;
  }

  private reactionOrThrow(nameOrId: string | number): CustomReaction {
    const r = (this.exp.reactions ?? []).find((x) => x.id === nameOrId || x.name.toLowerCase() === String(nameOrId).toLowerCase());
    if (!r) throw new LabError(`No reaction "${nameOrId}".`);
    return r;
  }

  private parseEquation(eq: string): [Term[], Term[]] {
    const sides = eq.split(/\s*(?:->|→|=)\s*/);
    if (sides.length !== 2) throw new LabError(`Cannot read "${eq}".`, 'Write it as "A + 2 B -> C", with spaces around + and ->.');
    const side = (s: string) =>
      s.split(/\s+\+\s+/).map((part) => {
        const m = /^(\d*\.?\d+)\s+(.+)$/.exec(part.trim());
        return m ? { sp: m[2].trim(), n: +m[1] } : { sp: part.trim(), n: 1 };
      });
    return [side(sides[0]), side(sides[1])];
  }

  /** A species id from an id, a label, a label with (aq)/(s)/(l)/(g), or a substance name. */
  private speciesOrThrow(token: string): string {
    const list = speciesList();
    if (list.some((x) => x.sp === token)) return token;
    const m = /^(.*?)\((aq|s|l|g)\)$/.exec(token);
    const base = m ? m[1] : token;
    const want = m?.[2];
    const groupOk = (g: string, sp: string) =>
      !want ||
      (want === 'aq' && (g === 'Dissolved' || (g === 'My substances' && !sp.startsWith('ph:') && !sp.startsWith('g:')))) ||
      ((want === 's' || want === 'l') && sp.startsWith('ph:') && PHASES[sp.slice(3)]?.state === want) ||
      (want === 'g' && sp.startsWith('g:'));
    const lc = base.toLowerCase();
    let hits = list.filter((x) => (x.label === base || x.label === token) && groupOk(x.group, x.sp));
    if (!hits.length) hits = list.filter((x) => (x.name?.toLowerCase() === lc || x.label.toLowerCase() === lc) && groupOk(x.group, x.sp));
    // a substance name alone means it dissolved
    if (hits.length > 1 && !want) {
      const dissolved = hits.filter((x) => !x.sp.startsWith('ph:') && !x.sp.startsWith('g:'));
      if (dissolved.length === 1) hits = dissolved;
    }
    if (hits.length === 1) return hits[0].sp;
    if (!hits.length) throw new LabError(`Unknown species "${token}".`, 'See catalog().species; solids are ph:<id>, gases g:<id>.');
    throw new LabError(`"${token}" could mean ${hits.map((x) => x.sp).join(' or ')}.`, 'Use the id, or add (aq), (s), (l) or (g).');
  }

  private stateOf(w: World, o: Obj): ObjectState {
    const k = KIND[o.kind];
    const s: ObjectState = {
      id: o.id,
      name: this.nameOf(o.id),
      kind: o.kind,
      variant: o.variant,
      role: k.role,
      x: r3(o.x),
      y: r3(o.y),
      rot: o.rot,
      on: o.on !== null ? this.nameOf(o.on) : null,
      settings: { ...o.set },
    };
    if (o.mix) s.contents = contentsOf(w, o);
    const reading = readingOf(w, o);
    if (reading) s.reading = reading;
    return s;
  }
}

function contentsOf(w: World, o: Obj): Contents {
  const m = o.mix!;
  const mL = liquidML(m);
  const sp = mL > 0.05 ? speciate(m) : null;
  const col = liquidColor(m, sp);
  return {
    volumeML: r3(mL),
    massG: r3(massG(m)),
    tempC: Math.round((m.T - 273.15) * 100) / 100,
    pH: sp ? Math.round(Math.max(-1, Math.min(15, sp.pH)) * 1000) / 1000 : null,
    boiling: m.boiling,
    spilledML: r3(m.spilled),
    colour: hex(col.rgb),
    waterML: r3((m.water * M_WATER) / 0.997),
    dissolved: sp
      ? Object.entries(sp.c)
          .filter(([k, c]) => c > 1e-7 && k !== 'H2O')
          .sort((a, b) => b[1] - a[1])
          .map(([k, c]) => ({ species: k, name: COMPONENTS[k]?.label ? (PHASES[k + ':p']?.name ?? GASES[k]?.name ?? k) : k, M: Number(c.toPrecision(4)) }))
      : [],
    undissolved: Object.entries(m.phases)
      .map(([id, p]) => ({ phase: id, name: PHASES[id]?.name ?? id, formula: PHASES[id]?.formula ?? id, g: Number((p.n * (PHASES[id]?.M ?? 0)).toPrecision(4)) }))
      .filter((p) => p.g >= 1e-5),
    gasReleasedML: Object.fromEntries(Object.entries(m.gasTotal).filter(([, n]) => n > 1e-7).map(([g, n]) => [g, r3(n * MOLAR_GAS_ML)])),
    ...(shut(w, o) && {
      gasInsideML: Object.fromEntries(Object.entries(o.head ?? {}).map(([g, n]) => [g, r3(n * MOLAR_GAS_ML)])),
      pressureAtm: r3(pressureAtm(w, o)),
    }),
    ...(o.popped !== undefined && { stopperPoppedAt: o.popped }),
  };
}

function readingOf(w: World, o: Obj): ObjectState['reading'] | undefined {
  const ins = instrumentReading(w, o);
  if (ins) return ins;
  switch (KIND[o.kind].role) {
    case 'balance': {
      const d = balanceDecimals(o);
      const g = Math.round(balanceReading(w, o) * 10 ** d) / 10 ** d;
      return { value: g, unit: 'g', text: balanceText(w, o) };
    }
    case 'centrifuge':
      return { value: o.set.spin ?? 0, unit: 'rpm', text: `${o.set.spin ?? 0} rpm` };
    case 'probe': {
      const text = probeReading(w, o);
      const v = parseFloat(text.replace(/^pH\s*/, ''));
      return { value: Number.isFinite(v) ? v : null, unit: o.kind === 'thermometer' ? '°C' : 'pH', text };
    }
    case 'burette': {
      const v = Math.round(buretteReading(o) * 100) / 100;
      return { value: v, unit: 'mL', text: v.toFixed(2) + ' mL' };
    }
    case 'syringe': {
      const by = Object.entries(o.gasBy ?? {}).filter(([, v]) => v >= 0.05);
      return { value: r3(o.gasML), unit: 'mL', text: o.gasML.toFixed(1) + ' mL' + (by.length ? ' (' + by.map(([g, v]) => `${g} ${v.toFixed(1)}`).join(', ') + ')' : '') };
    }
    case 'condenser':
      return { value: r3(o.flow), unit: 'mL/s', text: o.flow.toFixed(3) + ' mL/s' };
    case 'hotplate': {
      const c = Math.round((o.plateT - 273.15) * 10) / 10;
      return { value: c, unit: '°C', text: c.toFixed(1) + ' °C' };
    }
    default:
      return undefined;
  }
}

/** A number from an object's state, for series(). */
export function measure(s: ObjectState, q: string): number | null {
  const c = s.contents;
  switch (q) {
    case 'pH':
      return c ? c.pH : s.kind === 'phmeter' ? (s.reading?.value ?? null) : null;
    case 'tempC':
      return c ? c.tempC : s.kind === 'thermometer' ? (s.reading?.value ?? null) : null;
    case 'volumeML':
      return c?.volumeML ?? null;
    case 'massG':
      return c?.massG ?? null;
    case 'reading':
      return s.reading?.value ?? null;
  }
  if (!c) return null;
  const lc = q.toLowerCase();
  const d = c.dissolved.find((x) => x.species === q || x.name.toLowerCase() === lc);
  if (d) return d.M;
  const p = c.undissolved.find((x) => x.phase === q || x.phase === q.replace(/^ph:/, '') || x.formula === q || x.name.toLowerCase() === lc);
  if (p) return p.g;
  const g = c.gasReleasedML[q.replace(/^g:/, '')];
  return g ?? 0;
}
