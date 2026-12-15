import { Board, BOARD_SIZES, MODES } from "../engine/board.js";
import { attachProbabilityHint } from "../solver/ai_solver.js";
import { SoundManager } from "../audio/sound.js";

const canvas = document.querySelector("#board");
const context = canvas.getContext("2d");
const modeSelect = document.querySelector("#difficulty");
const mineCount = document.querySelector("#mine-count");
const timerDisplay = document.querySelector("#timer");
const status = document.querySelector("#status");
const hintButton = document.querySelector("#hint");
const soundButton = document.querySelector("#sound-toggle");
const touchActionButton = document.querySelector("#touch-action");
const sizeButtons = [...document.querySelectorAll(".size-option")];
const overlay = document.querySelector("#overlay");
const boardWrap = document.querySelector(".board-wrap");
const recordsDialog = document.querySelector("#records-dialog");
const recordsList = document.querySelector("#records-list");
const recordsMessage = document.querySelector("#records-message");
let cellSize = 34;
let gap = 3;
const RECORDS_STORAGE_KEY = "hardcore-mines.records.v1";
const EXPLOSION_DURATION = 950;
const CHAIN_PULSE_DURATION = 300;
const palette = {
  hidden: "#283242",
  hiddenHighlight: "#354256",
  revealed: "#1d2634",
  border: "#364357",
  text: ["", "#65b8ff", "#78d39b", "#ffcb70", "#c89cff", "#ff838b", "#72dce2", "#e7edf5", "#9aa6b8"],
  flag: "#ffb84c",
  mine: "#ff6570"
};
let boardSize = "medium";
let board = new Board(modeSelect.value, boardSize);
let cursor = null;
let elapsed = 0;
let timerId = null;
let touchAction = "reveal";
let touchPressTimer = null;
let touchClickResetTimer = null;
let suppressTouchClick = false;
let activeTouchPress = false;
let ignoreContextMenuUntil = 0;
let chordHighlights = new Set();
let chordHighlightTimer = null;
let explosion = null;
let effectFrameId = null;
let chainPulses = new Map();
let lossTimers = [];

function setStatus(message) {
  status.textContent = message;
}

const soundManager = new SoundManager(soundButton, error => {
  setStatus(error.message);
});

function emptyRecordBook() {
  return Object.fromEntries(Object.keys(MODES).map(mode => [mode, []]));
}

function readRecordBook() {
  let serialized;
  try {
    serialized = window.localStorage.getItem(RECORDS_STORAGE_KEY);
  } catch (error) {
    return { records: emptyRecordBook(), error: `Records could not be loaded: ${error.message}` };
  }
  if (serialized === null) return { records: emptyRecordBook(), error: null };

  let stored;
  try {
    stored = JSON.parse(serialized);
  } catch (error) {
    return { records: emptyRecordBook(), error: `Saved records are invalid: ${error.message}` };
  }
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    return { records: emptyRecordBook(), error: "Saved records have an invalid format." };
  }

  let skippedInvalidRecords = false;
  const records = emptyRecordBook();
  for (const mode of Object.keys(MODES)) {
    const savedModeRecords = stored[mode];
    if (savedModeRecords === undefined) continue;
    if (!Array.isArray(savedModeRecords)) {
      skippedInvalidRecords = true;
      continue;
    }
    const validModeRecords = savedModeRecords.filter(record => {
      const valid = record &&
        Number.isInteger(record.time) &&
        record.time > 0 &&
        (record.mode === undefined || record.mode === MODES[mode].label) &&
        (record.size === undefined || Object.values(BOARD_SIZES).some(size => size.label === record.size)) &&
        typeof record.completedAt === "string" &&
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(record.completedAt);
      if (!valid) skippedInvalidRecords = true;
      return valid;
    }).map(record => ({
      mode: MODES[mode].label,
      size: record.size || BOARD_SIZES.medium.label,
      time: record.time,
      completedAt: record.completedAt
    })).sort((a, b) => a.time - b.time || a.completedAt.localeCompare(b.completedAt));
    records[mode] = validModeRecords.slice(0, 5);
    if (records[mode].length !== savedModeRecords.length) skippedInvalidRecords = true;
  }
  if (skippedInvalidRecords) {
    try {
      window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      return { records, error: `Invalid records could not be removed: ${error.message}` };
    }
  }
  return {
    records,
    error: null
  };
}

