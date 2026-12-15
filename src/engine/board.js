const CONFIG = {
  classic: { maxMinesPerCell: 1 },
  multi: { maxMinesPerCell: 3 },
  fog: { maxMinesPerCell: 1 }
};

export const BOARD_SIZES = Object.freeze({
  small: Object.freeze({
    label: "Small", width: 9, height: 9,
    mineCounts: Object.freeze({ classic: 10, multi: 18, fog: 10 })
  }),
  medium: Object.freeze({
    label: "Medium", width: 16, height: 16,
    mineCounts: Object.freeze({ classic: 32, multi: 55, fog: 32 })
  }),
  large: Object.freeze({
    label: "Large", width: 20, height: 20,
    mineCounts: Object.freeze({ classic: 55, multi: 95, fog: 55 })
  })
});

export class Board {
  constructor(mode = "classic", size = "medium") {
    if (!CONFIG[mode]) throw new RangeError(`Unknown game mode: ${mode}`);
    if (!BOARD_SIZES[size]) throw new RangeError(`Unknown board size: ${size}`);
    this.mode = mode;
    this.size = size;
    this.config = {
      ...CONFIG[mode],
      width: BOARD_SIZES[size].width,
      height: BOARD_SIZES[size].height,
      mineCount: BOARD_SIZES[size].mineCounts[mode]
    };
    this.reset();
  }

  reset() {
    const { width, height } = this.config;
    this.firstClick = true;
    this.minesPlaced = false;
    this.safeCellRevealed = false;
    this.gameOver = false;
    this.won = false;
    this.totalMineUnits = 0;
    this.totalMineCells = 0;
    this.cells = Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => ({
        x, y, mines: 0, adjacent: 0, revealed: false, flagged: false, flagCount: 0, hint: null
      }))
    );

    this.#calculateNumbers();
  }

  get width() { return this.config.width; }
  get height() { return this.config.height; }
  get minesRemaining() {
    const mineTotal = this.minesPlaced ? this.totalMineUnits : this.config.mineCount;
    return mineTotal - this.cells.flat().reduce((sum, cell) => sum + cell.flagCount, 0);
  }

  cellAt(x, y) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return null;
    }
    return this.cells[y][x];
  }

  neighbors(x, y) {
    const result = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const cell = this.cellAt(x + dx, y + dy);
        if (cell) result.push(cell);
      }
    }
    return result;
  }

  reveal(x, y) {
    if (this.gameOver) return { state: "ignored", cells: [] };
    const start = this.cellAt(x, y);
    if (!start || start.revealed || start.flagCount > 0) return { state: "ignored", cells: [] };

    if (!this.minesPlaced) {
      this.#placeMines(start);
      this.firstClick = false;
      this.#calculateNumbers();
    }
    if (start.mines > 0) {
      start.revealed = true;
      this.gameOver = true;
      return { state: "lost", cells: [start] };
    }

    const revealed = [];
    const queue = [start];
    const queued = new Set([start]);
    while (queue.length) {
      const cell = queue.shift();
      if (cell.revealed || cell.flagCount > 0 || cell.mines) continue;
      cell.revealed = true;
      revealed.push(cell);
      if (cell.adjacent === 0) {
        for (const neighbor of this.neighbors(cell.x, cell.y)) {
          if (!neighbor.revealed && neighbor.flagCount === 0 && !neighbor.mines && !queued.has(neighbor)) {
            queued.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
    }
    if (revealed.length > 0) this.safeCellRevealed = true;
    const won = this.checkWin();
    return { state: won ? "won" : "revealed", cells: revealed };
  }

  checkWin() {
    if (!this.minesPlaced || !this.safeCellRevealed || (this.gameOver && !this.won)) return false;
    this.won = this.cells.flat().every(cell => cell.mines > 0 || cell.revealed);
    if (this.won) this.gameOver = true;
    return this.won;
  }

  chord(x, y) {
    if (this.gameOver) return { state: "ignored", cells: [] };
    const cell = this.cellAt(x, y);
    if (!cell || !cell.revealed || cell.adjacent === 0) return { state: "ignored", cells: [] };

    const neighbors = this.neighbors(x, y);
    const flaggedUnits = neighbors.reduce((sum, neighbor) => sum + neighbor.flagCount, 0);
    const hidden = neighbors.filter(neighbor => !neighbor.revealed && neighbor.flagCount === 0);
    if (flaggedUnits !== cell.adjacent) return { state: "mismatch", cells: hidden };

    const revealed = [];
    const unflaggedMine = hidden.find(neighbor => neighbor.mines > 0);
    if (unflaggedMine) return this.reveal(unflaggedMine.x, unflaggedMine.y);

    for (const neighbor of hidden) {
      const result = this.reveal(neighbor.x, neighbor.y);
      revealed.push(...result.cells);
      if (result.state === "lost" || result.state === "won") {
        return { state: result.state, cells: revealed };
      }
    }
    return { state: "revealed", cells: revealed };
  }

  toggleFlag(x, y) {
    if (this.gameOver) return false;
    const cell = this.cellAt(x, y);
    if (!cell || cell.revealed) return false;
    const maxFlags = this.mode === "multi" ? 3 : 1;
    cell.flagCount = (cell.flagCount + 1) % (maxFlags + 1);
    cell.flagged = cell.flagCount > 0;
    return true;
  }

  clearHints() {
    for (const cell of this.cells.flat()) cell.hint = null;
  }

  #calculateNumbers() {
    for (const cell of this.cells.flat()) {
      cell.adjacent = this.neighbors(cell.x, cell.y).reduce((sum, neighbor) => sum + neighbor.mines, 0);
    }
  }

  #placeMines(safeCell) {
    const candidates = this.cells.flat().filter(cell =>
      Math.abs(cell.x - safeCell.x) > 1 || Math.abs(cell.y - safeCell.y) > 1
    );
    for (let index = candidates.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
    }

    let remainingMines = this.config.mineCount;
    const maxPerCell = this.config.maxMinesPerCell;
    for (let index = 0; remainingMines > 0; index += 1) {
      const cellsLeft = candidates.length - index;
      const minForCell = Math.max(1, remainingMines - maxPerCell * (cellsLeft - 1));
      const maxForCell = Math.min(maxPerCell, remainingMines);
      const mineUnits = minForCell + Math.floor(Math.random() * (maxForCell - minForCell + 1));
      candidates[index].mines = mineUnits;
      this.totalMineUnits += mineUnits;
      this.totalMineCells += 1;
      remainingMines -= mineUnits;
    }
    this.minesPlaced = true;
  }

  getUnrevealedUnflaggedMines() {
    return this.cells.flat().filter(cell =>
      cell.mines > 0 && !cell.revealed && cell.flagCount === 0
    );
  }

  revealChainMine(x, y) {
    if (!this.gameOver) return false;
    const cell = this.cellAt(x, y);
    if (!cell || cell.mines === 0 || cell.revealed || cell.flagCount > 0) return false;
    cell.revealed = true;
    return true;
  }
}

export const MODES = Object.freeze({
  classic: { label: "Classic", fog: false, multiMine: false },
  multi: { label: "Multi-Mine", fog: false, multiMine: true },
  fog: { label: "Fog of War", fog: true, multiMine: false }
});
