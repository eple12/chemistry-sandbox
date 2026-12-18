# Chemistry Sandbox

> **AI agents:** an experiment file for this app is a JSON script, not HTML. Read [`public/llms.txt`](https://raw.githubusercontent.com/eple12/chemistry-sandbox/main/public/llms.txt) first; it is a complete guide with recipes, and everything you need to hand the person a file they can open.

A free-form chemistry bench in the browser. You place glassware and devices on an isometric bench, add
chemicals, and watch them dissolve, react, heat up, boil, give off gas and change colour. An experiment is a
chain of scenes; each scene is a timeline of steps that can be played, scrubbed and edited.
Play through runs the whole experiment as one timeline, each step shown as a bubble over the object it
acts on. Each scene can carry a guide, written in its panel, shown on a card over the bench.

Everything you can do to an experiment in the app can also be done without it, from code or from the
command line. That is the **headless lab**, written for agents (and people) who want to build, run and read
experiments as data. It is described in the second half of this file.

**Try it:** https://eple12.github.io/chemistry-sandbox/

## Running the app

```sh
npm install
npm run dev        # http://localhost:5180
npm test           # unit tests
npm run build      # production build in dist/
```

The app keeps your experiments in the browser (local storage), in folders on the main menu. **Open file**
and the export button read and write experiment files (`.json`). The interface is in English or Korean;
switch on the main menu.

## The headless lab

The lab runs the same simulation as the app, in Node, with no browser. You describe an experiment, the lab
simulates it, and you read the bench at any time: volumes, temperatures, pH, dissolved species,
precipitates, collected gas, balance and probe readings. The result is an ordinary experiment file that
the app opens with **Open file**, so a person can look at what an agent built.

There are three ways in:

| Way | Use it when |
| --- | --- |
| `npm run lab -- <command>` | You can run shell commands. Write a JSON script, run it, read JSON back. |
| `import { Lab } from './dist-lab/lab.mjs'` | You can run JavaScript in Node and want a fluent API. |
| `src/api/lab.ts` | You are working inside this repository (tests, TypeScript). |

`npm run lab` builds `dist-lab/` first (under a second) and then runs the command. After one build,
`node dist-lab/cli.mjs <command>` is the same and faster.

### Quick start: command line

```sh
npm run lab -- catalog apparatus            # what can be placed, and its sizes
npm run lab -- catalog reagents             # reagent ids
npm run lab -- run examples/titration.json --out titration.experiment.json --brief
npm run lab -- series titration.experiment.json --obj "Erlenmeyer flask 1" --q pH --every 5
```

Every command prints JSON. A failure prints `{ "ok": false, "error": ..., "where": ..., "hint": ... }`
and exits with code 1. `hint` names what would work instead, so read it before retrying.

| Command | What it does |
| --- | --- |
| `catalog [section]` | Apparatus with sizes, reagents, reaction species, substance presets, device settings. Sections: `apparatus`, `reagents`, `species`, `substancePresets`, `settings`. |
| `run <script.json \| -> [--out file] [--brief]` | Builds and simulates a script (`-` reads stdin). Prints warnings, steps that failed, reports and series. `--out` saves the experiment file; `--brief` shortens each object in reports to one line. |
| `inspect <file> [--scene N] [--t S] [--obj NAME]` | The bench at a time. With no `--t`, the end of the scene (the last scene if `--scene` is left out). |
| `series <file> --obj NAME --q QUANTITY [--scene N] [--from S] [--to S] [--every S]` | One quantity over time. |
| `steps <file> [--scene N]` | The steps of a scene, in plain English. |
| `tutorial --out <file>` | Writes the built-in tutorial, a good example of every feature. |
| `guide [--out file]` | Prints the guide for AI agents, the same text as [`public/llms.txt`](public/llms.txt) and the hidden block in the page. |

### Quick start: JavaScript

```js
// node my-experiment.mjs   (after: npm run lab:build)
import { Lab } from './dist-lab/lab.mjs';
import { writeFileSync } from 'node:fs';

const lab = new Lab().title('Copper hydroxide');
lab.place('beaker', { variant: 250, as: 'b' });
lab.add('b', 'CuSO4-0.5', 20);
lab.wait(5).add('b', 'NaOH-1', 20);         // 5 s later
lab.sceneInfo({ length: 60 });

const b = lab.read('b', { t: 60 });
console.log(b.contents.undissolved);         // [{ phase: 'Cu(OH)2', name: 'Copper(II) hydroxide', g: ... }]
console.log(lab.warnings);
writeFileSync('copper.json', JSON.stringify(lab.toJSON()));
```

## How an experiment works

**Scenes.** An experiment is a list of scenes (at least one). Each scene has a name, a length in seconds
(1 to 3600) and an optional note. A scene starts with the bench exactly as the previous scene ended.

**Time.** Every step happens at a time within its scene. The simulation steps every 0.25 s, so times are
rounded to that. In the API, `at(t)` sets the time for the calls that follow and `wait(dt)` moves it on.
Steps at the same time apply in the order they were made. Going back in time and adding a step before
later ones is allowed; if that breaks a later step (its object is gone), the step shows up in `failed`.

**Steps.** Place, move, rotate, remove, add a reagent, transfer liquid, empty, change a setting (heat, stir,
valve), tare, connect or remove a gas tube. That is the whole list; the app records the same steps.

**Objects and names.** Each placed object has a numeric id and a label such as `Beaker 1` or
`Hot plate stirrer 2` (kind name and a running number in order of placement). Anywhere an object is
expected you can pass the id, the label, or a name you gave it with `as`. Names given with `as` live only in
the script or the `Lab` object that made them; experiment files keep ids and labels, so refer to objects
in saved files by label.

**The bench.** Positions are in tiles (1 tile = 25 mm); `x` runs to the lower right on screen, `y` to the
lower left. Objects may not overlap. Leave `x` and `y` out and the lab picks the nearest free spot.

**Stands.** A container can stand on a device: a balance, a hot plate stirrer, a heating mantle, a water or
ice bath, under a burette or filter funnel tip, at a condenser outlet, or in the well of a centrifuge,
spectrophotometer or turbidimeter (those take a `testtube` or a `cuvette` only). Pass `on` when placing or
moving. A probe (thermometer, pH probe, conductivity probe) goes `on` a container, into its liquid. Each device
takes one container; a probe kind goes into a container once.

| Role | Kinds | Notes |
| --- | --- | --- |
| container | `beaker`, `erlenmeyer`, `roundflask`, `testtube`, `dish`, `cylinder`, `volflask`, `cuvette`, `calorimeter` | Hold chemicals. Overfill and it spills. A `cuvette` has a 1 cm light path. The `calorimeter` (foam cups with a lid) loses little heat and nothing evaporates. |
| pipette | `pipette` (volumetric), `dropper` | Hold liquid; `transfer` into them to draw, out of them to dispense. |
| burette | `burette` | Fill with `add` or `transfer`; open with `valve`; drains into the container on it. |
| balance | `balance` (variants `std` 0.01 g, `analytical` 0.1 mg with a draft shield, up to 220 g) | Reads the mass of what stands on it, minus the tare. |
| hotplate | `hotplate` (up to 350 °C, stirs), `mantle` (up to 450 °C, best for round flasks), `bath` (water bath, 15 to 95 °C, heats and cools), `icebath` (holds 0 °C, no setting) | `heat`, `stir`. |
| probe | `thermometer`, `phmeter`, `condmeter` | Read the container they are in. Conductivity is in mS/cm (shown in µS/cm below 1). |
| filter | `filter` (variants `paper`, slow, and `buchner`, vacuum, fast) | `transfer` into the funnel; liquid runs through into the container under it, every solid stays on the filter. |
| centrifuge | `centrifuge` | Takes a test tube; `spin` it (rpm) and solids settle out far faster. |
| instrument | `spectro` (UV-Vis spectrophotometer), `turbidimeter`, `polarimeter`, `refractometer` | See below. |
| syringe | `syringe` | Collects gas through a tube, up to 100 mL. |
| condenser | `condenser` | Vapour piped into it condenses into the container at its outlet (distillation). |

**Instruments.** The `spectro` and `turbidimeter` read the cuvette or test tube in their well; the
`polarimeter` (10 mL, 1 dm cell) and `refractometer` (1 mL) have their own sample cell: `add` or `transfer`
into them like any container.

| Kind | Reads | Notes |
| --- | --- | --- |
| `spectro` | Absorbance A at the set wavelength | `wavelength(obj, nm)`, 340 to 900 nm (default 520). `tare(obj)` with a blank in it zeroes it. `spectrum(obj)` scans 380 to 900 nm. Path length is the inside width of what is in the well. |
| `turbidimeter` | Turbidity, NTU | From the solids still suspended; shows settling and centrifuging. |
| `polarimeter` | Optical rotation α, degrees | α = Σ [α] c (c in g/mL, 1 dm). Sucrose +66.5; give your own substances a `rotation`. The cell must be full. |
| `refractometer` | Refractive index nD | Water 1.3330 plus each solute's increment; Brix shows in the app. |

Sizes are variants: `beaker` comes in 50, 100, 250, 500 and 1000 mL, and so on; `catalog apparatus` lists
them all. Pass the size as `variant` (a string or number).

## API reference (`Lab`)

Construction and files:

| Call | Returns | |
| --- | --- | --- |
| `new Lab()` | | A new experiment with one empty 60 s scene. |
| `new Lab(experiment)`, `Lab.fromJSON(text)` | | Opens an experiment file. Throws if it is not one. |
| `Lab.tutorial()` | | The built-in tutorial, 19 scenes, with every step it asks for done. In the app its scenes start empty and list the steps to build, each at a time. |
| `toJSON()` | experiment | The file the app opens. |
| `title(text)` | this | |

Scenes and time:

| Call | |
| --- | --- |
| `addScene({ name?, length?, note? })` | Adds a scene at the end and works in it from t = 0. |
| `scene(i)` | Works in scene i (0-based) from t = 0. |
| `sceneInfo({ name?, length?, note? })` | Edits the current scene. |
| `at(t)`, `wait(dt)` | Sets or advances the time for the next calls. `at` past the end lengthens the scene. |
| `now` | `{ scene, t }`. |

Apparatus:

| Call | |
| --- | --- |
| `place(kind, { variant?, x?, y?, rot?, on?, as? })` | Returns the new id. |
| `move(obj, { x?, y? } or { on })` | |
| `rotate(obj, quarterTurns)` | Box devices only. |
| `remove(obj)` | Containers standing on it stay on the bench; probes in it go with it. |
| `heat(obj, celsius)` | Hot plate, mantle or water bath; 0 turns it off. |
| `spin(obj, rpm)` | Centrifuge, 0 to 6000 rpm. |
| `wavelength(obj, nm)` | Spectrophotometer, 340 to 900 nm. |
| `spectrum(obj, { scene?, t?, from?, to?, step? })` | `[{ nm, A }]`: the spectrum of what is in a spectrophotometer (against its blank), or of any container through 1 cm. |
| `stir(obj, on = true)` | Hot plate stirrer. |
| `stopper(obj, on = true, { maxAtm? })` | Beaker, flask, test tube or cylinder. Closed, gas it gives off stays inside (`contents.gasInsideML`, `contents.pressureAtm`), soluble gases balancing with the liquid by Henry's law, and it does not boil; a tube leading out takes the gas on. Past `maxAtm` (1.2 to 10, default 2.5) the stopper is blown out. |
| `valve(obj, mLps)` | Burette, 0 to 2 mL/s. |
| `tare(obj)` | Balance; or spectrophotometer, which takes the sample in it as the blank. |
| `tube(from, to, as?)` | Gas tube from where gas forms to a vessel (it bubbles through), a gas syringe or a condenser. Returns its id. |
| `removeTube(tube)` | |

Chemicals:

| Call | |
| --- | --- |
| `add(obj, reagent, amount)` | Reagent by id, name or label from the catalog (`"HCl-1"`, `"Hydrochloric acid 1 M"`, `"HCl 1 M"`), or a substance you made, by name. Amount in the reagent's unit: g, mL or drops. A gas from a cylinder (`"gas:CO2"`, also `H2`, `O2`, `N2`, `NH3`) is mL of gas, bubbled through the contents. |
| `transfer(from, to, mL or "all")` | Pours or pipettes liquid; `"all"` also takes loose solids. |
| `empty(obj)` | Throws the contents away; on a gas syringe, lets the gas out. |

Your own substances (molecular compounds that dissolve without splitting into ions, or not at all):

| Call | |
| --- | --- |
| `substance("Glucose")` | From a preset: `Glucose`, `Fructose`, `Urea`, `Glycerol`, `Sulfur dioxide`, `Chlorine`, `Methane`, `Naphthalene`. Returns its reagent id. |
| `substance({ name, formula?, M?, state?, rho?, solubility?, miscible?, dHf?, dHsol?, rotation?, color? })` | `M` (g/mol) comes from the formula when left out. `state` is `"s"`, `"l"` or `"g"`. A gas is added in mL at 25 °C and bubbles through: what the water holds dissolves (less when warm), the rest leaves through a tube or into the room. `solubility` is g per 100 g water at 25 °C, `null` for insoluble. A liquid mixes with water in any ratio unless you give a solubility. `dHf` is ΔHf° of the pure substance and `dHsol` the heat taken in when 1 mol dissolves, both kJ/mol. `rotation` is the specific rotation [α]D for the polarimeter. `color` is `0xRRGGBB`. |
| `editSubstance(name, patch)`, `removeSubstance(name)`, `substances` | |

Reactions you write (they run in every scene, wherever their reactants meet):

| Call | |
| --- | --- |
| `reaction({ name?, equation, k?, Ea?, dG?, on? })` | Returns `{ id, balanced, massOffG, chargeOff, dH }`. Warns when unbalanced. |
| `editReaction(nameOrId, { on?, k?, Ea?, dG?, name? })`, `removeReaction(nameOrId)`, `reactions` | |

The rate is `k(T) × [A]^a × [B]^b` in mol/(L s), with `k(T)` from `k` at 25 °C and `Ea` (Arrhenius). Each
reactant's order is its coefficient unless you give one: pass `left: [{ sp, n, o }]` with `o` from 0 to 10.
`dG` (kJ/mol, 25 °C) is optional. With it the reaction also runs back, at `k/K` with the product coefficients
as orders, and settles where `Q = K`; `K = exp(-dG/RT)` at 25 °C and follows the temperature through the
reaction's ΔH (van 't Hoff). Without it, or when a product is a gas, the reaction only runs forward.

