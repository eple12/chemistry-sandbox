import { afterEach, describe, expect, it } from 'vitest';
import { josa, setLang, t } from './i18n';
import { tutorialExperiment } from './model/tutorial';
import { checkExperiment } from './sim/validate';

afterEach(() => setLang('en'));

describe('Korean text', () => {
  it('picks the particle that fits the word', () => {
    expect(josa('비커 1', '을')).toBe('비커 1을');
    expect(josa('비커 2', '을')).toBe('비커 2를');
    expect(josa('시험관 3', '로')).toBe('시험관 3으로');
    expect(josa('비커 1', '로')).toBe('비커 1로');
    expect(josa('비커 10', '을')).toBe('비커 10을');
    expect(josa('삼각 플라스크', '로')).toBe('삼각 플라스크로');
    expect(josa('뷰렛', '을')).toBe('뷰렛을');
    expect(josa('온도계', '을')).toBe('온도계를');
  });

  it('fills templates with particles only in Korean', () => {
    expect(t('To {x}', { x: 'Beaker 2' })).toBe('To Beaker 2');
    setLang('ko');
    expect(t('To {x}', { x: '시험관 3' })).toBe('시험관 3으로');
    expect(t('Beaker')).toBe('비커');
    expect(t('Not in the table')).toBe('Not in the table');
  });

  it('has no middle dots', () => {
    setLang('ko');
    const exp = tutorialExperiment();
    const text = [exp.title, ...exp.scenes.flatMap((s) => [s.name, s.note ?? ''])].join(' ');
    expect(text).not.toMatch(/[\u00b7\u2027\u30fb]/);
    expect(exp.scenes[0].name).toBe('무게 달기');
    expect(checkExperiment(JSON.parse(JSON.stringify(exp)))).toEqual(exp);
  });
});
