import { Board, MODES } from "../engine/board.js";
import { attachProbabilityHint } from "../solver/ai_solver.js";

const canvas = document.querySelector("#board");
const context = canvas.getContext("2d");
const modeSelect = document.querySelector("#difficulty");
const mineCount = document.querySelector("#mine-count");
const timerDisplay = document.querySelector("#timer");
const status = document.querySelector("#status");
const hintButton = document.querySelector("#hint");
const overlay = document.querySelector("#overlay");
const tileSize = 34;
const gap = 3;
const palette = {
  hidden: "#283242",
  hiddenHighlight: "#354256",
  revealed: "#1d2634",
  border: "#364357",
  text: ["", "#65b8ff", "#78d39b", "#ffcb70", "#c89cff", "#ff838b", "#72dce2", "#e7edf5", "#9aa6b8"],
  flag: "#ffb84c",
  mine: "#ff6570"
};
let board = new Board(modeSelect.value);
let cursor = null;
let elapsed = 0;
let timerId = null;
let chordHighlights = new Set();
let chordHighlightTimer = null;

function setStatus(message) {
  status.textContent = message;
}

function updateCounters() {
  const remaining = board.minesRemaining;
  mineCount.textContent = remaining < 0
    ? `-${String(Math.abs(remaining)).padStart(2, "0")}`
    : String(remaining).padStart(3, "0");
  timerDisplay.textContent = String(elapsed).padStart(3, "0");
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

function resetGame(mode = modeSelect.value) {
  stopTimer();
  clearChordHighlights();
  board = new Board(mode);
  cursor = null;
  elapsed = 0;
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
  const width = board.width * tileSize + (board.width - 1) * gap;
  const height = board.height * tileSize + (board.height - 1) * gap;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function drawCell(cell) {
  const left = cell.x * (tileSize + gap);
  const top = cell.y * (tileSize + gap);
  const revealed = cell.revealed;
  const fogged = MODES[board.mode].fog && (!cursor ||
    Math.max(Math.abs(cursor.x - cell.x), Math.abs(cursor.y - cell.y)) > 2);
  context.fillStyle = revealed ? palette.revealed : palette.hidden;
  context.strokeStyle = revealed ? "transparent" : palette.border;
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(left, top, tileSize, tileSize, 5);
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
    context.font = "16px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("🚩", left + tileSize / 2, top + tileSize / 2 + 1);
    if (cell.flagCount > 1) {
      context.fillStyle = palette.flag;
      context.font = "700 9px 'DM Mono', monospace";
      context.fillText(String(cell.flagCount), left + tileSize - 7, top + 8);
    }
  } else if (revealed && cell.mines > 0) {
    context.fillStyle = palette.mine;
    context.font = "700 16px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("◆", left + tileSize / 2, top + tileSize / 2);
  } else if (revealed && cell.adjacent > 0 && !fogged) {
    const number = cell.adjacent;
    const alpha = cell.hint === null ? 1 : .55;
    context.globalAlpha = alpha;
    context.fillStyle = palette.text[Math.min(number, 8)] || "#edf1f7";
    context.font = "700 15px 'DM Mono', monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(number), left + tileSize / 2, top + tileSize / 2 + 1);
    context.globalAlpha = 1;
  }

  if (cell.hint !== null && !cell.revealed && cell.flagCount === 0) {
    context.fillStyle = cell.hint === 0 ? "#65d59a" : cell.hint >= .5 ? "#ff757d" : "#ffca70";
    context.font = "500 10px 'DM Mono', monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`${(cell.hint * 100).toFixed(1)}%`, left + tileSize / 2, top + tileSize / 2);
  }
}

function draw() {
  if (!context) return;
  context.clearRect(0, 0, board.width * (tileSize + gap), board.height * (tileSize + gap));
  for (const cell of board.cells.flat()) drawCell(cell);
}

function pointToCell(event) {
  const bounds = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width / (window.devicePixelRatio || 1) / (tileSize + gap));
  const y = Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height / (window.devicePixelRatio || 1) / (tileSize + gap));
  return board.cellAt(x, y);
}

function showEndState(won) {
  stopTimer();
  document.querySelector("#overlay-icon").textContent = won ? "✦" : "◆";
  document.querySelector("#overlay-title").textContent = won ? "You made it." : "Mine triggered.";
  document.querySelector("#overlay-message").textContent = won
    ? `Board cleared in ${elapsed} seconds.`
    : "The next board is yours to conquer.";
  overlay.hidden = false;
  hintButton.disabled = true;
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
  if (result.state === "lost") showEndState(false);
  if (result.state === "won") showEndState(true);
  updateCounters();
  draw();
}

function handleChord(cell) {
  if (!cell) return;
  applyRevealResult(board.chord(cell.x, cell.y));
}

canvas.addEventListener("click", event => {
  if (event.button !== 0) return;
  const cell = pointToCell(event);
  if (!cell) return;
  if (cell.revealed) {
    handleChord(cell);
    return;
  }
  applyRevealResult(board.reveal(cell.x, cell.y));
});

canvas.addEventListener("mousedown", event => {
  if (event.button !== 1) return;
  event.preventDefault();
  handleChord(pointToCell(event));
});

canvas.addEventListener("contextmenu", event => {
  event.preventDefault();
  const cell = pointToCell(event);
  if (!cell || !board.toggleFlag(cell.x, cell.y)) return;
  clearChordHighlights();
  board.clearHints();
  updateCounters();
  draw();
});

canvas.addEventListener("pointermove", event => {
  const cell = pointToCell(event);
  if (!cell || (cursor && cursor.x === cell.x && cursor.y === cell.y)) return;
  cursor = { x: cell.x, y: cell.y };
  if (MODES[board.mode].fog) draw();
});
canvas.addEventListener("pointerleave", () => {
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

modeSelect.addEventListener("change", () => resetGame(modeSelect.value));
document.querySelector("#restart").addEventListener("click", () => resetGame());
document.querySelector("#play-again").addEventListener("click", () => resetGame());
window.addEventListener("resize", resizeCanvas);
updateCounters();
resizeCanvas();
