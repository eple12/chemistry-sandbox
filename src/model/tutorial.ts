// The tutorial experiment: one bench, a scene for each part of the app. Every scene starts empty and lists
// what to build and when; the user builds it and each step ticks off as it is done. Each scene picks up
// where the last one ended. The steps written out (solved) are the answer, used by the tests and the API.
import type { Experiment, Scene, Task, TaskCheck } from '../sim/timeline';
import { t } from '../i18n';
import type { Op, OpBody } from '../sim/world';

export function tutorialExperiment(solved = false): Experiment {
  let id = 100;
  const at = (t: number, b: OpBody): Op => ({ ...b, id: id++, t });
  /** Something to try, any time. */
  const task = (text: string, check: TaskCheck): Task => ({ text: t(text), check });
  /** A step to build, at a time in the scene. */
  const step = (when: number, text: string, check: TaskCheck): Task => ({ text: t(text), check, at: when });
  const scene = (name: string, length: number, note: string, steps: Task[], tries: Task[], ops: Op[]): Scene => ({
    id: id++,
    name: t(name),
    length,
    note: t(note),
    tasks: [...steps, ...tries],
    ops: solved ? ops : [],
  });

  // objects (ids are fixed so later scenes can name them)
  const BAL = 1;
  const BEAKER = 2;
  const PLATE = 3;
  const THERMO = 4;
  const PH = 5;
  const STOCK = 6;
  const PIPETTE = 7;
  const BURETTE = 8;
  const FLASK = 9;
  const GEN = 10;
  const LIME = 11;
  const MANTLE = 13;
  const RB = 14;
  const COND = 15;
  const RECV = 16;
  const TUBE = 18;
  const DROPPER = 19;
  const FUNNEL = 20;
  const FILTRATE = 21;
  const PLATE2 = 22;
  const DISH = 23;
  const CENT = 24;
  const CTUBE = 25;
  const CYL = 26;
  const VOL = 27;
  const SPEC = 28;
  const CUV = 29;
  const TURB = 30;
  const TCUV = 31;
  const ANBAL = 32;
  const SUGAR = 33;
  const POL = 34;
  const REF = 35;
  const CAL = 36;
  const CTHERMO = 37;
  const SALTB = 38;
  const CONDM = 39;
  const WBATH = 40;
  const WARM = 41;
  const WTHERMO = 42;
  const IBATH = 43;
  const COLD = 44;
  const ITHERMO = 45;
  const GEN2 = 46;
  const SYR = 47;
  // tubes between vessels
  const L_LIME = 12;
  const L_DISTIL = 17;
  const L_SYR = 48;
  const SHUT = 49;

  const scenes: Scene[] = [
    scene(
      'Weigh',
      40,
      'Each step has a time: tap it to move there, then do the step. Apparatus goes on the bench and chemicals into vessels, from the Apparatus and Chemicals lists. Play to watch it run.',
      [
        step(0, 'Put an electronic balance on the bench', { op: 'place', kind: 'balance' }),
        step(1, 'Put a 250 mL beaker on the balance', { op: 'place', kind: 'beaker', to: 'balance' }),
        step(3, 'Tare the balance', { op: 'tare', kind: 'balance' }),
        step(6, 'Add 2.5 g copper(II) sulfate pentahydrate to the beaker', { op: 'add', reagent: 's:CuSO4.5H2O', amount: 2.5 }),
        step(10, 'Add 50 mL water', { op: 'add', reagent: 'water', amount: 50 }),
      ],
      [
        task('Play the scene', { did: 'play' }),
        task('Drag the timeline back', { did: 'scrub' }),
      ],
      [
        at(0, { type: 'place', obj: BAL, kind: 'balance', variant: 'std', x: 0, y: 0, rot: 0, on: null }),
        at(1, { type: 'place', obj: BEAKER, kind: 'beaker', variant: '250', x: 0, y: -0.3, rot: 0, on: BAL }),
        at(3, { type: 'tare', obj: BAL }),
        at(6, { type: 'add', obj: BEAKER, reagent: 's:CuSO4.5H2O', amount: 2.5 }),
        at(10, { type: 'add', obj: BEAKER, reagent: 'water', amount: 50 }),
      ],
    ),
    scene(
      'Arrange',
      30,
      'Select an object for its buttons: rotate, duplicate, remove. In its panel, type a new name, and Name on bench shows it. Undo takes back any change.',
      [],
      [
        task('Zoom the bench in or out', { did: 'zoom' }),
        task('Rotate a device, like the balance', { did: 'rotate' }),
        task('Duplicate an object', { did: 'duplicate' }),
        task('Remove the copy', { did: 'remove' }),
        task('Undo a change', { did: 'undo' }),
        task('Redo it', { did: 'redo' }),
        task('Rename an object', { did: 'rename' }),
        task('Show its name on the bench', { did: 'nametag' }),
      ],
      [],
    ),
    scene(
      'Heat and stir',
      120,
      'Drop a vessel on the hot plate, then select the plate to set Heat and Stir. A thermometer dropped into the liquid shows its temperature.',
      [
        step(0, 'Put a hot plate on the bench', { op: 'place', kind: 'hotplate' }),
        step(2, 'Move the beaker onto the hot plate', { op: 'move', kind: 'beaker', to: 'hotplate' }),
        step(4, 'Put a thermometer in the beaker', { op: 'place', kind: 'thermometer', to: 'beaker' }),
        step(6, 'Set the plate\'s Heat to 70 °C', { op: 'set', kind: 'hotplate', key: 'heat', value: 70 }),
        step(6, 'Switch Stir on', { op: 'set', kind: 'hotplate', key: 'stir', value: 1 }),
      ],
      [task('Change the playback speed', { did: 'speed' })],
      [
        at(0, { type: 'place', obj: PLATE, kind: 'hotplate', variant: 'std', x: 8, y: 0, rot: 0, on: null }),
        at(2, { type: 'move', obj: BEAKER, x: 8, y: -0.35, on: PLATE }),
        at(4, { type: 'place', obj: THERMO, kind: 'thermometer', variant: 'std', x: 8, y: -0.35, rot: 0, on: BEAKER }),
        at(6, { type: 'set', obj: PLATE, key: 'heat', value: 70 }),
        at(6, { type: 'set', obj: PLATE, key: 'stir', value: 1 }),
      ],
    ),
    scene(
      'Pipette',
      60,
      'Drag a pipette or dropper onto a vessel to fill it, then onto another to empty it. Sodium hydroxide turns the blue solution into a blue solid. Select the beaker to see its pH, ions and solids.',
      [
        step(0, 'Switch the plate\'s Heat off', { op: 'set', kind: 'hotplate', key: 'heat', value: 0 }),
        step(0, 'Put a pH meter in the beaker', { op: 'place', kind: 'phmeter', to: 'beaker' }),
        step(1, 'Put a 100 mL beaker on the bench', { op: 'place', kind: 'beaker', variant: '100' }),
        step(2, 'Add 40 mL 1 M sodium hydroxide to it', { op: 'add', reagent: 'NaOH-1', amount: 40 }),
        step(3, 'Put a 10 mL pipette on the bench', { op: 'place', kind: 'pipette' }),
        step(3, 'Put a dropper on the bench', { op: 'place', kind: 'dropper' }),
        step(6, 'Fill the pipette from the sodium hydroxide', { op: 'transfer', to: 'pipette' }),
        step(10, 'Empty it into the copper sulfate', { op: 'transfer', kind: 'pipette', to: 'beaker' }),
        step(16, 'Fill the pipette again', { op: 'transfer', to: 'pipette' }),
        step(20, 'Empty it into the copper sulfate again', { op: 'transfer', kind: 'pipette', to: 'beaker' }),
        step(26, 'Fill the dropper from the sodium hydroxide', { op: 'transfer', to: 'dropper' }),
        step(30, 'Add 2 drops to the copper sulfate', { op: 'transfer', kind: 'dropper', to: 'beaker' }),
      ],
      [task('Pour one vessel into another: drag it onto the other', { op: 'transfer', role: 'container' })],
      [
        at(0, { type: 'set', obj: PLATE, key: 'heat', value: 0 }),
        at(0, { type: 'place', obj: PH, kind: 'phmeter', variant: 'std', x: 8, y: -0.35, rot: 0, on: BEAKER }),
        at(1, { type: 'place', obj: STOCK, kind: 'beaker', variant: '100', x: 13, y: -2, rot: 0, on: null }),
        at(2, { type: 'add', obj: STOCK, reagent: 'NaOH-1', amount: 40 }),
        at(3, { type: 'place', obj: PIPETTE, kind: 'pipette', variant: '10', x: 13, y: 1.5, rot: 0, on: null }),
        at(3, { type: 'place', obj: DROPPER, kind: 'dropper', variant: '3', x: 15, y: 1.5, rot: 0, on: null }),
        at(6, { type: 'transfer', from: STOCK, to: PIPETTE, mL: 10 }),
        at(10, { type: 'transfer', from: PIPETTE, to: BEAKER, mL: -1 }),
        at(16, { type: 'transfer', from: STOCK, to: PIPETTE, mL: 10 }),
        at(20, { type: 'transfer', from: PIPETTE, to: BEAKER, mL: -1 }),
        at(26, { type: 'transfer', from: STOCK, to: DROPPER, mL: 1 }),
        at(30, { type: 'transfer', from: DROPPER, to: BEAKER, mL: 0.1 }),
      ],
    ),
    scene(
      'Bake it black',
      240,
      'Strong heat turns copper(II) hydroxide into black copper(II) oxide. The Scene panel lists this scene\'s steps: tap one to jump to it. Zoom the timeline in for long scenes.',
      [
        step(0, 'Set the plate\'s Heat to 200 °C', { op: 'set', kind: 'hotplate', key: 'heat', value: 200 }),
        step(200, 'Switch the Heat off', { op: 'set', kind: 'hotplate', key: 'heat', value: 0 }),
      ],
      [
        task('Jump to a step from the list', { did: 'step' }),
        task('Zoom the timeline in', { did: 'tlzoom' }),
      ],
      [
        at(0, { type: 'set', obj: PLATE, key: 'heat', value: 200 }),
        at(200, { type: 'set', obj: PLATE, key: 'heat', value: 0 }),
      ],
    ),
    scene(
      'Filter',
      150,
      'A vessel dropped on the top half of a funnel pours into it; one dropped on the lower half sits under it. The black solid stays on the paper. Pick Buchner in the apparatus list for the other funnel.',
      [
        step(0, 'Put a paper filter funnel on the bench', { op: 'place', kind: 'filter', variant: 'paper' }),
        step(1, 'Put a 250 mL Erlenmeyer flask under it', { op: 'place', kind: 'erlenmeyer', to: 'filter' }),
        step(3, 'Pour 25 mL from the beaker into the funnel', { op: 'transfer', kind: 'beaker', to: 'filter', amount: 25 }),
        step(50, 'Pour in the rest', { op: 'transfer', kind: 'beaker', to: 'filter' }),
      ],
      [],
      [
        at(0, { type: 'place', obj: FUNNEL, kind: 'filter', variant: 'paper', x: 19, y: 0, rot: 0, on: null }),
        at(1, { type: 'place', obj: FILTRATE, kind: 'erlenmeyer', variant: '250', x: 19, y: 1, rot: 0, on: FUNNEL }),
        at(3, { type: 'transfer', from: BEAKER, to: FUNNEL, mL: 25 }),
        at(50, { type: 'transfer', from: BEAKER, to: FUNNEL, mL: -1 }),
      ],
    ),
    scene(
      'Evaporate',
      300,
      'The clear filtrate is sodium sulfate in water. Boiled dry in an evaporating dish, the salt is left behind.',
      [
        step(0, 'Put a second hot plate on the bench', { op: 'place', kind: 'hotplate' }),
        step(1, 'Put an evaporating dish on it', { op: 'place', kind: 'dish', to: 'hotplate' }),
        step(2, 'Pour 10 mL of the filtrate into the dish', { op: 'transfer', to: 'dish', amount: 10 }),
        step(4, 'Set its Heat to 300 °C', { op: 'set', kind: 'hotplate', key: 'heat', value: 300 }),
        step(280, 'Switch the Heat off', { op: 'set', kind: 'hotplate', key: 'heat', value: 0 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: PLATE2, kind: 'hotplate', variant: 'std', x: 27, y: 0, rot: 0, on: null }),
        at(1, { type: 'place', obj: DISH, kind: 'dish', variant: '60', x: 27, y: -0.35, rot: 0, on: PLATE2 }),
        at(2, { type: 'transfer', from: FILTRATE, to: DISH, mL: 10 }),
        at(4, { type: 'set', obj: PLATE2, key: 'heat', value: 300 }),
        at(280, { type: 'set', obj: PLATE2, key: 'heat', value: 0 }),
      ],
    ),
    scene(
      'Spin down',
      60,
      'Barium sulfate is too fine to settle on its own. A test tube in the centrifuge, spun fast, packs it to the bottom.',
      [
        step(0, 'Put a centrifuge on the bench', { op: 'place', kind: 'centrifuge' }),
        step(1, 'Put a 20 mL test tube in it', { op: 'place', kind: 'testtube', to: 'centrifuge' }),
        step(2, 'Add 5 mL 0.1 M barium chloride', { op: 'add', reagent: 'BaCl2-0.1', amount: 5 }),
        step(3, 'Add 5 mL 0.1 M sodium sulfate', { op: 'add', reagent: 'Na2SO4-0.1', amount: 5 }),
        step(8, 'Set the Speed to 4000 rpm', { op: 'set', key: 'spin', value: 4000 }),
        step(50, 'Set the Speed to 0', { op: 'set', key: 'spin', value: 0 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: CENT, kind: 'centrifuge', variant: 'std', x: 0, y: 18, rot: 0, on: null }),
        at(1, { type: 'place', obj: CTUBE, kind: 'testtube', variant: '20', x: 0, y: 17.6, rot: 0, on: CENT }),
        at(2, { type: 'add', obj: CTUBE, reagent: 'BaCl2-0.1', amount: 5 }),
        at(3, { type: 'add', obj: CTUBE, reagent: 'Na2SO4-0.1', amount: 5 }),
        at(8, { type: 'set', obj: CENT, key: 'spin', value: 4000 }),
        at(50, { type: 'set', obj: CENT, key: 'spin', value: 0 }),
      ],
    ),
    scene(
      'Measure volume',
      40,
      'A measuring cylinder is quick; a volumetric flask is exact at its mark. 20 mL of 0.5 M copper sulfate made up to 100 mL is 0.1 M, for the next scene.',
      [
        step(0, 'Put a 25 mL measuring cylinder on the bench', { op: 'place', kind: 'cylinder' }),
        step(0, 'Put a 100 mL volumetric flask on the bench', { op: 'place', kind: 'volflask' }),
        step(2, 'Add 20 mL 0.5 M copper(II) sulfate to the cylinder', { op: 'add', kind: 'cylinder', reagent: 'CuSO4-0.5', amount: 20 }),
        step(6, 'Pour the cylinder into the flask', { op: 'transfer', kind: 'cylinder', to: 'volflask' }),
        step(10, 'Add 80 mL water to the flask', { op: 'add', kind: 'volflask', reagent: 'water', amount: 80 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: CYL, kind: 'cylinder', variant: '25', x: 6, y: 18, rot: 0, on: null }),
        at(0, { type: 'place', obj: VOL, kind: 'volflask', variant: '100', x: 9, y: 18, rot: 0, on: null }),
        at(2, { type: 'add', obj: CYL, reagent: 'CuSO4-0.5', amount: 20 }),
        at(6, { type: 'transfer', from: CYL, to: VOL, mL: -1 }),
        at(10, { type: 'add', obj: VOL, reagent: 'water', amount: 80 }),
      ],
    ),
    scene(
      'Light',
      40,
      'A cuvette goes in the spectrophotometer. Blank it with water, then read the sample: copper absorbs orange-red light, near 620 nm. The turbidimeter reads how cloudy a sample is.',
      [
        step(0, 'Put a spectrophotometer on the bench', { op: 'place', kind: 'spectro' }),
        step(1, 'Put a cuvette in it', { op: 'place', kind: 'cuvette', to: 'spectro' }),
        step(2, 'Add 3 mL water to the cuvette', { op: 'add', kind: 'cuvette', reagent: 'water', amount: 3 }),
        step(4, 'Blank the spectrophotometer', { op: 'tare', kind: 'spectro' }),
        step(6, 'Empty the cuvette', { op: 'empty', kind: 'cuvette' }),
        step(8, 'Pour 3 mL from the volumetric flask into it', { op: 'transfer', kind: 'volflask', to: 'cuvette', amount: 3 }),
        step(10, 'Set the wavelength to 620 nm', { op: 'set', key: 'wavelength', value: 620 }),
        step(12, 'Put a turbidimeter on the bench', { op: 'place', kind: 'turbidimeter' }),
        step(13, 'Put a cuvette in it', { op: 'place', kind: 'cuvette', to: 'turbidimeter' }),
        step(14, 'Add 1.5 mL 0.1 M barium chloride to that cuvette', { op: 'add', kind: 'cuvette', reagent: 'BaCl2-0.1', amount: 1.5 }),
        step(15, 'Add 1.5 mL 0.1 M sodium sulfate to it', { op: 'add', kind: 'cuvette', reagent: 'Na2SO4-0.1', amount: 1.5 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: SPEC, kind: 'spectro', variant: 'uvvis', x: 17, y: 18, rot: 0, on: null }),
        at(1, { type: 'place', obj: CUV, kind: 'cuvette', variant: '3.5', x: 18.6, y: 17.7, rot: 0, on: SPEC }),
        at(2, { type: 'add', obj: CUV, reagent: 'water', amount: 3 }),
        at(4, { type: 'tare', obj: SPEC }),
        at(6, { type: 'empty', obj: CUV }),
        at(8, { type: 'transfer', from: VOL, to: CUV, mL: 3 }),
        at(10, { type: 'set', obj: SPEC, key: 'wavelength', value: 620 }),
        at(12, { type: 'place', obj: TURB, kind: 'turbidimeter', variant: 'std', x: 27, y: 18, rot: 0, on: null }),
        at(13, { type: 'place', obj: TCUV, kind: 'cuvette', variant: '3.5', x: 27, y: 17.5, rot: 0, on: TURB }),
        at(14, { type: 'add', obj: TCUV, reagent: 'BaCl2-0.1', amount: 1.5 }),
        at(15, { type: 'add', obj: TCUV, reagent: 'Na2SO4-0.1', amount: 1.5 }),
      ],
    ),
    scene(
      'Sugar',
      90,
      'The analytical balance weighs to 0.1 mg. Sugar water turns polarised light and bends light more than water: the polarimeter and refractometer each have their own cell to pour into.',
      [
        step(0, 'Put an analytical balance on the bench', { op: 'place', kind: 'balance', variant: 'analytical' }),
        step(1, 'Put a 100 mL beaker on it', { op: 'place', kind: 'beaker', to: 'balance' }),
        step(2, 'Tare the balance', { op: 'tare', kind: 'balance' }),
        step(3, 'Add 40 mL water', { op: 'add', reagent: 'water', amount: 40 }),
        step(5, 'Add 10 g sucrose', { op: 'add', reagent: 's:Sucrose', amount: 10 }),
        step(6, 'Put a polarimeter on the bench', { op: 'place', kind: 'polarimeter' }),
        step(6, 'Put a refractometer on the bench', { op: 'place', kind: 'refractometer' }),
        step(60, 'Pour 10 mL of the sugar water into the polarimeter', { op: 'transfer', to: 'polarimeter', amount: 10 }),
        step(62, 'Pour 1 mL into the refractometer', { op: 'transfer', to: 'refractometer', amount: 1 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: ANBAL, kind: 'balance', variant: 'analytical', x: 0, y: 36, rot: 0, on: null }),
        at(1, { type: 'place', obj: SUGAR, kind: 'beaker', variant: '100', x: 0, y: 35.7, rot: 0, on: ANBAL }),
        at(2, { type: 'tare', obj: ANBAL }),
        at(3, { type: 'add', obj: SUGAR, reagent: 'water', amount: 40 }),
        at(5, { type: 'add', obj: SUGAR, reagent: 's:Sucrose', amount: 10 }),
        at(6, { type: 'place', obj: POL, kind: 'polarimeter', variant: 'std', x: 11, y: 36, rot: 0, on: null }),
        at(6, { type: 'place', obj: REF, kind: 'refractometer', variant: 'abbe', x: 22, y: 36, rot: 0, on: null }),
        at(60, { type: 'transfer', from: SUGAR, to: POL, mL: 10 }),
        at(62, { type: 'transfer', from: SUGAR, to: REF, mL: 1 }),
      ],
    ),
    scene(
      'Heat of reaction',
      60,
      'The calorimeter keeps heat in: acid meets base and the thermometer climbs. The conductivity meter shows ions: salt dissolving in pure water sends it up.',
      [
        step(0, 'Put a calorimeter on the bench', { op: 'place', kind: 'calorimeter' }),
        step(1, 'Put a thermometer in it', { op: 'place', kind: 'thermometer', to: 'calorimeter' }),
        step(2, 'Add 25 mL 1 M sodium hydroxide', { op: 'add', kind: 'calorimeter', reagent: 'NaOH-1', amount: 25 }),
        step(10, 'Add 25 mL 1 M hydrochloric acid', { op: 'add', kind: 'calorimeter', reagent: 'HCl-1', amount: 25 }),
        step(12, 'Put a 100 mL beaker on the bench', { op: 'place', kind: 'beaker' }),
        step(13, 'Add 50 mL water to it', { op: 'add', kind: 'beaker', reagent: 'water', amount: 50 }),
        step(14, 'Put a conductivity meter in it', { op: 'place', kind: 'condmeter', to: 'beaker' }),
        step(20, 'Add 0.5 g sodium chloride', { op: 'add', reagent: 's:NaCl', amount: 0.5 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: CAL, kind: 'calorimeter', variant: '200', x: 0, y: 54, rot: 0, on: null }),
        at(1, { type: 'place', obj: CTHERMO, kind: 'thermometer', variant: 'std', x: 0, y: 54, rot: 0, on: CAL }),
        at(2, { type: 'add', obj: CAL, reagent: 'NaOH-1', amount: 25 }),
        at(10, { type: 'add', obj: CAL, reagent: 'HCl-1', amount: 25 }),
        at(12, { type: 'place', obj: SALTB, kind: 'beaker', variant: '100', x: 5, y: 54, rot: 0, on: null }),
        at(13, { type: 'add', obj: SALTB, reagent: 'water', amount: 50 }),
        at(14, { type: 'place', obj: CONDM, kind: 'condmeter', variant: 'std', x: 5, y: 54, rot: 0, on: SALTB }),
        at(20, { type: 'add', obj: SALTB, reagent: 's:NaCl', amount: 0.5 }),
      ],
    ),
    scene(
      'Baths',
      300,
      'A water bath holds its set temperature, from 15 to 95 °C; an ice bath holds 0 °C. Both warm or cool what stands in them, gently.',
      [
        step(0, 'Put a water bath on the bench', { op: 'place', kind: 'bath' }),
        step(0, 'Put an ice bath on the bench', { op: 'place', kind: 'icebath' }),
        step(1, 'Set the water bath to 60 °C', { op: 'set', kind: 'bath', key: 'heat', value: 60 }),
        step(2, 'Put a 50 mL beaker in the water bath', { op: 'place', kind: 'beaker', to: 'bath' }),
        step(2, 'Put a 50 mL beaker in the ice bath', { op: 'place', kind: 'beaker', to: 'icebath' }),
        step(3, 'Add 30 mL water to each beaker', { op: 'add', reagent: 'water', amount: 30 }),
        step(4, 'Put a thermometer in each beaker', { op: 'place', kind: 'thermometer', to: 'beaker' }),
      ],
      [],
      [
        at(0, { type: 'place', obj: WBATH, kind: 'bath', variant: 'std', x: 13, y: 54, rot: 0, on: null }),
        at(0, { type: 'place', obj: IBATH, kind: 'icebath', variant: 'std', x: 23, y: 54, rot: 0, on: null }),
        at(1, { type: 'set', obj: WBATH, key: 'heat', value: 60 }),
        at(2, { type: 'place', obj: WARM, kind: 'beaker', variant: '50', x: 13, y: 54, rot: 0, on: WBATH }),
        at(2, { type: 'place', obj: COLD, kind: 'beaker', variant: '50', x: 23, y: 54, rot: 0, on: IBATH }),
        at(3, { type: 'add', obj: WARM, reagent: 'water', amount: 30 }),
        at(3, { type: 'add', obj: COLD, reagent: 'water', amount: 30 }),
        at(4, { type: 'place', obj: WTHERMO, kind: 'thermometer', variant: 'std', x: 13, y: 54, rot: 0, on: WARM }),
        at(4, { type: 'place', obj: ITHERMO, kind: 'thermometer', variant: 'std', x: 23, y: 54, rot: 0, on: COLD }),
      ],
    ),
    scene(
      'Titrate',
      90,
      'Base and phenolphthalein in the flask, acid in the burette. Select the burette and set Flow; the pink fades near 25 mL. A flask dropped on the lower half of the stand sits under the tip.',
      [
        step(0, 'Put a 50 mL burette on the bench', { op: 'place', kind: 'burette' }),
        step(1, 'Put a 250 mL Erlenmeyer flask under its tip', { op: 'place', kind: 'erlenmeyer', to: 'burette' }),
        step(2, 'Fill the burette with 50 mL 0.1 M hydrochloric acid', { op: 'add', kind: 'burette', reagent: 'HCl-0.1', amount: 50 }),
        step(3, 'Add 25 mL 0.1 M sodium hydroxide to the flask', { op: 'add', kind: 'erlenmeyer', reagent: 'NaOH-0.1', amount: 25 }),
        step(4, 'Add 3 drops of phenolphthalein', { op: 'add', reagent: 'phph', amount: 3 }),
        step(6, 'Set the burette Flow to 0.5 mL/s', { op: 'set', key: 'valve', value: 0.5 }),
        step(57, 'Close it: Flow 0', { op: 'set', key: 'valve', value: 0 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: BURETTE, kind: 'burette', variant: '50', x: 0, y: 72, rot: 0, on: null }),
        at(1, { type: 'place', obj: FLASK, kind: 'erlenmeyer', variant: '250', x: 0, y: 73, rot: 0, on: BURETTE }),
        at(2, { type: 'add', obj: BURETTE, reagent: 'HCl-0.1', amount: 50 }),
        at(3, { type: 'add', obj: FLASK, reagent: 'NaOH-0.1', amount: 25 }),
        at(4, { type: 'add', obj: FLASK, reagent: 'phph', amount: 3 }),
        at(6, { type: 'set', obj: BURETTE, key: 'valve', value: 0.5 }),
        at(57, { type: 'set', obj: BURETTE, key: 'valve', value: 0 }),
      ],
    ),
    scene(
      'Catch a gas',
      150,
      'Select a vessel, press Connect tube, then pick where the gas should go; the tube leaves through a stopper. Carbon dioxide from the marble turns the limewater milky; hydrogen from magnesium fills the gas syringe. A vessel set to Stopper Closed keeps its gas: the Pressure rises, and past the Pressure limit the stopper flies out. Gases under Chemicals bubble in straight from a cylinder.',
      [
        step(0, 'Put a 250 mL Erlenmeyer flask on the bench', { op: 'place', kind: 'erlenmeyer' }),
        step(0, 'Put a 50 mL test tube beside it', { op: 'place', kind: 'testtube' }),
        step(1, 'Add 30 mL limewater to the test tube', { op: 'add', kind: 'testtube', reagent: 'limewater', amount: 30 }),
        step(2, 'Connect a tube from the flask to the test tube', { op: 'link', kind: 'erlenmeyer', to: 'testtube' }),
        step(4, 'Add 0.2 g calcium carbonate to the flask', { op: 'add', reagent: 's:CaCO3', amount: 0.2 }),
        step(5, 'Add 30 mL 1 M hydrochloric acid to it', { op: 'add', kind: 'erlenmeyer', reagent: 'HCl-1', amount: 30 }),
        step(6, 'Put a 100 mL Erlenmeyer flask on the bench', { op: 'place', kind: 'erlenmeyer' }),
        step(6, 'Put a 100 mL gas syringe on the bench', { op: 'place', kind: 'syringe' }),
        step(7, 'Connect a tube from that flask to the syringe', { op: 'link', to: 'syringe' }),
        step(8, 'Add 20 mL 1 M hydrochloric acid to it', { op: 'add', kind: 'erlenmeyer', reagent: 'HCl-1', amount: 20 }),
        step(9, 'Add 0.05 g magnesium', { op: 'add', reagent: 's:Mg', amount: 0.05 }),
        step(10, 'Put one more 100 mL Erlenmeyer flask on the bench', { op: 'place', kind: 'erlenmeyer' }),
        step(11, 'Add 20 mL 1 M hydrochloric acid to it', { op: 'add', kind: 'erlenmeyer', reagent: 'HCl-1', amount: 20 }),
        step(12, 'Add 0.05 g magnesium', { op: 'add', reagent: 's:Mg', amount: 0.05 }),
        step(12, 'Close it: Stopper Closed', { op: 'set', kind: 'erlenmeyer', key: 'stopper', value: 1 }),
      ],
      [
        task('Set its Pressure limit to 1.5 atm', { op: 'set', key: 'popAtm', value: 1.5 }),
        task('Open a stopper', { op: 'set', key: 'stopper', value: 0 }),
        task('Remove a tube', { op: 'unlink' }),
        task('Reset the gas syringe', { op: 'empty', kind: 'syringe' }),
        task('Bubble a gas from the Gases list into a vessel', { op: 'add', reagent: 'gas:' }),
      ],
      [
        at(0, { type: 'place', obj: GEN, kind: 'erlenmeyer', variant: '250', x: 7, y: 72, rot: 0, on: null }),
        at(0, { type: 'place', obj: LIME, kind: 'testtube', variant: '50', x: 10, y: 72, rot: 0, on: null }),
        at(1, { type: 'add', obj: LIME, reagent: 'limewater', amount: 30 }),
        at(2, { type: 'link', link: L_LIME, a: GEN, b: LIME }),
        at(4, { type: 'add', obj: GEN, reagent: 's:CaCO3', amount: 0.2 }),
        at(5, { type: 'add', obj: GEN, reagent: 'HCl-1', amount: 30 }),
        at(6, { type: 'place', obj: GEN2, kind: 'erlenmeyer', variant: '100', x: 14, y: 72, rot: 0, on: null }),
        at(6, { type: 'place', obj: SYR, kind: 'syringe', variant: '100', x: 21, y: 72, rot: 0, on: null }),
        at(7, { type: 'link', link: L_SYR, a: GEN2, b: SYR }),
        at(8, { type: 'add', obj: GEN2, reagent: 'HCl-1', amount: 20 }),
        at(9, { type: 'add', obj: GEN2, reagent: 's:Mg', amount: 0.05 }),
        at(10, { type: 'place', obj: SHUT, kind: 'erlenmeyer', variant: '100', x: 29, y: 72, rot: 0, on: null }),
        at(11, { type: 'add', obj: SHUT, reagent: 'HCl-1', amount: 20 }),
        at(12, { type: 'add', obj: SHUT, reagent: 's:Mg', amount: 0.05 }),
        at(12, { type: 'set', obj: SHUT, key: 'stopper', value: 1 }),
      ],
    ),
    scene(
      'Distil',
      600,
      'The heating mantle boils water and ethanol; the condenser cools the vapour into the flask below it. Run it at x60, then select the receiver and compare it with the boiling flask.',
      [
        step(0, 'Put a heating mantle on the bench', { op: 'place', kind: 'mantle' }),
        step(0, 'Put a 250 mL round-bottom flask in it', { op: 'place', kind: 'roundflask', to: 'mantle' }),
        step(1, 'Add 60 mL water', { op: 'add', reagent: 'water', amount: 60 }),
        step(1, 'Add 30 mL ethanol', { op: 'add', reagent: 'EtOH', amount: 30 }),
        step(2, 'Put a condenser on the bench', { op: 'place', kind: 'condenser' }),
        step(2, 'Put a 100 mL Erlenmeyer flask under its outlet', { op: 'place', kind: 'erlenmeyer', to: 'condenser' }),
        step(3, 'Connect a tube from the round-bottom flask to the condenser', { op: 'link', kind: 'roundflask', to: 'condenser' }),
        step(5, 'Set the mantle\'s Heat to 250 °C', { op: 'set', kind: 'mantle', key: 'heat', value: 250 }),
      ],
      [],
      [
        at(0, { type: 'place', obj: MANTLE, kind: 'mantle', variant: 'std', x: 0, y: 90, rot: 0, on: null }),
        at(0, { type: 'place', obj: RB, kind: 'roundflask', variant: '250', x: 0, y: 90, rot: 0, on: MANTLE }),
        at(1, { type: 'add', obj: RB, reagent: 'water', amount: 60 }),
        at(1, { type: 'add', obj: RB, reagent: 'EtOH', amount: 30 }),
        at(2, { type: 'place', obj: COND, kind: 'condenser', variant: 'liebig', x: 6, y: 90, rot: 0, on: null }),
        at(2, { type: 'place', obj: RECV, kind: 'erlenmeyer', variant: '100', x: 6, y: 93.1, rot: 0, on: COND }),
        at(3, { type: 'link', link: L_DISTIL, a: RB, b: COND }),
        at(5, { type: 'set', obj: MANTLE, key: 'heat', value: 250 }),
      ],
    ),
    scene(
      'Your substance',
      30,
      'My substances, first in the Chemicals list, opens an editor: give a substance a formula, molar mass, whether it is a solid, liquid or gas, how well it dissolves and a colour. It then works like any other chemical.',
      [step(0, 'Switch the mantle off', { op: 'set', kind: 'mantle', key: 'heat', value: 0 })],
      [
        task('Open My substances', { did: 'substances' }),
        task('Make a substance, or start from an example', { did: 'substanceNew' }),
        task('Add it to a vessel', { op: 'add', reagent: 'my:' }),
      ],
      [at(0, { type: 'set', obj: MANTLE, key: 'heat', value: 0 })],
    ),
    scene(
      'Your reaction',
      60,
      'Reactions, at the top or in the menu, holds reactions you write. The silver here comes from one written there. An order or a ΔG° is optional: with ΔG° the reaction also runs back and stops at equilibrium.',
      [
        step(1, 'Put a 20 mL test tube on the bench', { op: 'place', kind: 'testtube' }),
        step(3, 'Add 5 mL 0.1 M iron(II) sulfate', { op: 'add', reagent: 'FeSO4-0.1', amount: 5 }),
        step(5, 'Add 5 mL 0.1 M silver nitrate', { op: 'add', reagent: 'AgNO3-0.1', amount: 5 }),
      ],
      [
        task('Open Reactions', { did: 'reactions' }),
        task('Switch the reaction off: this tube stays clear', { did: 'reactionOff' }),
        task('Give a reactant an order, or the reaction a ΔG°', { did: 'reactionKin' }),
      ],
      [
        at(1, { type: 'place', obj: TUBE, kind: 'testtube', variant: '20', x: 13, y: 90, rot: 0, on: null }),
        at(3, { type: 'add', obj: TUBE, reagent: 'FeSO4-0.1', amount: 5 }),
        at(5, { type: 'add', obj: TUBE, reagent: 'AgNO3-0.1', amount: 5 }),
      ],
    ),
    scene(
      'Keep it',
      20,
      'A changed tutorial is saved under My experiments. A scene is one stretch of time; add one with + beside the tabs. Export keeps the experiment as a file. Signed in, Share link makes a link, and members with a rank post to the Gallery.',
      [],
      [
        task('Add a scene', { did: 'newScene' }),
        task('Delete a step you added', { did: 'deleteStep' }),
        task('Export it as a file', { did: 'export' }),
      ],
      [],
    ),
  ];

  const nextId = id + 100;
  return {
    version: 2,
    title: t('Tutorial'),
    scenes,
    nextId,
    tour: nextId,
    reactions: [
      {
        id: id + 50,
        name: t('Silver from iron(II)'),
        on: true,
        left: [
          { sp: 'Fe2+', n: 1 },
          { sp: 'Ag+', n: 1 },
        ],
        right: [
          { sp: 'Fe3+', n: 1 },
          { sp: 'ph:Ag', n: 1 },
        ],
        k: 5,
        Ea: 40,
      },
    ],
  };
}
