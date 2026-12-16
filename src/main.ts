import {
  formatDuration,
  formatSolution,
  generatePuzzle,
  solve24,
  updateStreakBest,
  updateTimeBest,
  validateExpression,
  type SaveData,
} from './game';
import { defaultSave, safeLoad, safePersist } from './storage';
import { dailyPuzzle, utc8Date } from './daily';
import {
  bearIcon,
  calcIcon,
  checkIcon,
  clockIcon,
  flameIcon,
  hintIcon,
  keyboardIcon,
  shuffleIcon,
  sparkleIcon,
  trophyIcon,
} from './icons';
import './style.css';
import { awardGamePoints, mountPointsPanel } from './points';

const app = document.querySelector<HTMLDivElement>('#app')!;

interface GameState {
  numbers: number[];
  streak: number;
  solvedCount: number;
  roundStart: number;
  elapsedMs: number;
  timer: number | null;
  save: SaveData;
  message: string;
  messageKind: 'info' | 'error' | 'success';
  hintUsed: boolean;
  roundSolved: boolean;
  dailyDate: string | null;
}

let state: GameState;
let keyboardBound = false;
let nextRoundTimer: number | undefined;
let pointsRunId = crypto.randomUUID();

function loadSave(): SaveData {
  try {
    return safeLoad(localStorage);
  } catch {
    return defaultSave();
  }
}

function persist(): void {
  try {
    safePersist(localStorage, state.save);
  } catch {
    // Storage failures should not block play.
  }
}

function stopTimer(): void {
  if (state.timer !== null) {
    window.clearInterval(state.timer);
    state.timer = null;
  }
}

function startTimer(): void {
  stopTimer();
  state.timer = window.setInterval(() => {
    state.elapsedMs += 1_000;
    const timerEl = document.querySelector<HTMLElement>('#round-timer');
    if (timerEl) timerEl.textContent = formatDuration(state.elapsedMs);
  }, 1_000);
}

function newRound(daily = false): void {
  pointsRunId = crypto.randomUUID();
  window.clearTimeout(nextRoundTimer);
  const now = new Date();
  state.dailyDate = daily ? utc8Date(now) : null;
  state.numbers = daily ? dailyPuzzle(now) : generatePuzzle();
  state.roundStart = Date.now();
  state.elapsedMs = 0;
  state.hintUsed = false;
  state.roundSolved = false;
  state.message = '算式写好后按回车或点「验证」。';
  state.messageKind = 'info';
  render();
  startTimer();
  const input = document.querySelector<HTMLInputElement>('#expr');
  input?.focus();
}

function announce(text: string): void {
  const live = document.querySelector<HTMLElement>('#live');
  if (live) live.textContent = text;
}

function numberCards(): string {
  return state.numbers
    .map(
      (value, index) =>
        `<button type="button" class="num-card" data-value="${value}" aria-label="把数字 ${value} 填入算式"><span class="num-value">${value}</span><span class="num-key">${index + 1}</span></button>`,
    )
    .join('');
}

function statsMarkup(): string {
  return `
    <div class="stats">
      <div class="stat"><span class="stat-icon" aria-hidden="true">${clockIcon}</span><div><b id="round-timer">${formatDuration(state.elapsedMs)}</b><span>本题用时</span></div></div>
      <div class="stat"><span class="stat-icon" aria-hidden="true">${flameIcon}</span><div><b>${state.streak}</b><span>当前连对</span></div></div>
      <div class="stat"><span class="stat-icon" aria-hidden="true">${trophyIcon}</span><div><b>${state.save.bestStreak}</b><span>最佳连对</span></div></div>
      <div class="stat"><span class="stat-icon" aria-hidden="true">${sparkleIcon}</span><div><b>${formatDuration(state.save.bestTimeMs)}</b><span>最快一题</span></div></div>
    </div>`;
}

