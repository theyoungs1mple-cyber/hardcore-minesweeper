# Hardcore Minesweeper

A dark-mode Minesweeper game built with HTML5 Canvas, CSS, and vanilla JavaScript ES modules. No build step or dependencies are required.

## Run it

Open `index.html` in a modern browser. If the browser blocks ES modules from local files, serve the folder with any static HTTP server, for example:

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Modes

- **Classic** — standard single-mine cells.
- **Multi-Mine** — mine cells contain one to three mines; neighboring clues count mine units and can reach 24.
- **Fog of War** — clue numbers fade out when they are more than two tiles from the cursor.

The first revealed cell is always safe. Revealing an empty cell uses a breadth-first flood fill. Right-click a covered cell to flag it; in Multi-Mine, repeated right-clicks cycle between zero and one to three flags. The mine counter subtracts the exact number of flagged mine units. Click or middle-click a revealed number to chord: if neighboring flag counts match the clue, its remaining neighbors are revealed; otherwise, those cells briefly highlight. A wrong flag can expose a mine.

Winning games are saved to the browser's local storage. Open **Records** to view the five fastest completion times for each mode or clear the saved records.

## AI probability hint

After revealing clues, use **AI probability hint** to calculate exact mine probabilities for hidden frontier cells. The solver enumerates assignments that satisfy the visible clue constraints, independently for each connected frontier component. Flagged neighboring cells are treated as known mine units. A percentage is shown on each frontier tile; these probabilities use the observed clues and do not infer a global mine-count prior.