An equation reads `"2 H2O2 -> 2 H2O + g:O2"`: coefficients are optional, terms are joined by `" + "` with
spaces, and the arrow is `->`. The rate is `k` (at 25 °C) times the product of the reactant concentrations
in mol/L, in mol/(L s); `Ea` (kJ/mol) makes it faster when hot. Heat follows from the ΔHf of each species.
Species are named:

| Form | Example | |
| --- | --- | --- |
| dissolved | `Ag+`, `Cu2+`, `NH3`, `H+`, `OH-`, `H2O` | A dissolved species or component. |
| solid or pure liquid | `ph:AgCl` or `AgCl(s)`, `ph:EtOH(l)` | `ph:` and the phase id. |
| gas | `g:CO2` or `CO2(g)` | Gases can only be products. |
| your substance | `Glucose`, `Glucose(aq)`, `Glucose(s)` | The name alone means dissolved. |

`catalog species` lists every name. When a name is ambiguous the error says which ids it could be.

Reading results:

| Call | Returns |
| --- | --- |
| `snapshot({ scene?, t? })` | Every object at a time (default: the current scene and time). |
| `read(obj, { scene?, t? })` | One object. |
| `end(scene?)` | The snapshot at the end of a scene (default: the last). |
| `series(obj, quantity, { scene?, from?, to?, every? })` | `[{ t, value }]`. Quantities: `pH`, `tempC`, `volumeML`, `massG`, `reading`, a dissolved species (mol/L), an undissolved phase (g), or a gas (mL released). |
| `steps(scene?)` | `[{ id, t, step, op }]` with a plain English `step`. |
| `objects()` | Every object placed, with its label and alias. |
| `warnings` | Notes on calls that worked but may not do what was meant (an overflow, an empty source, an unbalanced equation, a step put before later ones). |

