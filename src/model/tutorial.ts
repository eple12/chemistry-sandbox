// The tutorial experiment: one bench, a scene for each part of the app. Every scene plays a short demo
// and lists things to try, ticked off as they are done. Each scene picks up where the last one ended.
import type { Experiment, Scene, Task, TaskCheck } from '../sim/timeline';
import { t } from '../i18n';
import type { Op, OpBody } from '../sim/world';

export function tutorialExperiment(): Experiment {
  let id = 100;
  const at = (t: number, b: OpBody): Op => ({ ...b, id: id++, t });
  const task = (text: string, check: TaskCheck): Task => ({ text: t(text), check });
  const scene = (name: string, length: number, note: string, tasks: Task[], ops: Op[]): Scene => ({ id: id++, name: t(name), length, note: t(note), tasks, ops });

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

  const scenes: Scene[] = [
    scene(
      'Weigh',
      40,
      'Press play, or drag the timeline to see each step. Apparatus goes on the bench and chemicals into vessels, from the Apparatus and Chemicals lists. Tare zeroes the balance.',
      [
        task('Play the scene', { did: 'play' }),
        task('Drag the timeline back', { did: 'scrub' }),
        task('Put a vessel on the bench', { op: 'place', role: 'container' }),
        task('Add a chemical to a vessel', { op: 'add' }),
        task('Select the balance and press Tare', { op: 'tare', kind: 'balance' }),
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
        task('Change the plate\'s Heat', { op: 'set', kind: 'hotplate', key: 'heat' }),
        task('Switch Stir on or off', { op: 'set', key: 'stir' }),
        task('Change the playback speed', { did: 'speed' }),
        task('Put a thermometer or pH meter in a liquid', { op: 'place', role: 'probe' }),
      ],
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
        task('Fill a pipette, then empty it', { op: 'transfer', kind: 'pipette' }),
        task('Add drops with the dropper', { op: 'transfer', kind: 'dropper' }),
        task('Pour one vessel into another: drag it onto the other', { op: 'transfer', role: 'container' }),
      ],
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
      [task('Pour something into the funnel', { op: 'transfer', kind: 'filter' })],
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
      [task('Pour something into the dish', { op: 'transfer', kind: 'dish' })],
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
      [task('Set the centrifuge Speed', { op: 'set', key: 'spin' })],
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
      'A measuring cylinder is quick; a volumetric flask is exact at its mark. Here 20 mL of 0.5 M copper sulfate is made up to 100 mL, 0.1 M, for the next scene.',
      [task('Fill the volumetric flask', { op: 'add', kind: 'volflask' })],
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
        task('Change the wavelength', { op: 'set', key: 'wavelength' }),
        task('Blank the spectrophotometer', { op: 'tare', kind: 'spectro' }),
        task('Fill a cuvette', { op: 'transfer', kind: 'cuvette' }),
      ],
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
      [task('Pour a sample into the polarimeter or refractometer', { op: 'transfer', role: 'instrument' })],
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
      [task('Put the conductivity meter in a liquid', { op: 'place', kind: 'condmeter' })],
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
      [task('Set the water bath', { op: 'set', kind: 'bath', key: 'heat' })],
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
      [task('Set the burette Flow', { op: 'set', key: 'valve' })],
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
      'Select a vessel, press Connect tube, then pick where the gas should go. Carbon dioxide from the marble turns the limewater milky; hydrogen from magnesium fills the gas syringe. Gases under Chemicals bubble in straight from a cylinder.',
      [
        task('Connect a tube', { op: 'link' }),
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
      ],
    ),
    scene(
      'Distil',
      600,
      'The heating mantle boils water and ethanol; the condenser cools the vapour into the flask below it. Run it at x60, then select the receiver and compare it with the boiling flask.',
      [task('Turn the mantle\'s Heat down', { op: 'set', kind: 'mantle', key: 'heat' })],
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
