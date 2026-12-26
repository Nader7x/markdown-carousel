/**
 * Clamps a slide index to the valid `[0, total - 1]` range.
 */
export function clampIndex(index: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  if (!Number.isFinite(index)) {
    return 0;
  }
  const intIndex = Math.trunc(index);
  if (intIndex < 0) {
    return 0;
  }
  if (intIndex >= total) {
    return total - 1;
  }
  return intIndex;
}

/**
 * Computes the next slide index, wrapping around if `loop` is enabled.
 */
export function nextIndex(current: number, total: number, loop = false): number {
  if (total <= 1) {
    return 0;
  }
  const safeCurrent = clampIndex(current, total);
  if (safeCurrent >= total - 1) {
    return loop ? 0 : total - 1;
  }
  return safeCurrent + 1;
}

/**
 * Computes the previous slide index, wrapping around if `loop` is enabled.
 */
export function prevIndex(current: number, total: number, loop = false): number {
  if (total <= 1) {
    return 0;
  }
  const safeCurrent = clampIndex(current, total);
  if (safeCurrent <= 0) {
    return loop ? total - 1 : 0;
  }
  return safeCurrent - 1;
}

export interface DotWindow {
  /** Inclusive start slide index. */
  start: number;
  /** Exclusive end slide index. */
  end: number;
  /** Visible 0-based slide indices for pagination dots. */
  indices: number[];
  /** True when dots before `start` are hidden by windowing. */
  hasLeadingOverflow: boolean;
  /** True when dots after `end - 1` are hidden by windowing. */
  hasTrailingOverflow: boolean;
}

/**
 * Computes a sliding dot pagination window so carousels with many slides
 * never overflow narrow editor panes.
 */
export function getDotWindow(total: number, active: number, maxDots = 16): DotWindow {
  if (total <= 0) {
    return {
      start: 0,
      end: 0,
      indices: [],
      hasLeadingOverflow: false,
      hasTrailingOverflow: false,
    };
  }

  const limit = Math.max(1, Math.trunc(maxDots));
  const safeActive = clampIndex(active, total);

  if (total <= limit) {
    const indices: number[] = [];
    for (let i = 0; i < total; i += 1) {
      indices.push(i);
    }
    return {
      start: 0,
      end: total,
      indices,
      hasLeadingOverflow: false,
      hasTrailingOverflow: false,
    };
  }

  const half = Math.floor(limit / 2);
  let start = safeActive - half;
  let end = start + limit;

  if (start < 0) {
    start = 0;
    end = limit;
  } else if (end > total) {
    end = total;
    start = total - limit;
  }

  const indices: number[] = [];
  for (let i = start; i < end; i += 1) {
    indices.push(i);
  }

  return {
    start,
    end,
    indices,
    hasLeadingOverflow: start > 0,
    hasTrailingOverflow: end < total,
  };
}
