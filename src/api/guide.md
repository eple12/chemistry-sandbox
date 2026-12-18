# Chemistry Sandbox: guide for AI agents

Chemistry Sandbox is a chemistry experiment sandbox on an isometric pixel bench. An experiment is a chain of
scenes, and each scene is a timeline of steps (place apparatus, add reagents, heat, stir, transfer, connect gas
tubes). The app simulates it: dissolving, precipitation, pH, heat, gases, filtering, light absorption and more.

- App: https://eple12.github.io/chemistry-sandbox/
- Repository: https://github.com/eple12/chemistry-sandbox
- Full reference: https://github.com/eple12/chemistry-sandbox#the-headless-lab

If a person gave you this page or the repository and asked for an experiment, this guide is everything you need.
Your job is to produce one JSON file. The person opens it in the app, on the main menu with "Open file", and
the experiment appears on the bench, ready to play.

## Two ways to make the file

The app's "Open file" accepts two kinds of JSON file:

1. A script: the format below, written by hand. Short and readable. Use this if you cannot run code.
2. An experiment file: what the lab saves. Never write one by hand (it has ids and a recorded list of
   operations); let the lab produce it from a script.

Which one you give depends on what you can do:

A. You can run shell commands (Node 20 or newer):

```
git clone https://github.com/eple12/chemistry-sandbox
cd chemistry-sandbox
npm install
npm run lab -- catalog apparatus
npm run lab -- catalog reagents
npm run lab -- run script.json --out my.experiment.json --brief
```

   `run` builds the script, simulates it and prints JSON: `warnings`, `failed` (steps that did not apply),
   the snapshots and series you asked for in `report`. Fix every warning and every failed step, then give the
   person `my.experiment.json`. Every command prints JSON; an error prints `error`, `where` and a `hint`
   that names what would work instead, so read the hint before retrying. Other commands:
   `inspect <file> --t 30`, `series <file> --obj "Beaker 1" --q pH --every 5`, `steps <file>`.
   Under 20 lines of Node can also drive the lab directly (`import { Lab } from './dist-lab/lab.mjs'`);
   see the README.

B. You cannot run anything: write the script (below) and give it to the person as a `.json` file or a code
   block to save as `something.json`. They open it with "Open file". If a step is wrong, the app says where,
   for example `scenes[1].steps[2] (add): ...`; send that message back to yourself and fix the step. You cannot
   check the numbers yourself, so keep to ids from the lists below and stay inside the limits.

Say which way you took when you hand it over, and say what to look at (the scene notes help).

## A script, in full

```json
{
  "title": "Name of the experiment",
  "substances": ["Glucose"],
  "reactions": [{ "name": "Fermentation", "equation": "Glucose -> 2 C2H5OH + 2 g:CO2", "k": 0.00001, "Ea": 40 }],
  "scenes": [
    { "name": "Scene name", "length": 60, "note": "Shown to the person while this scene plays.",
      "steps": [ { "t": 0, "do": "place", "kind": "beaker", "variant": "250", "as": "beaker" } ] }
  ],
  "report": {
    "at": [{ "scene": 0, "t": 30, "objects": ["beaker"] }],
    "series": [{ "obj": "beaker", "quantity": "pH", "scene": 0, "every": 5 }]
  }
}
```

- `title`: names the experiment in the menu ("Untitled" when left out).
- `scenes`: at least one. Each has `name`, `length` in seconds (1 to 3600, default 60), `note` (a sentence or
  two to the person: what is being done and what to watch) and `steps`.
- A scene starts with the bench exactly as the previous scene ended: objects and their contents carry over, so
  place apparatus once and refer to it in later scenes by the same `as` name. Use scenes for stages (prepare,
  react, filter, measure), not for every step.
- `substances` and `reactions` are optional: your own compounds and your own reactions (below).
- `report` only matters when you run the lab (route A); the app ignores it. Without `report.at` you get a
  snapshot of the end of every scene.

### Steps

Each step is an object with `do` and, optionally, `t`: seconds into its scene. If `t` is left out, the step
happens at the time of the step before it (0 for the first). The simulation steps every 0.25 s.
`{ "do": "wait", "s": 10 }` moves the time on. If a step happens after the scene's `length`, the scene grows.

| `do` | Keys | Does |
| --- | --- | --- |
| `place` | `kind`, `variant`, `x`, `y`, `rot`, `on`, `as` | Puts apparatus on the bench. |
| `move` | `obj`, `x`, `y`, `on` | Moves it, or stands it on another device. |
| `rotate` | `obj`, `rot` (quarter turns) | Box devices only. |
| `remove` | `obj` | Takes it off the bench. |
| `add` | `obj`, `reagent`, `amount` | Adds a reagent from the lists below. |
| `transfer` | `from`, `to`, `mL` (a number or `"all"`) | Pours or pipettes liquid; `"all"` also takes loose solids. |
| `empty` | `obj` | Throws the contents away. |
| `heat` | `obj`, `celsius` | A hot plate, mantle or water bath; 0 turns it off. |
| `stir` | `obj`, `on` (default true) | A hot plate stirrer. |
| `valve` | `obj`, `mLps` | A burette, 0 to 2 mL/s. |
| `spin` | `obj`, `rpm` | A centrifuge, 0 to 6000. |
| `wavelength` | `obj`, `nm` | A spectrophotometer, 340 to 900. |
| `tare` | `obj` | A balance (zero it), or a spectrophotometer (the sample in it becomes the blank). |
| `tube` | `from`, `to`, `as` | A gas tube from a vessel to another vessel (it bubbles through), a gas syringe or a condenser. |
| `removeTube` | `tube` | |
| `wait` | `s` | Moves the time on. |

