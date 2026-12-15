# Hardcore Minesweeper

A dark-mode Minesweeper game built with HTML5 Canvas, CSS, and vanilla JavaScript ES modules. It combines classic rules with multi-mine clues, fog of war, probability hints, and synthesized sound effects.

**Live demo:** [Hardcore Minesweeper](https://theyoungs1mple-cyber.github.io/hardcore-minesweeper/)

## Features

- **Classic:** standard single-mine cells.
- **Multi-Mine:** cells contain one to three mine units; clues can reach 24.
- **Fog of War:** revealed numbers fade outside a two-tile radius of the pointer.
- **Three board sizes:** Small (9×9: 10 Classic/Fog mines, 18 Multi-Mine units), Medium (16×16: 32 / 55), and Large (20×20: 55 / 95).
- **3×3 first-click safety** and breadth-first flood-fill reveals.
- **Chording:** click or middle-click a revealed number to reveal its unflagged neighbors when the surrounding flag count matches.
- **AI probability hints:** exact probabilities for hidden frontier cells based on visible clue constraints.
- **Synthesized Web Audio effects:** reveal, flag, chord, explosion, and victory sounds, with a persistent mute setting.
- **Local records:** the five fastest wins per mode, including board size, completion time, and date/time, stored in browser local storage.
- Responsive canvas sizing for desktop and mobile screens.

## Controls

### Desktop

- Left-click a covered cell to reveal it.
- Right-click to flag; in Multi-Mine, repeated right-clicks cycle through one, two, and three flags.
- Left-click or middle-click a revealed number to chord.
- Use the **AI probability hint** button to inspect frontier probabilities.
- Use the header controls to select a mode, board size, sound setting, or local records.

### Mobile and touchscreens

- Tap a covered cell to reveal it.
- Long-press for about 350 ms to flag it; supported devices provide a light vibration.
- Use the **Action: Reveal / Flag** toggle below the board to choose the action for the next tap.
- The board scales to fit the available screen width.

## Run locally

Open `index.html` in a modern browser. If the browser blocks ES modules from local files, serve the project with a static HTTP server:

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`.
