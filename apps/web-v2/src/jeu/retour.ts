// What Escape and the phone's back button close: the top sheet first, then the screen, down to the home screen.
// Every open layer owns one entry of the browser's history. Inside a frame the history may be refused or
// silent: the buttons on screen then do the same work, and nothing here ever stops the game.
import { useEffect, useRef } from 'react';

interface Layer {
  close: () => void;
  /** Escape closes sheets, never a whole screen. */
  sheet: boolean;
}
const layers: Layer[] = [];
/** Entries of ours in the history, below the current one. */
let depth = 0;
/** Our own way back is under way: the next event is not the person's. */
let own: ReturnType<typeof setTimeout> | null = null;
let planned = false;
let works = typeof history !== 'undefined' && typeof addEventListener !== 'undefined';

const depthOf = (state: unknown): number => {
  const n = (state as { cassino?: unknown } | null)?.cassino;
  return typeof n === 'number' ? n : 0;
};

/** Brings the history level with what is open. Waits a tick: a sheet replaced by another changes nothing. */
function plan() {
  if (planned || !works) return;
  planned = true;
  setTimeout(() => {
    planned = false;
    if (own) return;
    try {
      while (depth < layers.length) history.pushState({ cassino: ++depth }, '');
      if (depth > layers.length) {
        const back = layers.length - depth;
        own = setTimeout(() => {
          // No answer: the frame does not let us move. Go on without.
          own = null;
          works = false;
        }, 1000);
        history.go(back);
      }
    } catch {
      works = false;
    }
  }, 0);
}

if (works) {
  try {
    // A page loaded again keeps its entry: start from there.
    depth = depthOf(history.state);
  } catch {
    works = false;
  }
  window.addEventListener('popstate', (e) => {
    depth = depthOf(e.state);
    if (own) {
      clearTimeout(own);
      own = null;
    } else while (layers.length > depth) layers.pop()!.close();
    plan();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && layers.at(-1)?.sheet) layers.at(-1)!.close();
  });
}

// Opened again below its first entry: come back up to it.
if (depth) plan();

/** Registers an open sheet or screen for as long as the component is there. */
export function useLayer(close: () => void, sheet: boolean): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const layer: Layer = { close: () => latest.current(), sheet };
    layers.push(layer);
    plan();
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
      plan();
    };
  }, [sheet]);
}
