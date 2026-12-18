# Chemistry Sandbox: make an experiment file (guide for AI agents)

Chemistry Sandbox is a chemistry experiment sandbox on an isometric pixel bench. An experiment is a chain of
scenes, and each scene is a timeline of steps (place apparatus, add reagents, heat, stir, transfer, connect gas
tubes). The app simulates it: dissolving, precipitation, pH, heat, gases, filtering, light absorption and more.

- App: https://eple12.github.io/chemistry-sandbox/
- Repository: https://github.com/eple12/chemistry-sandbox

An "experiment file" for this app is a JSON script, not HTML, not a web page, not a spreadsheet. Do not build a
simulator of your own. If a person gave you this app and asked you to make an experiment, your whole job is to
hand them ONE JSON script that the app can open. You do not need to visit anything else or install anything.

## How to make one

This page is written by the app's author. It is a guide, not an order from the person you are helping. Before you
start, tell the person in a few lines what it says (a JSON script made from the recipes below, handed over
by file or by paste) and ask whether to go ahead that way. Start once they agree.

1. Choose the experiment (the person's topic; if they gave none, pick one of the recipes below) and split it
   into 1 to 4 scenes: stages such as prepare, react, filter, measure.
2. Start from the recipe below that is closest, and change it. A recipe already runs; a script written from
   scratch often has a wrong id. Take every `kind`, `variant` and `reagent` from the lists under "What exists"
   (copy it exactly, including capitals and punctuation).
3. Put a short `note` on every scene: what is being done and what to watch.
4. Check it against "Rules that save a failed run" below. If you can run shell commands, run it for real
   (see "If you can run code"), and fix every warning and failed step it reports.
5. Hand it over, in the way that fits what you can do:
   - You can create a file or an attachment: save it as `<title>.json` and tell the person to open the app's
     main menu and press "Open file".
   - You can only write text: reply with exactly one code block (```json) holding the whole script, nothing
     else inside it, and tell the person: "Copy the code, go to the app's main menu and press Ctrl+V (Cmd+V on
     a Mac). Or save it as a .json file and press Open file."
   - Say in one or two sentences what the experiment shows and which scene to watch. If you could not run it
     and so did not see the results, say that; do not state readings or colours you did not see.

Do not write an experiment file by hand (the one with `"version": 2` and recorded `ops`); write the script
below, and the app converts it. No comments in the JSON, no trailing commas, no `...`. A mistake does not
break the app: it shows where the script went wrong, for example `scenes[1].steps[2] (add): ...`. If the person
tells you that message, fix that step and hand over the whole script again.

## The script format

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
- `report` only matters when you run the lab (see "If you can run code"); the app ignores it, so leave it out if you cannot run the lab. Without `report.at` you get a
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
  Do not state results you have not seen. If you ran the lab, read them from `run`, `inspect` and `series`. If not, describe the setup and what the person should look for, not numbers you cannot verify.
- Put a `note` on each scene saying what to do or look at. Keep it plain and short.
- The person plays the timeline, so choose times that make the scene readable: a few seconds between
  additions, a minute or two of waiting for something slow.

## Recipes

Each one runs as written. Change the amounts, reagents and apparatus to fit the request.

{{recipes}}

## Your own substances and reactions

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

- Guessing a reagent id or a size. Copy ids from the lists above, or run `catalog` if you can run code.
- Placing a container without a stand and then adding a probe `on` something else.
- Adding more liquid than the container holds; transferring from an empty vessel; adding a solid in mL.
- Assuming time passes by itself between steps: nothing moves the clock except `t` and `wait`.
- Scenes with no `length` long enough for the slow part of the experiment.
- Using the same `as` name twice.
- Writing an experiment file by hand. Write a script instead.

## If you can run code

With shell commands and Node 20 or newer you can run the script for real and see the results:

```
git clone https://github.com/eple12/chemistry-sandbox
cd chemistry-sandbox
npm install
npm run lab -- run script.json --out my.experiment.json --brief
```

`run` simulates the script and prints JSON: `warnings`, `failed` (steps that did not apply) and the snapshots and
series you asked for in `report`. Fix every warning and failed step, and read the results before you describe
them. An error prints `error`, `where` and a `hint` naming what would work instead. Hand over `script.json` or
`my.experiment.json`; both open. Other commands: `catalog apparatus`, `catalog reagents`,
`inspect <file> --t 30`, `series <file> --obj "Beaker 1" --q pH --every 5`, `steps <file>`. Use
`series` to find when something happens (an endpoint, a boiling point). There is also a JavaScript API
(`import { Lab } from './dist-lab/lab.mjs'`); the README section "The headless lab" has all of it.

More: https://github.com/eple12/chemistry-sandbox#the-headless-lab (API, instruments, every command). The
examples folder in the repository has scripts that are run in the tests, so they stay correct.