function setRecordsMessage(message, isError = false) {
  recordsMessage.textContent = message;
  recordsMessage.dataset.error = String(isError);
}

function renderRecordBook(messageOverride = null) {
  const { records, error } = readRecordBook();
  recordsList.replaceChildren();
  for (const [mode, details] of Object.entries(MODES)) {
    const section = document.createElement("section");
    section.className = "records-mode";
    const heading = document.createElement("div");
    heading.className = "records-mode-heading";
    const title = document.createElement("h3");
    title.textContent = details.label;
    const count = document.createElement("span");
    count.textContent = `${records[mode].length}/5 RECORDS`;
    heading.append(title, count);
    section.append(heading);

    if (records[mode].length === 0) {
      const empty = document.createElement("p");
      empty.className = "records-empty";
      empty.textContent = "No wins recorded yet.";
      section.append(empty);
    } else {
      const entries = document.createElement("ol");
      entries.className = "records-entries";
      records[mode].forEach((record, index) => {
        const entry = document.createElement("li");
        entry.className = "record-entry";
        const rank = document.createElement("span");
        rank.className = "record-rank";
        rank.textContent = `#${index + 1}`;
        const time = document.createElement("span");
        time.className = "record-time";
        time.textContent = `${record.time} sec`;
        const details = document.createElement("div");
        details.className = "record-details";
        const meta = document.createElement("div");
        meta.className = "record-meta";
        const size = document.createElement("span");
        size.className = "record-size";
        size.textContent = record.size;
        const date = document.createElement("time");
        date.className = "record-date";
        date.textContent = record.completedAt;
        meta.append(size, date);
        details.append(time, meta);
        entry.append(rank, details);
        entries.append(entry);
      });
      section.append(entries);
    }
    recordsList.append(section);
  }
  const message = messageOverride || (error || "Records are saved on this device.");
  setRecordsMessage(message, Boolean(error && !messageOverride));
}

function formatCompletionDate(date) {
  const pad = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function saveWinningRecord(mode, size, time) {
  if (!Number.isInteger(time) || time <= 0) {
    const error = "A local record requires a completion time greater than zero.";
    setRecordsMessage(error, true);
    setStatus(error);
    return false;
  }
  const { records, error } = readRecordBook();
  if (error) {
    setRecordsMessage(error, true);
    setStatus(error);
    return false;
  }
  records[mode].push({
    mode: MODES[mode].label,
    size: BOARD_SIZES[size].label,
    time,
    completedAt: formatCompletionDate(new Date())
  });
  records[mode].sort((a, b) => a.time - b.time || a.completedAt.localeCompare(b.completedAt));
  records[mode] = records[mode].slice(0, 5);
  try {
    window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch (storageError) {
    const message = `Record could not be saved: ${storageError.message}`;
    setRecordsMessage(message, true);
    setStatus(message);
    return false;
  }
  if (recordsDialog.open) renderRecordBook("Win saved to this device.");
  return true;
}

function updateCounters() {
  const remaining = board.minesRemaining;
  mineCount.textContent = remaining < 0
    ? `-${String(Math.abs(remaining)).padStart(2, "0")}`
    : String(remaining).padStart(3, "0");
  timerDisplay.textContent = String(elapsed).padStart(3, "0");
}

function updateSizeButtons() {
  for (const button of sizeButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.size === boardSize));
  }
}

function updateTouchAction() {
  const flagAction = touchAction === "flag";
  touchActionButton.textContent = `Action: ${flagAction ? "Flag" : "Reveal"}`;
  touchActionButton.setAttribute("aria-pressed", String(flagAction));
}

function startTimer() {
  if (timerId !== null) return;
  timerId = window.setInterval(() => {
    elapsed += 1;
    updateCounters();
  }, 1000);
}

function stopTimer() {
  window.clearInterval(timerId);
  timerId = null;
}

