const CONFIG = {
  classic: { width: 16, height: 16, mineRate: 0.16, maxMinesPerCell: 1 },
  multi: { width: 16, height: 16, mineRate: 0.14, maxMinesPerCell: 3 },
  fog: { width: 16, height: 16, mineRate: 0.16, maxMinesPerCell: 1 }
};

export class Board {
  constructor(mode = "classic") {
    if (!CONFIG[mode]) throw new RangeError(`Unknown game mode: ${mode}`);
    this.mode = mode;
    this.config = CONFIG[mode];
    this.reset();
  }

  reset() {
    const { width, height } = this.config;
    this.firstClick = true;
    this.gameOver = false;
    this.won = false;
    this.totalMineUnits = 0;
    this.totalMineCells = 0;
    this.cells = Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => ({
        x, y, mines: 0, adjacent: 0, revealed: false, flagged: false, flagCount: 0, hint: null
      }))
    );

    for (const row of this.cells) {
      for (const cell of row) {
        if (Math.random() < this.config.mineRate) {
          cell.mines = 1 + Math.floor(Math.random() * this.config.maxMinesPerCell);
          this.totalMineUnits += cell.mines;
          this.totalMineCells += 1;
        }
      }
    }
    this.#calculateNumbers();
  }

  get width() { return this.config.width; }
  get height() { return this.config.height; }
  get minesRemaining() {
    return this.totalMineUnits - this.cells.flat().reduce((sum, cell) => sum + cell.flagCount, 0);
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

    if (this.firstClick) {
      this.firstClick = false;
      if (start.mines) {
        this.totalMineUnits -= start.mines;
        this.totalMineCells -= 1;
        start.mines = 0;
      }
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
    this.won = this.cells.flat().every(cell => cell.mines > 0 || cell.revealed);
    if (this.won) this.gameOver = true;
    return { state: this.won ? "won" : "revealed", cells: revealed };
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
}

export const MODES = Object.freeze({
  classic: { label: "Classic", fog: false, multiMine: false },
  multi: { label: "Multi-Mine", fog: false, multiMine: true },
  fog: { label: "Fog of War", fog: true, multiMine: false }
});
