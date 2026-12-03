// ---------------------------------------------------------------------------
// Exact nearest-neighbor distance among placed OKLab colors (for `categorical`)
//
// `categorical` places each new color at the lightness level farthest from all
// the colors already placed. Measured against every placed color, that search
// is quadratic in the number of colors (≈ 7 s for 9 000 colors). This index
// returns the very same distance (same `Math.hypot`, same cap at 1), only
// visiting the colors that can be nearer than the best distance found so far.
//
// Colors are grouped by lightness: the categorical levels are rounded to 2
// decimals, so there are a dozen planes at most. Inside a plane, colors are
// bucketed by hue. A color whose hue differs by δ from the query's is at least
// `c · sin(min(δ, 90°))` away from it (c: the query's chroma), so buckets are
// visited outwards from the query's hue until that bound exceeds the distance
// already found.
// ---------------------------------------------------------------------------

import type { Oklab } from "./oklab";

/** Below this many colors, a plain scan is faster than the index */
const SCAN_BELOW = 64;

/** Smallest and largest number of hue buckets per plane */
const MIN_BUCKETS = 64;
const MAX_BUCKETS = 1 << 14;

/**
 * Bounds are shrunk by this factor before pruning, to absorb floating-point
 * noise in the bucket of a hue and in `sin`: pruning stays exact.
 */
const SAFETY = 1 - 1e-9;

interface Plane {
  l: number;
  /** First color of each hue bucket (index into the colors), −1 if empty */
  head: Int32Array;
}

export class NearestIndex {
  private readonly L: Float64Array;
  private readonly A: Float64Array;
  private readonly B: Float64Array;
  /** Hue of each color in degrees, [0, 360) */
  private readonly H: Float64Array;
  /** Next color in the same bucket, −1 at the end */
  private readonly next: Int32Array;
  private size = 0;
  private buckets = 0;
  private planes: Plane[] = [];
  private planeOf = new Map<number, Plane>();

  /** `capacity`: maximal number of colors that will be added */
  constructor(capacity: number) {
    this.L = new Float64Array(capacity);
    this.A = new Float64Array(capacity);
    this.B = new Float64Array(capacity);
    this.H = new Float64Array(capacity);
    this.next = new Int32Array(capacity);
  }

  /** Adds a color; `hue` is its OKLCH hue in degrees */
  add(lab: Oklab, hue: number): void {
    const i = this.size++;
    this.L[i] = lab[0];
    this.A[i] = lab[1];
    this.B[i] = lab[2];
    this.H[i] = ((hue % 360) + 360) % 360;
    if (this.size < SCAN_BELOW) return;

    // About two colors per bucket and plane, rebuilt as the palette doubles
    const target = Math.min(MAX_BUCKETS, Math.max(MIN_BUCKETS, nextPow2(this.size / 2)));
    if (target !== this.buckets) this.rebuild(target);
    else this.insert(i);
  }

  /**
   * Distance (ΔE OK) from `lab` to the nearest color added, capped at 1:
   * the same value as `min(1, deltaEOK(lab, color) for every color)`.
   *
   * The search may stop early, returning a larger value, once the distance
   * found is ≤ `enough`: callers that only need to know whether the distance
   * exceeds `enough` pass it (default: never stop early).
   */
  nearest(lab: Oklab, hue: number, enough = -1): number {
    const [l, a, b] = lab;
    let min = 1;
    if (this.buckets === 0) {
      for (let j = 0; j < this.size; j++) {
        min = Math.min(min, Math.hypot(l - this.L[j], a - this.A[j], b - this.B[j]));
        if (min <= enough) return min;
      }
      return min;
    }

    const n = this.buckets;
    const width = 360 / n;
    const h = ((hue % 360) + 360) % 360;
    const home = Math.floor((h / 360) * n) % n;
    const chroma = Math.hypot(a, b);

    // Own plane first (usually holds the nearest color), then the others
    const own = this.planeOf.get(l);
    if (own) min = this.scanPlane(own, lab, home, chroma, width, min);
    for (const plane of this.planes) {
      if (min <= enough) return min;
      if (plane === own || Math.abs(plane.l - l) * SAFETY >= min) continue;
      min = this.scanPlane(plane, lab, home, chroma, width, min);
    }
    return min;
  }

  /** Visits the hue buckets of a plane outwards from `home` */
  private scanPlane(
    plane: Plane,
    [l, a, b]: Oklab,
    home: number,
    chroma: number,
    width: number,
    min: number
  ): number {
    const { head } = plane;
    const n = head.length;
    const dl = plane.l - l;
    const dl2 = dl * dl;
    const half = n >> 1;
    for (let k = 0; k <= half; k++) {
      if (k >= 2) {
        // Every hue of these buckets is at least (k − 1) buckets away
        const delta = Math.min(90, (k - 1) * width) * (Math.PI / 180);
        const s = chroma * Math.sin(delta);
        if (Math.sqrt(dl2 + s * s) * SAFETY >= min) break;
      }
      const lo = (home - k + n) % n;
      const hi = (home + k) % n;
      for (let pass = 0; pass < (lo === hi ? 1 : 2); pass++) {
        for (let j = head[pass === 0 ? lo : hi]; j !== -1; j = this.next[j]) {
          const da = a - this.A[j];
          const db = b - this.B[j];
          // Cheap rejection; Math.hypot (the reference) only when it may win
          if ((dl2 + da * da + db * db) * SAFETY >= min * min) continue;
          min = Math.min(min, Math.hypot(l - this.L[j], da, db));
        }
      }
    }
    return min;
  }

  private rebuild(buckets: number): void {
    this.buckets = buckets;
    this.planes = [];
    this.planeOf.clear();
    for (let i = 0; i < this.size; i++) this.insert(i);
  }

  private insert(i: number): void {
    const l = this.L[i];
    let plane = this.planeOf.get(l);
    if (!plane) {
      plane = { l, head: new Int32Array(this.buckets).fill(-1) };
      this.planes.push(plane);
      this.planeOf.set(l, plane);
    }
    const bucket = Math.floor((this.H[i] / 360) * this.buckets) % this.buckets;
    this.next[i] = plane.head[bucket];
    plane.head[bucket] = i;
  }
}

function nextPow2(x: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(1, x)));
}