An object in a snapshot:

```jsonc
{
  "id": 3, "name": "Erlenmeyer flask 1", "kind": "erlenmeyer", "variant": "250", "role": "container",
  "x": 0, "y": 1, "rot": 0, "on": "Burette on stand 1", "settings": {},
  "contents": {
    "volumeML": 48.9, "massG": 49.4, "tempC": 25.08, "pH": 2.592, "boiling": false, "spilledML": 0,
    "colour": "#cee5f6", "waterML": 48.1,
    "dissolved": [{ "species": "Na+", "name": "Na+", "M": 0.0485 }, ...],
    "undissolved": [{ "phase": "AgCl", "name": "Silver chloride", "formula": "AgCl", "g": 0.143 }],
    "gasReleasedML": { "CO2": 12.4 }
  },
  "reading": { "value": 2.59, "unit": "pH", "text": "pH 2.59" }   // devices and probes only
}
```

`reading` is what the device shows: grams on a balance, °C, pH or mS/cm on a probe, the burette scale (mL
from the top mark), collected gas on a syringe (its text names each gas: `48.0 mL (H2 48.0)`), distillate flow on a condenser, plate or water temperature on
a heater or bath, rpm on a centrifuge, and A, NTU, degrees or nD on an instrument (`value` is null while there
is no sample to read).

