// The headless lab, for scripts and agents. See README.md.
export { catalog, describeStep, Lab, LabError, measure } from './lab';
export type { Contents, ObjectState, PlaceOptions, ReactionSpec, Ref, Snapshot, SubstanceSpec, Warning } from './lab';
export { agentGuide } from './guide';
export { runScript, ScriptError } from './script';
export type { Script, ScriptResult, Step } from './script';
export { molarMass, PRESETS } from '../chem/substances';
export type { CustomSubstance } from '../chem/substances';
export type { CustomReaction, Term } from '../chem/custom';
export type { Experiment, Scene } from '../sim/timeline';
export type { Op, OpBody } from '../sim/world';