function resetGame(mode = modeSelect.value, size = boardSize) {
  stopTimer();
  clearChordHighlights();
  clearLossEffects();
  if (touchPressTimer !== null) window.clearTimeout(touchPressTimer);
  touchPressTimer = null;
  activeTouchPress = false;
  if (touchClickResetTimer !== null) window.clearTimeout(touchClickResetTimer);
  touchClickResetTimer = null;
  suppressTouchClick = false;
  ignoreContextMenuUntil = 0;
  boardSize = size;
  board = new Board(mode, boardSize);
  cursor = null;
  elapsed = 0;
  touchAction = "reveal";
  updateTouchAction();
  updateSizeButtons();
  overlay.hidden = true;
  hintButton.disabled = false;
  setStatus(mode === "multi"
    ? "Cells hold 1–3 mines · Right click cycles flags · Click a number to chord"
    : mode === "fog"
      ? "Numbers fade beyond 2 tiles · Click a number to chord"
      : "Left click to reveal · Right click to flag · Click a number to chord");
  updateCounters();
  resizeCanvas();
}

function resizeCanvas() {
  const boardStyle = window.getComputedStyle(boardWrap);
  const horizontalPadding = Number.parseFloat(boardStyle.paddingLeft) +
    Number.parseFloat(boardStyle.paddingRight);
  const availableWidth = Math.max(1, boardWrap.clientWidth - horizontalPadding);
  gap = board.width >= 20 ? 2 : 3;
  cellSize = Math.min(48, Math.max(8,
    Math.floor((availableWidth - (board.width - 1) * gap) / board.width)));
  const width = board.width * cellSize + (board.width - 1) * gap;
  const height = board.height * cellSize + (board.height - 1) * gap;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function drawCell(cell) {
  const left = cell.x * (cellSize + gap);
  const top = cell.y * (cellSize + gap);
  const revealed = cell.revealed;
  const fogged = MODES[board.mode].fog && (!cursor ||
    Math.max(Math.abs(cursor.x - cell.x), Math.abs(cursor.y - cell.y)) > 2);
  context.fillStyle = revealed ? palette.revealed : palette.hidden;
  context.strokeStyle = revealed ? "transparent" : palette.border;
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(left, top, cellSize, cellSize, Math.min(5, cellSize * .16));
  context.fill();
  if (!revealed) {
    context.stroke();
    if (chordHighlights.has(cell)) {
      context.fillStyle = "rgba(255, 184, 76, .25)";
      context.strokeStyle = palette.flag;
      context.fill();
      context.stroke();
    }
    if (cursor && cursor.x === cell.x && cursor.y === cell.y && !board.gameOver) {
      context.fillStyle = palette.hiddenHighlight;
      context.fill();
      context.stroke();
    }
  }

  if (cell.flagCount > 0) {
    context.font = `${Math.max(7, cellSize * .52)}px sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("🚩", left + cellSize / 2, top + cellSize / 2 + 1);
    if (cell.flagCount > 1) {
      context.fillStyle = palette.flag;
      context.font = `700 ${Math.max(5, cellSize * .26)}px 'DM Mono', monospace`;
      context.fillText(String(cell.flagCount), left + cellSize - 6, top + 6);
    }
  } else if (revealed && cell.mines > 0) {
    const pulseStart = chainPulses.get(cell);
    if (pulseStart !== undefined) {
      const progress = Math.min((performance.now() - pulseStart) / 300, 1);
      const alpha = Math.sin(progress * Math.PI) * .32;
      context.fillStyle = `rgba(255, 62, 75, ${alpha})`;
      context.beginPath();
      context.roundRect(left, top, cellSize, cellSize, Math.min(5, cellSize * .16));
      context.fill();
    }
    context.fillStyle = palette.mine;
    context.font = `700 ${Math.max(7, cellSize * .48)}px sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("◆", left + cellSize / 2, top + cellSize / 2);
  } else if (revealed && cell.adjacent > 0 && !fogged) {
    const number = cell.adjacent;
    const alpha = cell.hint === null ? 1 : .55;
    context.globalAlpha = alpha;
    context.fillStyle = palette.text[Math.min(number, 8)] || "#edf1f7";
    context.font = `700 ${Math.max(7, cellSize * .43)}px 'DM Mono', monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(number), left + cellSize / 2, top + cellSize / 2 + 1);
    context.globalAlpha = 1;
  }

  if (cell.hint !== null && !cell.revealed && cell.flagCount === 0) {
    context.fillStyle = cell.hint === 0 ? "#65d59a" : cell.hint >= .5 ? "#ff757d" : "#ffca70";
    context.font = `500 ${Math.max(5, cellSize * .24)}px 'DM Mono', monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`${Math.round(cell.hint * 100)}%`, left + cellSize / 2, top + cellSize / 2);
  }
}

