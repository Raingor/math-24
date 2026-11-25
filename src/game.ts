export type Op = '+' | '-' | '*' | '/';

export interface SaveData {
  version: 1;
  bestStreak: number;
  bestTimeMs: number | null;
}

export const STORAGE_KEY = 'bear-math-24-save-v1';

export function defaultSave(): SaveData {
  return { version: 1, bestStreak: 0, bestTimeMs: null };
}

export function parseSave(raw: string | null): SaveData {
  if (!raw) return defaultSave();
  try {
    const data = JSON.parse(raw) as Partial<SaveData> | null;
    if (!data || data.version !== 1 || typeof data !== 'object') return defaultSave();
    const bestStreak =
      typeof data.bestStreak === 'number' && Number.isFinite(data.bestStreak) && data.bestStreak >= 0
        ? Math.floor(data.bestStreak)
        : 0;
    const bestTimeMs =
      typeof data.bestTimeMs === 'number' && Number.isFinite(data.bestTimeMs) && data.bestTimeMs >= 0
        ? Math.floor(data.bestTimeMs)
        : null;
    return { version: 1, bestStreak, bestTimeMs };
  } catch {
    return defaultSave();
  }
}

export interface Token {
  value: number;
  text: string;
  used: readonly number[];
}

const EPSILON = 1e-9;

export function solve24(numbers: readonly number[]): string | null {
  const tokens: Token[] = numbers.map((value, index) => ({
    value,
    text: String(value),
    used: [index],
  }));

  const search = (items: Token[]): string | null => {
    if (items.length === 1) {
      return Math.abs(items[0].value - 24) < EPSILON ? items[0].text : null;
    }
    for (let a = 0; a < items.length; a += 1) {
      for (let b = 0; b < items.length; b += 1) {
        if (a === b) continue;
        const left = items[a];
        const right = items[b];
        const rest = items.filter((_, index) => index !== a && index !== b);
        const combos: { value: number; text: string }[] = [
          { value: left.value + right.value, text: `(${left.text}+${right.text})` },
          { value: left.value - right.value, text: `(${left.text}-${right.text})` },
          { value: left.value * right.value, text: `(${left.text}*${right.text})` },
        ];
        if (Math.abs(right.value) > EPSILON) {
          combos.push({ value: left.value / right.value, text: `(${left.text}/${right.text})` });
        }
        for (const combo of combos) {
          const result = search([
            ...rest,
            { value: combo.value, text: combo.text, used: [...left.used, ...right.used] },
          ]);
          if (result) return result;
        }
      }
    }
    return null;
  };

  return search(tokens);
}

export function formatSolution(solution: string): string {
  let text = solution;
  let changed = true;
  while (changed) {
    const next = text.replace(/^\((.*)\)$/u, '$1');
    if (next === text || !balanced(next)) {
      changed = false;
    } else {
      text = next;
    }
  }
  return text;
}

function balanced(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

export function generatePuzzle(random: () => number = Math.random): number[] {
  for (let attempt = 0; attempt < 10_000; attempt += 1) {
    const numbers = Array.from({ length: 4 }, () => 1 + Math.floor(random() * 13));
    if (solve24(numbers)) return numbers;
  }
  return [1, 2, 3, 4];
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  value?: number;
  usedNumbers?: number[];
}

export function validateExpression(input: string, numbers: readonly number[]): ValidationResult {
  const text = input.replace(/\s+/gu, '').replace(/×/gu, '*').replace(/÷/gu, '/');
  if (!text) return { ok: false, error: '先写下你的算式' };
  if (!/^[0-9+\-*/().]+$/u.test(text)) {
    return { ok: false, error: '只能用数字、加减乘除和括号' };
  }
  const tokens = text.match(/\d+|[+\-*/()]/gu);
  if (!tokens) return { ok: false, error: '算式读不懂，再检查一下' };
  const usedNumbers: number[] = [];
  let expectNumber = true;
  let depth = 0;
  for (const token of tokens) {
    if (/^\d+$/u.test(token)) {
      if (!expectNumber) return { ok: false, error: '数字之间缺少运算符' };
      const value = Number(token);
      if (value < 1 || value > 13) return { ok: false, error: '只能使用 1 到 13 的数字' };
      usedNumbers.push(value);
      expectNumber = false;
    } else if (token === '(') {
      if (!expectNumber) return { ok: false, error: '括号前缺少运算符' };
      depth += 1;
    } else if (token === ')') {
      if (expectNumber) return { ok: false, error: '括号里是空的' };
      depth -= 1;
      if (depth < 0) return { ok: false, error: '括号没有配对' };
    } else {
      if (expectNumber) return { ok: false, error: '运算符位置不对' };
      expectNumber = true;
    }
  }
  if (depth !== 0) return { ok: false, error: '括号没有配对' };
  if (expectNumber) return { ok: false, error: '算式不能以运算符结尾' };
  const sorted = [...usedNumbers].sort((a, b) => a - b);
  const target = [...numbers].sort((a, b) => a - b);
  if (sorted.length !== target.length || sorted.some((value, index) => value !== target[index])) {
    return { ok: false, error: `必须恰好用一次 ${target.join('、')}` };
  }
  let value: number;
  try {
    value = evaluate(text);
  } catch {
    return { ok: false, error: '算式读不懂，再检查一下' };
  }
  if (!Number.isFinite(value)) return { ok: false, error: '不能除以零' };
  return { ok: Math.abs(value - 24) < EPSILON, value, usedNumbers };
}

export function evaluate(text: string): number {
  const tokens = text.match(/\d+|[+\-*/()]/gu);
  if (!tokens) throw new Error('invalid expression');
  let position = 0;

  const peek = (): string | undefined => tokens[position];
  const next = (): string => tokens[position++];

  const parseExpression = (): number => {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const rhs = parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  };

  const parseTerm = (): number => {
    let value = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = next();
      const rhs = parseFactor();
      value = op === '*' ? value * rhs : value / rhs;
    }
    return value;
  };

  const parseFactor = (): number => {
    const token = next();
    if (token === '(') {
      const value = parseExpression();
      if (next() !== ')') throw new Error('missing closing paren');
      return value;
    }
    if (token === '-') return -parseFactor();
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error('invalid number');
    return value;
  };

  const result = parseExpression();
  if (position !== tokens.length) throw new Error('trailing tokens');
  return result;
}

export function updateStreakBest(save: SaveData, streak: number): SaveData {
  if (streak <= save.bestStreak) return save;
  return { ...save, bestStreak: streak };
}

export function updateTimeBest(save: SaveData, ms: number): SaveData {
  const value = Math.max(0, Math.floor(ms));
  if (save.bestTimeMs === null || value < save.bestTimeMs) {
    return { ...save, bestTimeMs: value };
  }
  return save;
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return '— —';
  const safe = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
