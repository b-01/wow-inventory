// Small helpers for working with the page.

/**
 * Finds an element by ID and checks its type, so a renamed or missing element fails right away
 * with a clear message instead of somewhere later.
 * @template {HTMLElement} T
 * @param {string} id
 * @param {new () => T} type e.g. HTMLButtonElement
 * @returns {T}
 */
export function byId(id, type) {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`#${id} is missing or isn't a ${type.name}`);
  return element;
}