function draw() {
  if (!context) return;
  context.clearRect(0, 0,
    board.width * cellSize + (board.width - 1) * gap,
    board.height * cellSize + (board.height - 1) * gap);
  for (const cell of board.cells.flat()) drawCell(cell);
  drawExplosion();
}

function drawExplosion() {
  if (!explosion) return;
  const elapsed = Math.min((performance.now() - explosion.startedAt) / 1000, EXPLOSION_DURATION / 1000);
  const progress = elapsed / (EXPLOSION_DURATION / 1000);
  context.save();
  context.globalCompositeOperation = "lighter";

  const radius = cellSize * 4 * progress;
  context.beginPath();
  context.arc(explosion.x, explosion.y, radius, 0, Math.PI * 2);
  context.strokeStyle = `rgba(255, 169, 77, ${.9 * (1 - progress)})`;
  context.lineWidth = cellSize * .16 * (1 - progress) + .5;
  context.shadowColor = "#ff8a37";
  context.shadowBlur = cellSize * .45 * (1 - progress);
  context.stroke();

  const sparkTime = elapsed;
  for (const particle of explosion.particles) {
    const distance = particle.speed * sparkTime;
    const x = explosion.x + Math.cos(particle.angle) * distance;
    const y = explosion.y + Math.sin(particle.angle) * distance +
      particle.gravity * sparkTime * sparkTime / 2;
    const fade = Math.max(0, 1 - progress);
    if (fade === 0) continue;
    context.beginPath();
    context.arc(x, y, particle.size * fade + .4, 0, Math.PI * 2);
    context.fillStyle = `rgba(${particle.color}, ${fade})`;
    context.shadowColor = `rgb(${particle.color})`;
    context.shadowBlur = cellSize * .25 * fade;
    context.fill();
  }
  context.restore();
}

function animateEffects() {
  const now = performance.now();
  for (const [cell, startedAt] of chainPulses) {
    if (now - startedAt >= CHAIN_PULSE_DURATION) chainPulses.delete(cell);
  }
  if (explosion && now - explosion.startedAt >= EXPLOSION_DURATION) explosion = null;
  draw();
  if (explosion || chainPulses.size > 0) {
    effectFrameId = window.requestAnimationFrame(animateEffects);
  } else {
    effectFrameId = null;
  }
}

function requestEffectFrame() {
  if (effectFrameId === null) effectFrameId = window.requestAnimationFrame(animateEffects);
}

function scheduleLossAction(callback, delay) {
  const timerId = window.setTimeout(() => {
    lossTimers = lossTimers.filter(id => id !== timerId);
    callback();
  }, delay);
  lossTimers.push(timerId);
}

function clearLossEffects() {
  for (const timerId of lossTimers) window.clearTimeout(timerId);
  lossTimers = [];
  if (effectFrameId !== null) window.cancelAnimationFrame(effectFrameId);
  effectFrameId = null;
  explosion = null;
  chainPulses.clear();
  boardWrap.classList.remove("is-shaking");
}

function startExplosion(cell) {
  const colors = ["255, 112, 48", "255, 64, 54", "255, 204, 74"];
  explosion = {
    x: cell.x * (cellSize + gap) + cellSize / 2,
    y: cell.y * (cellSize + gap) + cellSize / 2,
    startedAt: performance.now(),
    particles: Array.from({ length: 35 }, (_, index) => ({
      angle: (Math.PI * 2 * index / 35) + (Math.random() - .5) * .22,
      speed: 30 + Math.random() * 150,
      size: Math.max(1.2, cellSize * (.06 + Math.random() * .1)),
      gravity: 80 + Math.random() * 140,
      color: colors[index % colors.length]
    }))
  };
  boardWrap.classList.add("is-shaking");
  scheduleLossAction(() => boardWrap.classList.remove("is-shaking"), 500);
  requestEffectFrame();
}

