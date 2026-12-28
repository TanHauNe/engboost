type ClassValue = string | number | boolean | null | undefined | Record<string, boolean | undefined> | ClassValue[];

/**
 * Lightweight, strictly-typed class name merger (`cn`).
 */
export function cn(...inputs: ClassValue[]): string {
  const classes: string[] = [];
  for (const input of inputs) {
    if (!input) continue;
    if (typeof input === 'string' || typeof input === 'number') {
      const trimmed = String(input).trim();
      if (trimmed) classes.push(trimmed);
    } else if (Array.isArray(input)) {
      const nested = cn(...input);
      if (nested) classes.push(nested);
    } else if (typeof input === 'object') {
      for (const [key, active] of Object.entries(input)) {
        if (active && key.trim()) classes.push(key.trim());
      }
    }
  }
  return classes.join(' ');
}

let uniqueIdCounter = 0;

/**
 * Deterministic unique ID generator (`useId`) for linking form `label`, `hint`, and `error`
 * via `htmlFor` and `aria-describedby`.
 */
export function useId(prefix = 'eb'): string {
  uniqueIdCounter += 1;
  return `${prefix}-${uniqueIdCounter}`;
}