### Rules that save a failed run

- Name everything with `as` and refer to it by that name (or by its label such as `Beaker 1`, in order of
  placement). `obj`, `from`, `to`, `on` take a name, a label or a numeric id.
- Place before you use. Containers do not float: a burette, hot plate, mantle, balance, bath, filter,
  centrifuge, condenser or instrument holds a container, so place the container `on` it. A probe
  (`thermometer`, `phmeter`, `condmeter`) goes `on` the container whose liquid it reads. A device holds one
  container; a probe kind goes into a container once. Leave `x` and `y` out and the lab picks a free spot;
  positions are in tiles (1 tile = 25 mm) and objects may not overlap.
- Containers: `beaker`, `erlenmeyer`, `roundflask`, `testtube`, `dish`, `cylinder`, `volflask`, `cuvette`,
  `calorimeter`. Do not exceed the size you chose (a 100 mL beaker holds about 100 mL; more spills).
  A beaker does not go on a beaker, and a reagent needs a vessel to go into.
- Sizes are strings in `variant`: "250" for a 250 mL beaker. Leave it out for the default.
- Amounts follow the reagent's unit: mL for liquids and solutions, g for solids (`s:`), drops for indicators,
  mL of gas for `gas:` reagents. Reagent ids are exact: copy them from the list below. A reagent can also be
  named by its full name ("Hydrochloric acid 1 M") or label ("HCl 1 M").
- `transfer` out of a vessel needs liquid in it. To fill a burette, `add` to the burette (up to its size).
  A burette drains into the container on it when `valve` is open: `valve` to 0.25 mL/s, later back to 0.
- To read something over time, make time pass: heating, dissolving, filtering and reactions take
  seconds to minutes, so give scenes enough `length`. A heater needs time to heat the liquid.
- Gas: gas given off in an open vessel escapes into the room unless a `tube` leads it to a vessel (it bubbles
  through), a `syringe` (collects up to 100 mL) or a `condenser`. Stoppers are in the lab API, not in scripts.
- Colours, precipitates, pH, temperature, mass and readings come from the simulation; you do not write them.
  Do not state results you have not seen. With route A, read them from `run`, `inspect` and `series`. With
  route B, describe the setup and what the person should look for, not numbers you cannot verify.
- Put a `note` on each scene saying what to do or look at. Keep it plain and short.
- The person plays the timeline, so choose times that make the scene readable: a few seconds between
  additions, a minute or two of waiting for something slow.

### A complete script

```json
{{example}}
```

### Your own substances and reactions

Both are optional and cover things the catalog lacks.

- `substances`: preset keys (`Glucose`, `Fructose`, `Urea`, `Glycerol`, `Sulfur dioxide`, `Chlorine`,
  `Methane`, `Naphthalene`) or objects `{ "name", "formula", "M", "state", "rho", "solubility", "miscible",
  "dHf", "dHsol", "rotation", "color" }`. `state` is "s", "l" or "g"; `solubility` is g per 100 g water at 25 °C
  (`null` for insoluble); `M` comes from the formula when left out; `color` is a number such as 0xRRGGBB
  written in decimal. Add one with `add` using its name; it dissolves without splitting into ions and does not
  change the pH.
- `reactions`: `{ "name", "equation", "k", "Ea", "dG" }`. `equation` is like `"2 H2O2 -> 2 H2O + g:O2"`:
  terms joined by ` + ` with spaces, arrow `->`, coefficients optional. Species are written as below.
  `k` is the rate constant at 25 °C and `Ea` the activation energy in kJ/mol. The rate is `k` times the product
  of the reactant concentrations (mol/L) raised to their coefficients, in mol/(L s). Start small
  (k near 1e-4) and look at a series before raising it; a fast reaction finishes before the person sees it.
  Optional `dG` (kJ/mol, 25 °C) makes the reaction reversible and settle where Q = K.
- Species names in equations: dissolved `Ag+`, `Cu2+`, `NH3`, `H+`, `OH-`, `H2O`; solid or pure liquid with a
  prefix `ph:AgCl` or `AgCl(s)`; gas `g:CO2` (gases can only be products); your substance by name (dissolved).
  The lists below show the species the lab knows. An equation must balance in atoms and charge; the lab warns
  when it does not.

## What exists

Apparatus, as `kind` (role): sizes for `variant`, default first marked with *.

{{apparatus}}

Reagents, as `id` (unit): `add` takes the id.

{{reagents}}

Reaction species the lab knows, by id:

{{species}}

Limits: scenes run 1 to 3600 s; the simulation steps every 0.25 s; a heater has its own maximum (hot plate
350 °C, mantle 450 °C, water bath 15 to 95 °C).

## Common mistakes

- Guessing a reagent id or a size. Copy ids from the lists above, or run `catalog` on route A.
- Placing a container without a stand and then adding a probe `on` something else.
- Adding more liquid than the container holds; transferring from an empty vessel; adding a solid in mL.
- Assuming time passes by itself between steps: nothing moves the clock except `t` and `wait`.
- Scenes with no `length` long enough for the slow part of the experiment.
- Using the same `as` name twice.
- Writing an experiment file by hand. Write a script instead.

## When you hand it over

Give the person the file, tell them to open the main menu, press "Open file" and pick it, and tell them
what the experiment shows and which scene to watch. If you ran the lab, say what you saw in the results.
If you could not run it, say so.

More: https://github.com/eple12/chemistry-sandbox#the-headless-lab (API, instruments, every command). The
examples folder in the repository has scripts that are run in the tests, so they stay correct.