function render(): void {
  app.innerHTML = `
    <a class="skip-link" href="#expr">跳到算式输入</a>
    <header class="topbar">
      <div class="brand"><span class="brand-icon" aria-hidden="true">${bearIcon}</span><div><strong>24点</strong><span>小熊的算术摊</span></div></div>
      <div class="top-actions"><span class="solve-count">已解开 ${state.solvedCount} 题</span></div>
    </header>
    <main class="layout">
      <section class="play" aria-labelledby="play-heading">
        <p class="eyebrow"><span aria-hidden="true">${calcIcon}</span> ${state.dailyDate ? `每日题 · ${state.dailyDate}（UTC+8）` : '四个数字各用一次，加减乘除凑 24'}</p>
        <h1 id="play-heading">这一手，怎么算？</h1>
        <div class="numbers" role="group" aria-label="本题数字">${numberCards()}</div>
        ${statsMarkup()}
        <form class="expr-form" id="expr-form">
          <label class="expr-label" for="expr">写下你的算式</label>
          <div class="expr-row">
            <input id="expr" name="expr" type="text" inputmode="text" autocomplete="off" placeholder="例如 (8-4)*(3+3)" aria-label="算式输入框，四个数字各用一次" />
            <button type="submit" class="primary" id="verify"><span aria-hidden="true">${checkIcon}</span>验证</button>
          </div>
          <div class="pad" role="group" aria-label="快捷输入">
            ${['+', '-', '*', '/', '(', ')'].map((char) => `<button type="button" class="pad-key" data-insert="${char}">${char === '*' ? '×' : char === '/' ? '÷' : char}</button>`).join('')}
            <button type="button" class="pad-key wide" data-action="backspace">退格</button>
            <button type="button" class="pad-key wide" data-action="clear">清空</button>
          </div>
        </form>
        <p class="message ${state.messageKind}" id="message" role="status">${state.message}</p>
        <div class="actions">
          <button type="button" class="tool" id="hint" ${state.hintUsed ? 'disabled' : ''}><span aria-hidden="true">${hintIcon}</span>提示</button>
          <button type="button" class="tool" id="new-round"><span aria-hidden="true">${shuffleIcon}</span>换一题</button>
          <button type="button" class="tool" id="daily-round"><span aria-hidden="true">${clockIcon}</span>每日题</button>
        </div>
      </section>
      <aside class="side">
        <div class="panel companion">
          <img src="./characters/classic.webp" alt="自嘲熊" width="110" height="110" />
          <div>
            <p class="companion-title">小熊小抄</p>
            <p class="companion-copy">先找能凑出 24 的组合：3×8、4×6、12×2。剩下的数字想办法变成那两个因子。</p>
          </div>
        </div>
        <div class="panel howto">
          <h3>玩法</h3>
          <ul>
            <li>每题四个数字，每个必须恰好用一次</li>
            <li>允许 + - × ÷ 和括号</li>
            <li>点击数字卡片或按 1-4 快速填入</li>
            <li>提示会给出一种解法，但本题不计入连对</li>
            <li>每日题按 UTC+8 更新，同日题目相同，不计练习连对和最快纪录</li>
            <li>答错会中断连对，重开后继续挑战</li>
          </ul>
          <p class="kbd-note"><span aria-hidden="true">${keyboardIcon}</span> 全键盘可玩</p>
        </div>
      </aside>
    </main>
    <div class="live sr-only" id="live" aria-live="polite" aria-atomic="true"></div>`;
  bindEvents();
  mountPointsPanel('math-24');
}

function insertText(text: string): void {
  const input = document.querySelector<HTMLInputElement>('#expr');
  if (!input) return;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, start) + text + input.value.slice(end);
  input.focus();
  input.selectionStart = input.selectionEnd = start + text.length;
}

function backspace(): void {
  const input = document.querySelector<HTMLInputElement>('#expr');
  if (!input) return;
  const start = input.selectionStart ?? 0;
  const end = input.selectionEnd ?? 0;
  if (start !== end) {
    input.value = input.value.slice(0, start) + input.value.slice(end);
    input.selectionStart = input.selectionEnd = start;
  } else if (start > 0) {
    input.value = input.value.slice(0, start - 1) + input.value.slice(start);
    input.selectionStart = input.selectionEnd = start - 1;
  }
  input.focus();
}

