import { generatePuzzle } from './game';

export function utc8Date(now = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function dailyPuzzle(now = new Date()): number[] {
  let seed = 0;
  for (const character of utc8Date(now)) seed = (seed * 31 + character.charCodeAt(0)) >>> 0;
  return generatePuzzle(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  });
}