function revealMineWave(onComplete) {
  const mines = board.getUnrevealedUnflaggedMines();
  let nextIndex = 0;
  const revealNextMine = () => {
    if (nextIndex >= mines.length) {
      const explosionAge = explosion ? performance.now() - explosion.startedAt : EXPLOSION_DURATION;
      scheduleLossAction(onComplete, Math.max(300, EXPLOSION_DURATION - explosionAge + 100));
      return;
    }

    const cell = mines[nextIndex];
    nextIndex += 1;
    if (board.revealChainMine(cell.x, cell.y)) {
      chainPulses.set(cell, performance.now());
      draw();
      requestEffectFrame();
    }
    scheduleLossAction(revealNextMine, 30);
  };
  scheduleLossAction(revealNextMine, 30);
}

function pointToCell(event) {
  const bounds = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width /
    (window.devicePixelRatio || 1) / (cellSize + gap));
  const y = Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height /
    (window.devicePixelRatio || 1) / (cellSize + gap));
  return board.cellAt(x, y);
}

function showEndState(won, detonatedCell = null) {
  stopTimer();
  if (won && elapsed === 0) {
    elapsed = 1;
    updateCounters();
  }
  if (won) {
    soundManager.playVictory();
  } else {
    soundManager.playExplosion();
  }
  const recordSaved = won && saveWinningRecord(board.mode, boardSize, elapsed);
  document.querySelector("#overlay-icon").textContent = won ? "✦" : "◆";
  document.querySelector("#overlay-title").textContent = won ? "You made it." : "Mine triggered.";
  document.querySelector("#overlay-message").textContent = won
    ? `Board cleared in ${elapsed} seconds.${recordSaved ? " Your time is on the local leaderboard." : ""}`
    : "The next board is yours to conquer.";
  hintButton.disabled = true;
  if (!won && detonatedCell) {
    overlay.hidden = true;
    startExplosion(detonatedCell);
    revealMineWave(() => {
      overlay.hidden = false;
    });
    return;
  }
  overlay.hidden = false;
}

function clearChordHighlights() {
  if (chordHighlightTimer !== null) {
    window.clearTimeout(chordHighlightTimer);
    chordHighlightTimer = null;
  }
  chordHighlights.clear();
}

function highlightChordNeighbors(cells) {
  clearChordHighlights();
  chordHighlights = new Set(cells);
  draw();
  chordHighlightTimer = window.setTimeout(() => {
    chordHighlights.clear();
    chordHighlightTimer = null;
    draw();
  }, 650);
}

function applyRevealResult(result) {
  if (result.state === "ignored") return;
  if (result.state === "mismatch") {
    highlightChordNeighbors(result.cells);
    setStatus("Flag counts do not match this number.");
    return;
  }
  clearChordHighlights();
  if (result.cells.length === 0) return;
  startTimer();
  board.clearHints();
  if (result.state === "lost") showEndState(false, result.cells[0]);
  if (result.state === "won") showEndState(true);
  updateCounters();
  draw();
}

function handleChord(cell) {
  if (!cell) return;
  if (cell.revealed && cell.adjacent > 0) soundManager.playChord();
  applyRevealResult(board.chord(cell.x, cell.y));
}

function toggleFlagAt(cell) {
  if (!cell || !board.toggleFlag(cell.x, cell.y)) return false;
  soundManager.playFlag();
  clearChordHighlights();
  board.clearHints();
  updateCounters();
  draw();
  return true;
}

function stopTouchPress() {
  if (touchPressTimer !== null) {
    window.clearTimeout(touchPressTimer);
    touchPressTimer = null;
  }
  activeTouchPress = false;
}