function setMessage(text: string, kind: 'info' | 'error' | 'success'): void {
  state.message = text;
  state.messageKind = kind;
  const el = document.querySelector<HTMLElement>('#message');
  if (el) {
    el.textContent = text;
    el.className = `message ${kind}`;
  }
  announce(text);
}

function verify(): void {
  if (state.roundSolved) return;
  const input = document.querySelector<HTMLInputElement>('#expr');
  if (!input) return;
  const result = validateExpression(input.value, state.numbers);
  if (!result.ok) {
    state.streak = 0;
    const reason = result.error ?? (result.value !== undefined ? `结果是 ${Number(result.value.toFixed(4))}，不是 24` : '还差一点点');
    setMessage(`${reason}。连对清零，再想想。`, 'error');
    updateStats();
    return;
  }
  state.roundSolved = true;
  awardGamePoints('math-24', pointsRunId);
  stopTimer();
  const counted = !state.hintUsed && state.dailyDate === null;
  if (counted) {
    state.streak += 1;
    state.solvedCount += 1;
    state.save = updateStreakBest(state.save, state.streak);
    state.save = updateTimeBest(state.save, state.elapsedMs);
    persist();
  }
  setMessage(
    counted
      ? `答对了！用时 ${formatDuration(state.elapsedMs)}，连对 ${state.streak}。`
      : state.dailyDate ? '每日题答对了！不计练习纪录，可继续随机练习。' : '答对了！这题用过提示，不计入连对。',
    'success',
  );
  input.disabled = true;
  nextRoundTimer = window.setTimeout(() => {
    input.disabled = false;
    newRound();
  }, 1_400);
}

function updateStats(): void {
  const stats = document.querySelector<HTMLElement>('.stats');
  if (stats) stats.outerHTML = statsMarkup();
}

function hint(): void {
  if (state.roundSolved) return;
  const solution = solve24(state.numbers);
  if (!solution) {
    setMessage('这题暂时没找到提示，换一题吧。', 'error');
    return;
  }
  state.hintUsed = true;
  state.streak = 0;
  const pretty = formatSolution(solution);
  setMessage(`提示：${pretty} = 24。本题不计入连对。`, 'info');
  const button = document.querySelector<HTMLButtonElement>('#hint');
  if (button) button.disabled = true;
  updateStats();
}

function bindEvents(): void {
  const form = document.querySelector<HTMLFormElement>('#expr-form');
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    verify();
  });
  document.querySelectorAll<HTMLButtonElement>('.num-card').forEach((button) => {
    button.addEventListener('click', () => insertText(button.dataset.value ?? ''));
  });
  document.querySelectorAll<HTMLButtonElement>('.pad-key').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.insert) insertText(button.dataset.insert);
      else if (button.dataset.action === 'backspace') backspace();
      else if (button.dataset.action === 'clear') {
        const input = document.querySelector<HTMLInputElement>('#expr');
        if (input) {
          input.value = '';
          input.focus();
        }
      }
    });
  });
  document.querySelector<HTMLButtonElement>('#hint')?.addEventListener('click', hint);
  document.querySelector<HTMLButtonElement>('#new-round')?.addEventListener('click', () => {
    state.streak = 0;
    newRound();
    setMessage('已换一题，连对清零。', 'info');
  });
  document.querySelector<HTMLButtonElement>('#daily-round')?.addEventListener('click', () => {
    state.streak = 0;
    newRound(true);
    setMessage('每日固定一题（UTC+8），不计练习连对和最快纪录。', 'info');
  });
  if (!keyboardBound) {
    document.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement) return;
      const index = Number(event.key) - 1;
      if (index >= 0 && index < 4 && state.numbers[index] !== undefined) {
        insertText(String(state.numbers[index]));
      }
    });
    keyboardBound = true;
  }
}

function boot(): void {
  state = {
    numbers: generatePuzzle(),
    streak: 0,
    solvedCount: 0,
    roundStart: Date.now(),
    elapsedMs: 0,
    timer: null,
    save: loadSave(),
    message: '算式写好后按回车或点「验证」。',
    messageKind: 'info',
    hintUsed: false,
    roundSolved: false,
    dailyDate: null,
  };
  render();
  startTimer();
}

boot();
