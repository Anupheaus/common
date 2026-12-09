import type { DateTime } from 'luxon';
import { is } from '../../extensions/is';

function notSame(range: DateRange): boolean {
  return range.from.valueOf() !== range.to.valueOf();
}

/** A span between two Luxon DateTimes. */
export interface DateRange<IsValid extends boolean = true> {
  /** Start of the range. */
  from: DateTime<IsValid>;
  /** End of the range. */
  to: DateTime<IsValid>;
}

export namespace DateRange {

  /** How the first range sits relative to the second, e.g. `overlapsAtStart`: the first starts earlier and ends inside the second. */
  export type DateRangeCompareResult = 'before' | 'after' | 'adjacentBefore' | 'adjacentAfter' | 'overlapsAtStart' | 'overlapsAtEnd' | 'contains' | 'containedBy' | 'same';

  /**
   * Classifies `range1` relative to `range2`. `contains` and `containedBy` allow one shared edge.
   * Adjacency uses `DateTime.equals`, so touching ranges in different zones are not reported as adjacent.
   */
  export function compare(range1: DateRange, range2: DateRange): DateRangeCompareResult {
    if (range1.to < range2.from) return 'before';
    if (range1.from > range2.to) return 'after';
    if (range1.to.equals(range2.from)) return 'adjacentBefore';
    if (range1.from.equals(range2.to)) return 'adjacentAfter';
    if ((range1.from <= range2.from && range1.to > range2.to) || (range1.from < range2.from && range1.to >= range2.to)) return 'contains';
    if ((range1.from >= range2.from && range1.to < range2.to) || (range1.from > range2.from && range1.to <= range2.to)) return 'containedBy';
    if (range1.from < range2.from) return 'overlapsAtStart';
    if (range1.to > range2.to) return 'overlapsAtEnd';
    return 'same';
  }

  interface FilterToOptions {
    /** What to do with ranges that cross an edge of the window: keep whole (`include`, default), drop (`exclude`) or trim to the window (`clip`). */
    edgeRanges?: 'clip' | 'include' | 'exclude';
  }

  /**
   * Returns the ranges that overlap the window (first argument); merely touching it does not count, and zero-length results are dropped.
   * Unclipped results are the original objects.
   */
  export function filterTo({ from, to }: DateRange, ranges: DateRange[], { edgeRanges = 'include' }: FilterToOptions = {}): DateRange[] {
    return ranges
      .map(range => {
        const result = compare({ from, to }, range);
        if (result === 'before' || result === 'after' || result === 'adjacentBefore' || result === 'adjacentAfter') return null;
        switch (edgeRanges) {
          case 'include': return range;
          case 'exclude': {
            switch (result) {
              case 'contains': case 'same': return range;
            }
            return;
          }
          case 'clip': {
            switch (result) {
              case 'contains': case 'same': return range;
              case 'containedBy': return { from, to };
              case 'overlapsAtStart': return { from: range.from, to };
              case 'overlapsAtEnd': return { from, to: range.to };
            }
          }
        }
      })
      .removeNull()
      .filter(notSame);
  }

  /**
   * Combines overlapping and adjacent ranges, dropping zero-length results. The result is not sorted.
   * Mutates the input range objects. It makes a single pass, so a range that bridges or covers several earlier ones can leave overlapping or duplicate results.
   */
  export function merge(ranges: DateRange[]): DateRange[] {
    const mergedRanges: DateRange[] = [];
    ranges.forEach(range => {
      if (mergedRanges.length === 0) {
        mergedRanges.push(range);
      } else {
        let rangeUsed = false;
        mergedRanges.forEach(merged => {
          const result = compare(range, merged);
          switch (result) {
            case 'before': case 'after': return;
            case 'same': case 'containedBy': { rangeUsed = true; return; }
            case 'contains': { merged.from = range.from; merged.to = range.to; rangeUsed = true; return; }
            case 'overlapsAtStart': case 'adjacentBefore': { merged.from = range.from; rangeUsed = true; return; }
            case 'overlapsAtEnd': case 'adjacentAfter': { merged.to = range.to; rangeUsed = true; return; }
          }
        });
        if (!rangeUsed) mergedRanges.push(range);
      }
    });
    return mergedRanges.filter(notSame);
  }

  /** Returns a copy ordered by `from`. */
  export function sort(ranges: DateRange[]): DateRange[] {
    return ranges.slice().sort((a, b) => a.from.toMillis() - b.from.toMillis());
  }

  /** Returns the periods covered by EVERY one of the given ranges (not just any two). Goes through `merge`, which can mutate range objects. */
  export function findOverlaps(ranges: DateRange[]): DateRange[];
  /** Returns the periods covered by every group, where a group covers the union of its ranges. Goes through `merge`, which can mutate the input range objects. */
  export function findOverlaps(ranges: DateRange[][]): DateRange[];
  export function findOverlaps(ranges: DateRange[] | DateRange[][]): DateRange[] {
    if (ranges.length === 0) return [];
    if (is.array(ranges[0])) {
      let overlaps = merge(ranges[0]);
      if (ranges.length === 1) return overlaps;
      ranges.slice(1).forEach(innerRanges => {
        if (!is.array(innerRanges)) return;
        const mergedInnerRanges = merge(innerRanges);
        const newOverlaps: DateRange[] = [];
        overlaps.forEach(overlap => {
          const result = filterTo(overlap, mergedInnerRanges, { edgeRanges: 'clip' });
          newOverlaps.push(...result);
        });
        overlaps = merge(newOverlaps);
      });
      return overlaps.filter(notSame);
    } else {
      return findOverlaps((ranges as DateRange[]).map(range => [range]));
    }
  }

  /** Returns the uncovered periods between the ranges, in time order. Goes through `merge`, which can mutate the input range objects. */
  export function findGaps(ranges: DateRange[]): DateRange[];
  /**
   * Returns the uncovered periods within `range`.
   * Ranges lying wholly outside `range` are not clipped away, so gaps outside it can be returned. Goes through `merge`, which can mutate the inputs.
   */
  export function findGaps(range: DateRange, ranges: DateRange[]): DateRange[];
  export function findGaps(rangeOrRanges: DateRange | DateRange[], ranges?: DateRange[]): DateRange[] {
    if (!is.array(ranges)) {
      ranges = rangeOrRanges as DateRange[];
      const sortedRanges = sort(merge(ranges));
      const gaps: DateRange[] = [];
      sortedRanges.forEach((range, index) => {
        if (index === 0) return;
        const previousRange = sortedRanges[index - 1]!;
        if (previousRange.to < range.from) gaps.push({ from: previousRange.to, to: range.from });
      });
      return gaps;
    } else {
      const range = rangeOrRanges as DateRange;
      return findGaps([{ from: range.from.minus({ minutes: 1 }), to: range.from }, ...ranges, { from: range.to, to: range.to.plus({ minutes: 1 }) }]);
    }
  }

  /** Whether `date` falls inside `range`, both ends inclusive. */
  export function isWithin(range: DateRange, date: DateTime): boolean {
    return range.from <= date && range.to >= date;
  }
}