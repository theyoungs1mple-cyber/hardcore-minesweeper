function collectFrontier(board) {
  const cells = new Map();
  const constraints = [];

  for (const revealed of board.cells.flat()) {
    if (!revealed.revealed) continue;
    const neighbors = board.neighbors(revealed.x, revealed.y);
    const hidden = neighbors.filter(cell => !cell.revealed);
    if (!hidden.length) continue;
    for (const cell of hidden) cells.set(`${cell.x},${cell.y}`, cell);
    constraints.push({ cells: hidden, target: revealed.adjacent });
  }
  return { cells: [...cells.values()], constraints };
}

function splitComponents(frontier, maxValue) {
  const { cells, constraints } = frontier;
  const constraintCells = constraints.map(constraint => constraint.cells);
  const cellConstraints = new Map(cells.map(cell => [cell, []]));
  constraintCells.forEach((members, index) => {
    for (const cell of members) cellConstraints.get(cell).push(index);
  });

  const visited = new Set();
  const components = [];
  for (const root of cells) {
    if (visited.has(root)) continue;
    const componentCells = [];
    const componentConstraintIds = new Set();
    const stack = [root];
    visited.add(root);
    while (stack.length) {
      const cell = stack.pop();
      componentCells.push(cell);
      for (const constraintId of cellConstraints.get(cell)) {
        if (componentConstraintIds.has(constraintId)) continue;
        componentConstraintIds.add(constraintId);
        for (const linked of constraintCells[constraintId]) {
          if (!visited.has(linked)) {
            visited.add(linked);
            stack.push(linked);
          }
        }
      }
    }
    const localConstraints = [...componentConstraintIds].map(id => ({
      cells: constraintCells[id].filter(cell => componentCells.includes(cell)),
      target: constraints[id].target
    }));
    components.push({ cells: componentCells, constraints: localConstraints, maxValue });
  }
  return components;
}

function solveComponent(component) {
  const { cells, constraints, maxValue } = component;
  const domains = cells.map(cell => cell.flagCount > 0
    ? [cell.flagCount]
    : Array.from({ length: maxValue + 1 }, (_, value) => value));
  const indexes = new Map(cells.map((cell, index) => [cell, index]));
  const localConstraints = constraints.map(constraint => ({
    indexes: constraint.cells.map(cell => indexes.get(cell)),
    target: constraint.target
  }));
  const memberships = cells.map((_, cellIndex) =>
    localConstraints.map((constraint, constraintIndex) =>
      constraint.indexes.includes(cellIndex) ? constraintIndex : -1
    ).filter(index => index !== -1)
  );
  const assigned = Array(cells.length).fill(-1);
  const totals = Array(localConstraints.length).fill(0);
  const remainingMin = localConstraints.map(constraint =>
    constraint.indexes.reduce((sum, index) => sum + domains[index][0], 0));
  const remainingMax = localConstraints.map(constraint =>
    constraint.indexes.reduce((sum, index) => sum + domains[index][domains[index].length - 1], 0));
  const mineCounts = Array(cells.length).fill(0n);
  let solutionCount = 0n;

  function visit(depth) {
    if (depth === cells.length) {
      solutionCount += 1n;
      for (let i = 0; i < assigned.length; i += 1) {
        if (assigned[i] > 0) mineCounts[i] += 1n;
      }
      return;
    }

    let chosen = -1;
    let bestScore = -1;
    for (let i = 0; i < cells.length; i += 1) {
      if (assigned[i] !== -1) continue;
      const score = memberships[i].reduce((sum, constraintIndex) =>
        sum + remainingMax[constraintIndex] - remainingMin[constraintIndex], 0);
      if (score > bestScore) {
        bestScore = score;
        chosen = i;
      }
    }

    const minimum = domains[chosen][0];
    const maximum = domains[chosen][domains[chosen].length - 1];
    for (const value of domains[chosen]) {
      assigned[chosen] = value;
      let feasible = true;
      for (const constraintIndex of memberships[chosen]) {
        totals[constraintIndex] += value;
        remainingMin[constraintIndex] -= minimum;
        remainingMax[constraintIndex] -= maximum;
        const constraint = localConstraints[constraintIndex];
        if (totals[constraintIndex] > constraint.target ||
            totals[constraintIndex] + remainingMin[constraintIndex] > constraint.target ||
            totals[constraintIndex] + remainingMax[constraintIndex] < constraint.target) {
          feasible = false;
        }
      }
      if (feasible) visit(depth + 1);
      for (const constraintIndex of memberships[chosen]) {
        totals[constraintIndex] -= value;
        remainingMin[constraintIndex] += minimum;
        remainingMax[constraintIndex] += maximum;
      }
      assigned[chosen] = -1;
    }
  }

  visit(0);
  return { cells, solutionCount, mineCounts };
}

export function calculateFrontierProbabilities(board) {
  const frontier = collectFrontier(board);
  const maxValue = board.config
    ? board.config.maxMinesPerCell
    : board.mode === "multi" ? 3 : 1;
  const results = [];

  for (const component of splitComponents(frontier, maxValue)) {
    const solved = solveComponent(component);
    if (solved.solutionCount === 0n) {
      throw new Error("The visible clues are inconsistent; no valid frontier assignments exist.");
    }
    solved.cells.forEach((cell, index) => {
      results.push({
        cell,
        numerator: solved.mineCounts[index],
        denominator: solved.solutionCount,
        probability: Number(solved.mineCounts[index] * 1_000_000_000_000n / solved.solutionCount) / 1_000_000_000_000
      });
    });
  }
  return results;
}

export function attachProbabilityHint({ button, board, onResults, onError }) {
  button.addEventListener("click", () => {
    const currentBoard = typeof board === "function" ? board() : board;
    currentBoard.clearHints();
    try {
      const results = calculateFrontierProbabilities(currentBoard);
      for (const result of results) result.cell.hint = result.probability;
      onResults(results.filter(result => result.cell.flagCount === 0));
    } catch (error) {
      onError(error);
    }
  });
}
