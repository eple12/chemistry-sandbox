// The tutorial experiment: one bench, eight scenes, every tool used once. Each scene picks up where the
// last one ended and carries a short note shown above its steps.
import type { Experiment, Scene } from '../sim/timeline';
import { t } from '../i18n';
import type { Op, OpBody } from '../sim/world';

export function tutorialExperiment(): Experiment {
  let id = 100;
  const at = (t: number, b: OpBody): Op => ({ ...b, id: id++, t });
  const scene = (name: string, length: number, note: string, ops: Op[]): Scene => ({ id: id++, name, length, note, ops });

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

  const scenes: Scene[] = [
    scene(t('Weigh'), 40, t('Drag apparatus and chemicals from the left onto the bench. Here a beaker goes on the balance, Tare zeroes it, and copper sulfate is weighed in. Drag the timeline to replay every step.'), [
      at(0, { type: 'place', obj: BAL, kind: 'balance', variant: 'std', x: 0, y: 0, rot: 0, on: null }),
      at(1, { type: 'place', obj: BEAKER, kind: 'beaker', variant: '250', x: 0, y: -0.3, rot: 0, on: BAL }),
      at(3, { type: 'tare', obj: BAL }),
      at(6, { type: 'add', obj: BEAKER, reagent: 's:CuSO4.5H2O', amount: 2.5 }),
      at(10, { type: 'add', obj: BEAKER, reagent: 'water', amount: 50 }),
    ]),
    scene(t('Heat and stir'), 120, t('Drop a vessel on the hot plate, then select the plate to set Heat and Stir. A thermometer dropped into the liquid shows its temperature. Press play, or pick x10 to go faster.'), [
      at(0, { type: 'place', obj: PLATE, kind: 'hotplate', variant: 'std', x: 4, y: -4, rot: 0, on: null }),
      at(2, { type: 'move', obj: BEAKER, x: 4, y: -4.35, on: PLATE }),
      at(4, { type: 'place', obj: THERMO, kind: 'thermometer', variant: 'std', x: 4, y: -4.35, rot: 0, on: BEAKER }),
      at(6, { type: 'set', obj: PLATE, key: 'heat', value: 70 }),
      at(6, { type: 'set', obj: PLATE, key: 'stir', value: 1 }),
    ]),
    scene(t('Pipette'), 60, t('Drag a pipette onto a vessel to fill it, then onto another to empty it. Sodium hydroxide turns the blue solution into a blue solid. Select the beaker to see its pH, ions and solids.'), [
      at(0, { type: 'set', obj: PLATE, key: 'heat', value: 0 }),
      at(0, { type: 'place', obj: PH, kind: 'phmeter', variant: 'std', x: 4, y: -4.35, rot: 0, on: BEAKER }),
      at(1, { type: 'place', obj: STOCK, kind: 'beaker', variant: '100', x: 10, y: -2, rot: 0, on: null }),
      at(2, { type: 'add', obj: STOCK, reagent: 'NaOH-1', amount: 40 }),
      at(3, { type: 'place', obj: PIPETTE, kind: 'pipette', variant: '10', x: 11.5, y: -0.5, rot: 0, on: null }),
      at(6, { type: 'transfer', from: STOCK, to: PIPETTE, mL: 10 }),
      at(10, { type: 'transfer', from: PIPETTE, to: BEAKER, mL: -1 }),
      at(16, { type: 'transfer', from: STOCK, to: PIPETTE, mL: 10 }),
      at(20, { type: 'transfer', from: PIPETTE, to: BEAKER, mL: -1 }),
    ]),
    scene(t('Bake it black'), 240, t('A new scene starts where the last one ended. Strong heat turns copper(II) hydroxide into black copper(II) oxide. The + beside the scene tabs adds the next scene.'), [
      at(0, { type: 'set', obj: PLATE, key: 'heat', value: 200 }),
      at(200, { type: 'set', obj: PLATE, key: 'heat', value: 0 }),
    ]),
    scene(t('Titrate'), 90, t('Base and phenolphthalein in the flask, acid in the burette. Select the burette and set Flow; the pink fades near 25 mL. A flask dropped on the lower half of the stand sits under the tip.'), [
      at(0, { type: 'place', obj: BURETTE, kind: 'burette', variant: '50', x: 11, y: -10, rot: 0, on: null }),
      at(1, { type: 'place', obj: FLASK, kind: 'erlenmeyer', variant: '250', x: 11, y: -9, rot: 0, on: BURETTE }),
      at(2, { type: 'add', obj: BURETTE, reagent: 'HCl-0.1', amount: 50 }),
      at(3, { type: 'add', obj: FLASK, reagent: 'NaOH-0.1', amount: 25 }),
      at(4, { type: 'add', obj: FLASK, reagent: 'phph', amount: 3 }),
      at(6, { type: 'set', obj: BURETTE, key: 'valve', value: 0.5 }),
      at(57, { type: 'set', obj: BURETTE, key: 'valve', value: 0 }),
    ]),
    scene(t('Catch a gas'), 150, t('Select a vessel, press Connect tube, then click the vessel the gas should go to. Carbon dioxide from the marble turns the limewater milky.'), [
      at(0, { type: 'place', obj: GEN, kind: 'erlenmeyer', variant: '250', x: 15, y: -12, rot: 0, on: null }),
      at(0, { type: 'place', obj: LIME, kind: 'testtube', variant: '50', x: 17, y: -14, rot: 0, on: null }),
      at(1, { type: 'add', obj: LIME, reagent: 'limewater', amount: 30 }),
      at(2, { type: 'link', link: 12, a: GEN, b: LIME }),
      at(4, { type: 'add', obj: GEN, reagent: 's:CaCO3', amount: 0.2 }),
      at(5, { type: 'add', obj: GEN, reagent: 'HCl-1', amount: 30 }),
    ]),
    scene(t('Distil'), 600, t('The heating mantle boils water and ethanol; the condenser cools the vapour into the flask below it. Run it at x60, then select the receiver and compare it with the boiling flask.'), [
      at(0, { type: 'place', obj: MANTLE, kind: 'mantle', variant: 'std', x: 20, y: -18, rot: 0, on: null }),
      at(0, { type: 'place', obj: RB, kind: 'roundflask', variant: '250', x: 20, y: -18, rot: 0, on: MANTLE }),
      at(1, { type: 'add', obj: RB, reagent: 'water', amount: 60 }),
      at(1, { type: 'add', obj: RB, reagent: 'EtOH', amount: 30 }),
      at(2, { type: 'place', obj: COND, kind: 'condenser', variant: 'liebig', x: 26, y: -18, rot: 0, on: null }),
      at(2, { type: 'place', obj: RECV, kind: 'erlenmeyer', variant: '100', x: 26, y: -14.9, rot: 0, on: COND }),
      at(3, { type: 'link', link: 17, a: RB, b: COND }),
      at(5, { type: 'set', obj: MANTLE, key: 'heat', value: 250 }),
    ]),
    scene(t('Your reaction'), 60, t('The flask button at the top opens Reactions, where you can write your own. The silver here comes from one written there: switch it off and this tube stays clear. Open and Export keep experiments as files.'), [
      at(0, { type: 'set', obj: MANTLE, key: 'heat', value: 0 }),
      at(1, { type: 'place', obj: TUBE, kind: 'testtube', variant: '20', x: 25, y: -24, rot: 0, on: null }),
      at(3, { type: 'add', obj: TUBE, reagent: 'FeSO4-0.1', amount: 5 }),
      at(5, { type: 'add', obj: TUBE, reagent: 'AgNO3-0.1', amount: 5 }),
    ]),
  ];

  return {
    version: 2,
    title: t('Tutorial'),
    scenes,
    nextId: id + 100,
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
