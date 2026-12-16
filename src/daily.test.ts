import { describe, expect, it } from 'vitest';
import { dailyPuzzle, utc8Date } from './daily';
import { solve24 } from './game';

describe('UTC+8 每日题', () => {
  it('UTC+8 午夜切换日期', () => {
    expect(utc8Date(new Date('2026-12-15T15:59:59Z'))).toBe('2026-12-15');
    expect(utc8Date(new Date('2026-12-15T16:00:00Z'))).toBe('2026-12-16');
  });

  it('同一天任何时间生成相同题目', () => {
    expect(dailyPuzzle(new Date('2026-12-15T16:00:00Z'))).toEqual(dailyPuzzle(new Date('2026-12-16T15:59:59Z')));
  });

  it('连续 31 天的题目均有解且数字合法', () => {
    const puzzles = new Set<string>();
    for (let day = 1; day <= 31; day += 1) {
      const puzzle = dailyPuzzle(new Date(Date.UTC(2026, 11, day)));
      expect(puzzle).toHaveLength(4);
      expect(puzzle.every(number => Number.isInteger(number) && number >= 1 && number <= 13)).toBe(true);
      expect(solve24(puzzle)).not.toBeNull();
      puzzles.add(puzzle.join(','));
    }
    expect(puzzles.size).toBeGreaterThan(1);
  });
});