Mistakes throw `LabError` with `reason` and, when it helps, `hint`. Every check the app makes when you drag
things is made here too: a beaker does not go on a beaker, a probe goes into liquid, a reagent needs a
vessel, a heater has a maximum, and so on.

## Scripts (JSON)

A script is the whole experiment in one document. `npm run lab -- run script.json` builds it in order
(substances, reactions, then each scene's steps) and reports on it.

```json
{
  "title": "Glucose fermentation",
  "substances": ["Glucose"],
  "reactions": [
    { "name": "Fermentation", "equation": "Glucose -> 2 C2H5OH + 2 g:CO2", "k": 0.00001, "Ea": 40 }
  ],
  "scenes": [
    {
      "name": "Dissolve", "length": 60,
      "steps": [
        { "do": "place", "kind": "hotplate", "as": "plate" },
        { "do": "place", "kind": "erlenmeyer", "variant": "250", "on": "plate", "as": "flask" },
        { "do": "add", "obj": "flask", "reagent": "water", "amount": 100 },
        { "do": "add", "obj": "flask", "reagent": "Glucose", "amount": 9 },
        { "do": "stir", "obj": "plate" }
      ]
    },
    {
      "name": "Ferment", "length": 600,
      "steps": [
        { "do": "place", "kind": "syringe", "as": "syringe" },
        { "do": "tube", "from": "flask", "to": "syringe" },
        { "t": 30, "do": "heat", "obj": "plate", "celsius": 37 }
      ]
    }
  ],
  "report": {
    "at": [{ "scene": 1, "t": 300, "objects": ["flask", "syringe"] }],
    "series": [{ "obj": "syringe", "quantity": "reading", "scene": 1, "every": 60 }]
  }
}
```

Each step has `do` and, optionally, `t` (seconds into its scene; left out, it keeps the time of the step
before, starting at 0). Its other keys are the API arguments:

| `do` | Keys |
| --- | --- |
| `place` | `kind`, `variant`, `x`, `y`, `rot`, `on`, `as` |
| `move` | `obj`, `x`, `y`, `on` |
| `rotate` | `obj`, `rot` |
| `remove`, `empty`, `tare` | `obj` |
| `add` | `obj`, `reagent`, `amount` |
| `transfer` | `from`, `to`, `mL` (a number or `"all"`) |
| `heat` | `obj`, `celsius` |
| `stir` | `obj`, `on` (default true) |
| `valve` | `obj`, `mLps` |
| `spin` | `obj`, `rpm` |
| `wavelength` | `obj`, `nm` |
| `tube` | `from`, `to`, `as` |
| `removeTube` | `tube` |
| `wait` | `s`: moves the time on |

`report.at` lists snapshots to take (`t` left out means the end of that scene; `objects` narrows it). With
no `report.at`, the result has the end of every scene. A mistake stops the run with its place in the script,
for example `"where": "scenes[0].steps[3] (add)"`. The examples in [`examples/`](examples) run in the tests,
so they stay correct.

**Open file reads scripts too.** The app's **Open file** takes a script as well as an experiment file, so an
agent that cannot run code can write a script by hand and the person opens it directly. A mistake in the
script shows in the status bar with its place, for example `scenes[0].steps[3] (add): ...`. Pasting the JSON
(Ctrl+V on the main menu) does the same, for an agent that can give text but not a file.

**The agent guide.** [`src/api/guide.md`](src/api/guide.md) is the text agents read: the script format, the
rules that trip them up, and the lists of apparatus, reagents and species filled in from the catalog. It is
served as `public/llms.txt` and placed, hidden from people, in the page (`index.html`, built in by
`vite.config.ts`). After you change the guide or anything the catalog lists, run
`npm run lab -- guide --out public/llms.txt`; a test fails until `public/llms.txt` matches.

## Tips for agents

- Start with `catalog`. Do not guess reagent ids or sizes; the error hints list them, but a catalog read is cheaper.
- Give every object a name with `as`. It is easier than counting labels.
- Check `warnings` and `failed` after every run. An empty `failed` list means every step applied.
- Use `series` to find when something happens (an endpoint, a boiling point) and then `read` that moment.
- To make the result visible to a person, save it with `--out` or `toJSON()`; they open it with **Open file**.
- Rates of reactions you write are yours to choose. Start small (k around 1e-4) and look at `series`
  before raising them; a gas syringe fills at 100 mL.

## What the simulation covers

Dissolving and precipitation with solubility products, acid base equilibria with weak acids and bases,
pH and indicator colours, ammine and hydroxo complexes, metals displacing ions and dissolving in acid,
heat of solution and reaction with temperature following from enthalpy, heating, stirring, boiling,
evaporation, distillation of water and ethanol, thermal decomposition of some salts, gas collection
through tubes, filtering and centrifuging, light absorption (three absorption bands per species, from the
colour model, plus scattering by suspended solids), conductivity from limiting ionic conductivities,
optical rotation and refractive index, and reactions and substances you define. Substances you define do not change the pH and do
not evaporate. Values are at 25 °C from standard tables, corrected for temperature where the model allows.

## Layout

| Path | |
| --- | --- |
| `src/chem` | Chemistry data and the mixture model (solubility, speciation, heat, reactions). |
| `src/sim` | The bench, steps, time stepping, the scene timeline and file checks. |
| `src/apparatus` | Apparatus kinds, sizes and shapes. |
| `src/api` | The headless lab: `lab.ts` (API), `script.ts` (JSON scripts), `cli.ts` (command line). |
| `src/model`, `src/ui`, `src/board`, `src/art` | The app: state, interface, drawing, pixel art. |
| `examples` | Lab scripts. |
