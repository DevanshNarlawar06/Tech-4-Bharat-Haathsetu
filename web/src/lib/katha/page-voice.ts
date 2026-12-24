/* One voice at a time. A screen may be reading its question or listening when
   she taps Setu; both must stop, and stay stopped, until Setu is closed. */

let held = false;
const stops = new Set<() => void>();

/** Setu opened (true) or closed (false). */
export function holdPage(on: boolean) {
  held = on;
  if (on) stops.forEach((stop) => stop());
}

export const pageHeld = () => held;

/** `stop` closes this screen's mic and reading. Returns the way to take it back. */
export function onHold(stop: () => void): () => void {
  stops.add(stop);
  return () => {
    stops.delete(stop);
  };
}

/* Something on this screen would be lost by leaving it. */
let unsaved = false;
export const setUnsaved = (on: boolean) => {
  unsaved = on;
};
export const hasUnsaved = () => unsaved;
