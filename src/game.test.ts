import { describe, expect, it } from 'vitest';
import {
  defaultSave,
  evaluate,
  formatDuration,
  generatePuzzle,
  parseSave,
  solve24,
  updateStreakBest,
  updateTimeBest,
  validateExpression,
} from './game';

describe('求解器', () => {
  it('经典组合能求出解', () => {
    expect(solve24([3, 3, 8, 8])).not.toBeNull();
    expect(solve24([1, 2, 3, 4])).not.toBeNull();
    expect(solve24([4, 6, 8, 10])).not.toBeNull();
  });

  it('无解组合返回 null', () => {
    expect(solve24([1, 1, 1, 1])).toBeNull();
  });

  it('生成的题目保证有解且数字在 1-13', () => {
    for (let round = 0; round < 30; round += 1) {
      const puzzle = generatePuzzle();
      expect(puzzle).toHaveLength(4);
      for (const value of puzzle) {
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(13);
        expect(Number.isInteger(value)).toBe(true);
      }
      expect(solve24(puzzle)).not.toBeNull();
    }
  });

  it('求解结果代入原式等于 24', () => {
    const puzzle = [3, 3, 8, 8];
    const solution = solve24(puzzle);
    expect(solution).not.toBeNull();
    expect(Math.abs(evaluate(solution!) - 24)).toBeLessThan(1e-9);
  });
});

describe('表达式校验', () => {
  it('正确答案通过校验', () => {
    const result = validateExpression('(3+3)*(8-4)', [3, 3, 8, 4]);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(24);
  });

  it('不是 24 的合法算式判定失败', () => {
    const result = validateExpression('3+3+8+4', [3, 3, 8, 4]);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(18);
  });

  it('数字必须各用一次', () => {
    expect(validateExpression('3*8', [3, 3, 8, 4]).ok).toBe(false);
    expect(validateExpression('3*8*1*1', [3, 3, 8, 4]).error).toContain('恰好用一次');
    expect(validateExpression('(3+3)*(8-2)', [3, 3, 8, 4]).ok).toBe(false);
  });

  it('非法字符与结构被拒绝', () => {
    expect(validateExpression('3&8*3/4', [3, 3, 8, 4]).ok).toBe(false);
    expect(validateExpression('3+*8*3*4', [3, 3, 8, 4]).ok).toBe(false);
    expect(validateExpression('(3+3)*(8-4', [3, 3, 8, 4]).ok).toBe(false);
    expect(validateExpression('', [3, 3, 8, 4]).ok).toBe(false);
  });

  it('除以零判负且不崩溃', () => {
    const result = validateExpression('(3-3)+(8/0)+24-24+4-4+3-3', [3, 3, 8, 4]);
    expect(result.ok).toBe(false);
  });

  it('支持中文乘除号', () => {
    const result = validateExpression('(3+3)×(8-4)', [3, 3, 8, 4]);
    expect(result.ok).toBe(true);
  });
});

describe('计分与计时', () => {
  it('连对最佳只升不降', () => {
    let save = defaultSave();
    save = updateStreakBest(save, 3);
    expect(save.bestStreak).toBe(3);
    save = updateStreakBest(save, 2);
    expect(save.bestStreak).toBe(3);
    save = updateStreakBest(save, 5);
    expect(save.bestStreak).toBe(5);
  });

  it('最快用时只降不升', () => {
    let save = defaultSave();
    save = updateTimeBest(save, 30_000);
    expect(save.bestTimeMs).toBe(30_000);
    save = updateTimeBest(save, 40_000);
    expect(save.bestTimeMs).toBe(30_000);
    save = updateTimeBest(save, 12_000);
    expect(save.bestTimeMs).toBe(12_000);
  });

  it('计时格式化与空值', () => {
    expect(formatDuration(null)).toBe('— —');
    expect(formatDuration(65_000)).toBe('01:05');
  });
});

describe('存档', () => {
  it('空与损坏存档安全回退', () => {
    expect(parseSave(null)).toEqual(defaultSave());
    expect(parseSave('{bad')).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: 9 }))).toEqual(defaultSave());
  });

  it('合法字段保留', () => {
    const raw = JSON.stringify({ version: 1, bestStreak: 7, bestTimeMs: 8_000 });
    expect(parseSave(raw)).toEqual({ version: 1, bestStreak: 7, bestTimeMs: 8_000 });
  });
});