canvas.addEventListener("click", event => {
  if (event.button !== 0) return;
  if (suppressTouchClick) {
    event.preventDefault();
    suppressTouchClick = false;
    if (touchClickResetTimer !== null) {
      window.clearTimeout(touchClickResetTimer);
      touchClickResetTimer = null;
    }
    return;
  }
  const cell = pointToCell(event);
  if (!cell) return;
  if (touchAction === "flag") {
    toggleFlagAt(cell);
    return;
  }
  if (cell.revealed) {
    handleChord(cell);
    return;
  }
  const result = board.reveal(cell.x, cell.y);
  if (result.state !== "ignored" && result.state !== "lost") soundManager.playReveal();
  applyRevealResult(result);
});

canvas.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch" || event.button !== 0) return;
  const cell = pointToCell(event);
  if (!cell) return;
  stopTouchPress();
  activeTouchPress = true;
  touchPressTimer = window.setTimeout(() => {
    touchPressTimer = null;
    suppressTouchClick = true;
    ignoreContextMenuUntil = Date.now() + 1000;
    if (touchClickResetTimer !== null) window.clearTimeout(touchClickResetTimer);
    touchClickResetTimer = window.setTimeout(() => {
      suppressTouchClick = false;
      touchClickResetTimer = null;
    }, 1000);
    if (toggleFlagAt(cell) && typeof navigator.vibrate === "function") navigator.vibrate(12);
  }, 350);
});
canvas.addEventListener("pointerup", stopTouchPress);
canvas.addEventListener("pointercancel", stopTouchPress);

canvas.addEventListener("mousedown", event => {
  if (event.button !== 1) return;
  event.preventDefault();
  handleChord(pointToCell(event));
});

canvas.addEventListener("contextmenu", event => {
  event.preventDefault();
  if (activeTouchPress || Date.now() < ignoreContextMenuUntil) return;
  const cell = pointToCell(event);
  toggleFlagAt(cell);
});

canvas.addEventListener("pointermove", event => {
  const cell = pointToCell(event);
  if (!cell || (cursor && cursor.x === cell.x && cursor.y === cell.y)) return;
  cursor = { x: cell.x, y: cell.y };
  if (MODES[board.mode].fog) draw();
});
canvas.addEventListener("pointerleave", () => {
  stopTouchPress();
  cursor = null;
  if (MODES[board.mode].fog) draw();
});

attachProbabilityHint({
  button: hintButton,
  board: () => board,
  onResults(results) {
    draw();
    if (!results.length) {
      setStatus("Reveal a number first to get a frontier probability.");
    } else {
      setStatus(`Exact probabilities for ${results.length} frontier cell${results.length === 1 ? "" : "s"}.`);
    }
  },
  onError(error) {
    console.error("Could not calculate hint:", error);
    setStatus(error.message);
  }
});

modeSelect.addEventListener("change", () => resetGame(modeSelect.value, boardSize));
for (const button of sizeButtons) {
  button.addEventListener("click", () => resetGame(modeSelect.value, button.dataset.size));
}
touchActionButton.addEventListener("click", () => {
  touchAction = touchAction === "reveal" ? "flag" : "reveal";
  updateTouchAction();
});
document.querySelector("#restart").addEventListener("click", () => resetGame());
document.querySelector("#play-again").addEventListener("click", () => resetGame());
document.querySelector("#open-records").addEventListener("click", () => {
  renderRecordBook();
  recordsDialog.showModal();
});
document.querySelector("#close-records").addEventListener("click", () => recordsDialog.close());
document.querySelector("#clear-records").addEventListener("click", () => {
  try {
    window.localStorage.removeItem(RECORDS_STORAGE_KEY);
  } catch (error) {
    setRecordsMessage(`Records could not be cleared: ${error.message}`, true);
    return;
  }
  renderRecordBook("All local records cleared.");
});
recordsDialog.addEventListener("click", event => {
  if (event.target === recordsDialog) recordsDialog.close();
});
window.addEventListener("storage", event => {
  if (event.key === RECORDS_STORAGE_KEY && recordsDialog.open) renderRecordBook();
});
window.addEventListener("pointerdown", () => soundManager.unlock(), { once: true });
window.addEventListener("resize", resizeCanvas);
updateSizeButtons();
updateTouchAction();
const startupRecords = readRecordBook();
if (startupRecords.error) {
  setRecordsMessage(startupRecords.error, true);
  setStatus(startupRecords.error);
}
updateCounters();
resizeCanvas();
