// What a step does, in words: in the step list, and in the bubbles of the whole-experiment playback.
import { KIND } from '../apparatus/registry';
import { REAGENT } from '../chem/reagents';
import { getLang, josa, t } from '../i18n';
import type { Experiment } from '../sim/timeline';
import type { Op } from '../sim/world';
import { labelOf } from './labels';

function describeEn<T>(op: Op, exp: Experiment, R: (id: string) => T): (string | T)[] {
  const L = (id: number) => labelOf(exp, id);
  switch (op.type) {
    case 'place':
      return [`Place ${L(op.obj)}${op.on !== null ? ' on ' + L(op.on) : ''}`];
    case 'move':
      return [op.on !== null ? `Put ${L(op.obj)} on ${L(op.on)}` : `Move ${L(op.obj)}`];
    case 'rotate':
      return [`Turn ${L(op.obj)}`];
    case 'remove':
      return [`Remove ${L(op.obj)}`];
    case 'set': {
      if (op.key === 'stopper') return [`${op.value ? 'Stopper' : 'Unstopper'} ${L(op.obj)}`];
      if (op.key === 'popAtm') return [`Stopper limit ${op.value} atm`];
      const names: Record<string, string> = { heat: placedKind(exp, op.obj) === 'bath' ? 'Bath' : 'Heat', stir: 'Stir', valve: 'Flow', spin: 'Spin', wavelength: 'Wavelength' };
      const units: Record<string, string> = { heat: ' °C', valve: ' mL/s', spin: ' rpm', wavelength: ' nm' };
      const v = op.key === 'stir' ? (op.value ? 'on' : 'off') : op.value + (units[op.key] ?? '');
      return [`${names[op.key] ?? op.key} ${v}`];
    }
    case 'tare':
      return [placedKind(exp, op.obj) === 'spectro' ? `Blank ${L(op.obj)}` : `Tare ${L(op.obj)}`];
    case 'add': {
      const r = REAGENT[op.reagent];
      return [`Add ${op.amount} ${r?.unit ?? ''} `, R(op.reagent), ` to ${L(op.obj)}`];
    }
    case 'transfer':
      return [`${op.mL < 0 ? 'Pour all' : op.mL + ' mL'} ${L(op.from)} to ${L(op.to)}`];
    case 'empty':
      return [`Empty ${L(op.obj)}`];
    case 'link':
      return [`Tube ${L(op.a)} to ${L(op.b)}`];
    case 'unlink':
      return ['Remove tube'];
  }
}

/** The step in Korean: object first, then where it goes, then the action. */
function describeKo<T>(op: Op, exp: Experiment, R: (id: string) => T): (string | T)[] {
  const L = (id: number) => labelOf(exp, id);
  const into = (obj: number, host: number) =>
    KIND[placedKind(exp, obj)]?.role === 'probe'
      ? `${josa(L(obj), '을')} ${L(host)}에 꽂기`
      : `${josa(L(obj), '을')} ${L(host)} 위에 올리기`;
  switch (op.type) {
    case 'place':
      return [op.on !== null ? into(op.obj, op.on).replace(/올리기$/, '놓기') : `${L(op.obj)} 놓기`];
    case 'move':
      return [op.on !== null ? into(op.obj, op.on) : `${L(op.obj)} 옮기기`];
    case 'rotate':
      return [`${L(op.obj)} 돌리기`];
    case 'remove':
      return [`${L(op.obj)} 치우기`];
    case 'set': {
      if (op.key === 'stopper') return [`${L(op.obj)} 마개 ${op.value ? '닫기' : '열기'}`];
      if (op.key === 'popAtm') return [`마개 한계 압력 ${op.value} atm`];
      if (op.key === 'stir') return [op.value ? '교반 켜기' : '교반 끄기'];
      if (op.key === 'heat') return [placedKind(exp, op.obj) === 'bath' ? (op.value ? `수조 ${op.value} °C` : '수조 끄기') : `가열 ${op.value} °C`];
      if (op.key === 'spin') return [op.value ? `원심분리 ${op.value} rpm` : '원심분리 멈추기'];
      if (op.key === 'wavelength') return [`파장 ${op.value} nm`];
      if (op.key === 'valve') return [`유량 ${op.value} mL/s`];
      return [`${op.key} ${op.value}`];
    }
    case 'tare':
      return [placedKind(exp, op.obj) === 'spectro' ? `${L(op.obj)} 바탕 보정` : `${L(op.obj)} 영점 맞추기`];
    case 'add': {
      const r = REAGENT[op.reagent];
      const amount = r?.unit === 'drops' ? `${op.amount}방울` : `${op.amount} ${r?.unit ?? ''}`;
      return [`${L(op.obj)}에 `, R(op.reagent), ` ${amount} 넣기`];
    }
    case 'transfer':
      return [op.mL < 0 ? `${josa(L(op.from), '을')} ${L(op.to)}에 모두 붓기` : `${L(op.from)}에서 ${josa(L(op.to), '로')} ${op.mL} mL 옮기기`];
    case 'empty':
      return [`${L(op.obj)} 비우기`];
    case 'link':
      return [`${L(op.a)}에서 ${josa(L(op.b), '로')} 관 잇기`];
    case 'unlink':
      return ['관 빼기'];
  }
}

export const placedKind = (exp: Experiment, obj: number) => {
  for (const s of exp.scenes) for (const o of s.ops) if (o.type === 'place' && o.obj === obj) return o.kind;
  return '';
};

/** The step's words, with the reagent's name made by R. */
export const describeParts = <T,>(op: Op, exp: Experiment, R: (id: string) => T): (string | T)[] =>
  getLang() === 'ko' ? describeKo(op, exp, R) : describeEn(op, exp, R);

/** A reagent's name as plain text. */
export const reagentText = (id: string) => {
  const r = REAGENT[id];
  if (id.startsWith('my:')) return r ? r.name : t('Deleted substance');
  return t(r?.label ?? id);
};

/** The step's words as plain text. */
export const describeText = (op: Op, exp: Experiment) => describeParts(op, exp, reagentText).join('');

/** The object a step acts on: what is placed, filled, set; where a pour goes. */
export const opTarget = (op: Op): number | null => ('obj' in op ? op.obj : op.type === 'transfer' ? op.to : op.type === 'link' ? op.b : null);
