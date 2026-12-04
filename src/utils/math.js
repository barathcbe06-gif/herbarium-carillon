/**
 * Mathematical, easing, and immutability utilities shared across engine modules.
 */

/**
 * Clamp a numeric value into the inclusive range [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Linearly interpolate between start and end by factor t in [0, 1].
 * @param {number} start
 * @param {number} end
 * @param {number} t
 * @returns {number}
 */
export function lerp(start, end, t) {
  return start + (end - start) * t;
}

/**
 * Hermite smoothstep interpolation across [edge0, edge1].
 * @param {number} edge0
 * @param {number} edge1
 * @param {number} x
 * @returns {number}
 */
export function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Cubic ease-in-out curve for smooth screen transitions.
 * @param {number} t Progress in [0, 1]
 * @returns {number}
 */
export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Quartic ease-out curve for organic botanical settling.
 * @param {number} t Progress in [0, 1]
 * @returns {number}
 */
export function easeOutQuart(t) {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 4);
}

/**
 * Elastic overshoot ease-out curve for organic botanical petal unfurling.
 * @param {number} t Progress in [0, 1]
 * @param {number} [overshoot=1.35]
 * @returns {number}
 */
export function easeOutBack(t, overshoot = 1.35) {
  const x = clamp(t, 0, 1);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

/**
 * Generate a pseudo-random floating point number in [min, max).
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Recursively freeze an object graph to enforce immutable configuration.
 * @template T
 * @param {T} target
 * @returns {T}
 */
export function deepFreeze(target) {
  if (!target || typeof target !== 'object' || Object.isFrozen(target)) {
    return target;
  }

  Object.freeze(target);
  for (const key of Object.keys(target)) {
    deepFreeze(target[key]);
  }
  return target;
}
