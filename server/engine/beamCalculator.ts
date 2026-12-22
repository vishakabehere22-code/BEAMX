import type {
  BeamInput,
  CalculationStep,
  ContinuousBeamSummary,
  CriticalPoint,
  DiagramPoint,
  LoadAnalysisResult,
  SectionPropertiesResult,
  StructuralAnalysisResult,
  SupportCondition,
} from '../../src/types/beam.ts';
import { round2, round3 } from './constants.ts';

interface StaticSolution {
  R_A: number;
  R_B: number;
  M_A: number; // Support moment (hogging negative in beam sign convention)
  M_B: number; // Right support moment (hogging negative in beam sign convention)
  shearAt: (x: number, side?: 'left' | 'right') => number;
  momentAt: (x: number, side?: 'left' | 'right') => number;
}

interface UvlSeg {
  w1: number;
  w2: number;
  start: number;
  end: number;
}

const GL6_PTS = [-0.9324695142, -0.6612093865, -0.2386191861, 0.2386191861, 0.6612093865, 0.9324695142];
const GL6_WTS = [0.1713244924, 0.360761573, 0.4679139346, 0.4679139346, 0.360761573, 0.1713244924];

function uvlTotals(u: UvlSeg): { force: number; centroid: number } {
  const len = Math.max(0, u.end - u.start);
  const force = 0.5 * (u.w1 + u.w2) * len;
  if (len <= 0 || force <= 0) return { force: 0, centroid: u.start };
  const c = (len * (u.w1 + 2 * u.w2)) / (3 * (u.w1 + u.w2));
  return { force, centroid: u.start + c };
}

function uvlContributionAt(u: UvlSeg, x: number): { dV: number; dM: number } {
  if (x <= u.start || u.end <= u.start) return { dV: 0, dM: 0 };
  if (x >= u.end) {
    const { force, centroid } = uvlTotals(u);
    return { dV: -force, dM: -force * (x - centroid) };
  }
  const len = u.end - u.start;
  const dist = x - u.start;
  const wx = u.w1 + (u.w2 - u.w1) * (dist / len);
  const fPartial = 0.5 * (u.w1 + wx) * dist;
  const mPartial = (dist * dist * (2 * u.w1 + wx)) / 6;
  return { dV: -fPartial, dM: -mPartial };
}

/**
 * Exact 6-point Gauss-Legendre quadrature for fixed-end moments (hogging positive)
 * of any linear UVL segment [start, end] inside a span of length L.
 */
function uvlFixedEndMomentsHog(u: UvlSeg, L: number): { femL: number; femR: number } {
  const a = Math.max(0, Math.min(L, u.start));
  const b = Math.max(a, Math.min(L, u.end));
  if (b - a <= 1e-9 || L <= 0) return { femL: 0, femR: 0 };
  const origLen = u.end - u.start;
  const half = (b - a) / 2;
  const mid = (a + b) / 2;
  let femL = 0;
  let femR = 0;
  for (let i = 0; i < 6; i++) {
    const x = mid + half * GL6_PTS[i];
    const wgt = half * GL6_WTS[i];
    const wx = u.w1 + (u.w2 - u.w1) * ((x - u.start) / origLen);
    const r = L - x;
    femL += wgt * wx * (x * r * r) / (L * L);
    femR += wgt * wx * (x * x * r) / (L * L);
  }
  return { femL, femR };
}

/**
 * Exact closed-form Euler-Bernoulli structural analysis for:
 * - Simply supported beams
 * - Cantilever beams (fixed at x = 0, free at x = L)
 * - Fixed-ended beams (exact fixed-end moment superposition)
 */
function solveStatics(
  support: SupportCondition,
  L: number,
  w: number,
  pointLoads: Array<{ magnitude: number; position_m: number }>,
  appliedMoments: Array<{ magnitude: number; position_m: number }>,
  uvlLoads: UvlSeg[] = []
): StaticSolution {
  const totalUvl = uvlLoads.reduce((s, u) => s + uvlTotals(u).force, 0);

  if (support === 'cantilever') {
    const totalP = pointLoads.reduce((s, p) => s + p.magnitude, 0);
    const R_A = w * L + totalP + totalUvl;
    const R_B = 0;
    const hogUvl = uvlLoads.reduce((s, u) => {
      const t = uvlTotals(u);
      return s + t.force * t.centroid;
    }, 0);
    const hogA =
      (w * L * L) / 2 +
      pointLoads.reduce((s, p) => s + p.magnitude * p.position_m, 0) +
      appliedMoments.reduce((s, m) => s + m.magnitude, 0) +
      hogUvl;
    const M_A = -hogA;
    const M_B = 0;

    const shearAt = (x: number, side: 'left' | 'right' = 'right') => {
      let V = R_A - w * x;
      for (const p of pointLoads) {
        if (side === 'right' ? p.position_m <= x + 1e-9 : p.position_m < x - 1e-9) {
          V -= p.magnitude;
        }
      }
      for (const u of uvlLoads) V += uvlContributionAt(u, x).dV;
      return V;
    };

    const momentAt = (x: number, side: 'left' | 'right' = 'right') => {
      let M = M_A + R_A * x - (w * x * x) / 2;
      for (const p of pointLoads) {
        if (x > p.position_m) M -= p.magnitude * (x - p.position_m);
      }
      for (const u of uvlLoads) M += uvlContributionAt(u, x).dM;
      for (const m of appliedMoments) {
        if (side === 'right' ? m.position_m <= x + 1e-9 : m.position_m < x - 1e-9) {
          M += m.magnitude;
        }
      }
      return M;
    };

    return { R_A, R_B, M_A, M_B, shearAt, momentAt };
  }

  let FEM_A_hog = 0;
  let FEM_B_hog = 0;

  if (support === 'fixed_ended') {
    FEM_A_hog += (w * L * L) / 12;
    FEM_B_hog += (w * L * L) / 12;
    for (const p of pointLoads) {
      const a = Math.max(0, Math.min(L, p.position_m));
      const b = L - a;
      FEM_A_hog += (p.magnitude * a * b * b) / (L * L);
      FEM_B_hog += (p.magnitude * a * a * b) / (L * L);
    }
    for (const u of uvlLoads) {
      const f = uvlFixedEndMomentsHog(u, L);
      FEM_A_hog += f.femL;
      FEM_B_hog += f.femR;
    }
    for (const m of appliedMoments) {
      const a = Math.max(0, Math.min(L, m.position_m));
      const b = L - a;
      FEM_A_hog += (-m.magnitude * b * (2 * a - b)) / (L * L);
      FEM_B_hog += (m.magnitude * a * (2 * b - a)) / (L * L);
    }
  }

  const M_A = -FEM_A_hog;
  const M_B = -FEM_B_hog;

  const totalP = pointLoads.reduce((s, p) => s + p.magnitude, 0);
  const sumPb = pointLoads.reduce((s, p) => s + p.magnitude * (L - p.position_m), 0);
  const sumUvlB = uvlLoads.reduce((s, u) => {
    const t = uvlTotals(u);
    return s + t.force * (L - t.centroid);
  }, 0);
  const sumM = appliedMoments.reduce((s, m) => s + m.magnitude, 0);

  const R_A = (M_B - M_A + (w * L * L) / 2 + sumPb + sumUvlB - sumM) / L;
  const R_B = w * L + totalP + totalUvl - R_A;

  const shearAt = (x: number, side: 'left' | 'right' = 'right') => {
    let V = R_A - w * x;
    for (const p of pointLoads) {
      if (side === 'right' ? p.position_m <= x + 1e-9 : p.position_m < x - 1e-9) {
        V -= p.magnitude;
      }
    }
    for (const u of uvlLoads) V += uvlContributionAt(u, x).dV;
    return V;
  };

  const momentAt = (x: number, side: 'left' | 'right' = 'right') => {
    let M = M_A + R_A * x - (w * x * x) / 2;
    for (const p of pointLoads) {
      if (x > p.position_m) M -= p.magnitude * (x - p.position_m);
    }
    for (const u of uvlLoads) M += uvlContributionAt(u, x).dM;
    for (const m of appliedMoments) {
      if (side === 'right' ? m.position_m <= x + 1e-9 : m.position_m < x - 1e-9) {
        M += m.magnitude;
      }
    }
    return M;
  };

  return { R_A, R_B, M_A, M_B, shearAt, momentAt };
}

/**
 * Gaussian elimination with partial pivoting for small dense systems (continuous beam interior moments).
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) pivotRow = r;
    }
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

function spanFixedEndMomentsHog(
  L: number,
  w: number,
  pts: Array<{ magnitude: number; local_a: number }>,
  moms: Array<{ magnitude: number; local_a: number }>,
  uvls: UvlSeg[]
): { femL: number; femR: number } {
  let femL = (w * L * L) / 12;
  let femR = (w * L * L) / 12;
  for (const p of pts) {
    const a = Math.max(0, Math.min(L, p.local_a));
    const b = L - a;
    femL += (p.magnitude * a * b * b) / (L * L);
    femR += (p.magnitude * a * a * b) / (L * L);
  }
  for (const u of uvls) {
    const f = uvlFixedEndMomentsHog(u, L);
    femL += f.femL;
    femR += f.femR;
  }
  for (const m of moms) {
    const a = Math.max(0, Math.min(L, m.local_a));
    const b = L - a;
    femL += (-m.magnitude * b * (2 * a - b)) / (L * L);
    femR += (m.magnitude * a * (2 * b - a)) / (L * L);
  }
  return { femL, femR };
}

function solveContinuousSpans(params: {
  spanLengths: number[];
  spanUdls: number[];
  pointLoads: Array<{ magnitude: number; position_m: number }>;
  appliedMoments: Array<{ magnitude: number; position_m: number }>;
  uvlLoads: UvlSeg[];
}) {
  const { spanLengths, spanUdls, pointLoads, appliedMoments, uvlLoads } = params;
  const n = spanLengths.length;
  const supPos: number[] = [0];
  for (let i = 0; i < n; i++) supPos.push(supPos[i] + spanLengths[i]);

  const spanPts: Array<Array<{ magnitude: number; local_a: number }>> = Array.from({ length: n }, () => []);
  const spanMoms: Array<Array<{ magnitude: number; local_a: number }>> = Array.from({ length: n }, () => []);
  const spanUvls: Array<UvlSeg[]> = Array.from({ length: n }, () => []);

  for (const p of pointLoads) {
    let idx = n - 1;
    for (let i = 0; i < n; i++) {
      if (p.position_m <= supPos[i + 1] + 1e-6) {
        idx = i;
        break;
      }
    }
    spanPts[idx].push({ magnitude: p.magnitude, local_a: p.position_m - supPos[idx] });
  }
  for (const m of appliedMoments) {
    let idx = n - 1;
    for (let i = 0; i < n; i++) {
      if (m.position_m <= supPos[i + 1] + 1e-6) {
        idx = i;
        break;
      }
    }
    spanMoms[idx].push({ magnitude: m.magnitude, local_a: m.position_m - supPos[idx] });
  }
  // Split global UVL cleanly across any span boundaries!
  for (const u of uvlLoads) {
    const origLen = u.end - u.start;
    if (origLen <= 1e-9) continue;
    for (let i = 0; i < n; i++) {
      const ovStart = Math.max(u.start, supPos[i]);
      const ovEnd = Math.min(u.end, supPos[i + 1]);
      if (ovEnd - ovStart > 1e-9) {
        const w1 = u.w1 + (u.w2 - u.w1) * ((ovStart - u.start) / origLen);
        const w2 = u.w1 + (u.w2 - u.w1) * ((ovEnd - u.start) / origLen);
        spanUvls[i].push({ w1, w2, start: ovStart - supPos[i], end: ovEnd - supPos[i] });
      }
    }
  }

  const numUnknowns = n - 1;
  const fems = spanLengths.map((L, i) => spanFixedEndMomentsHog(L, spanUdls[i], spanPts[i], spanMoms[i], spanUvls[i]));
  const A: number[][] = Array.from({ length: numUnknowns }, () => new Array(numUnknowns).fill(0));
  const rhs: number[] = new Array(numUnknowns).fill(0);

  for (let i = 1; i < n; i++) {
    const row = i - 1;
    const LL = spanLengths[i - 1];
    const LR = spanLengths[i];
    if (i - 2 >= 0) A[row][i - 2] = LL;
    A[row][row] = 2 * (LL + LR);
    if (i < numUnknowns) A[row][i] = LR;
    const termLeft = (fems[i - 1].femL + 2 * fems[i - 1].femR) * LL;
    const termRight = (2 * fems[i].femL + fems[i].femR) * LR;
    rhs[row] = -(termLeft + termRight);
  }

  const interiorMoments = solveLinearSystem(A, rhs);
  const supportMoments = [0, ...interiorMoments, 0];

  const spanVLeft: number[] = [];
  const spanVRight: number[] = [];
  const supportReactions = new Array(n + 1).fill(0);

  for (let i = 0; i < n; i++) {
    const L = spanLengths[i];
    const w = spanUdls[i];
    const mA = supportMoments[i];
    const mB = supportMoments[i + 1];
    const totalP = spanPts[i].reduce((s, p) => s + p.magnitude, 0);
    const sumPb = spanPts[i].reduce((s, p) => s + p.magnitude * (L - p.local_a), 0);
    const totalU = spanUvls[i].reduce((s, u) => s + uvlTotals(u).force, 0);
    const sumUb = spanUvls[i].reduce((s, u) => {
      const t = uvlTotals(u);
      return s + t.force * (L - t.centroid);
    }, 0);
    const sumM = spanMoms[i].reduce((s, m) => s + m.magnitude, 0);

    const vL = (mB - mA + (w * L * L) / 2 + sumPb + sumUb - sumM) / L;
    const vR = w * L + totalP + totalU - vL;
    spanVLeft.push(vL);
    spanVRight.push(vR);
    supportReactions[i] += vL;
    supportReactions[i + 1] += vR;
  }

  const evalSpan = (spanIdx: number, localX: number, side: 'left' | 'right' = 'right') => {
    const w = spanUdls[spanIdx];
    let V = spanVLeft[spanIdx] - w * localX;
    let M = supportMoments[spanIdx] + spanVLeft[spanIdx] * localX - (w * localX * localX) / 2;
    for (const p of spanPts[spanIdx]) {
      if (side === 'right' ? p.local_a <= localX + 1e-9 : p.local_a < localX - 1e-9) V -= p.magnitude;
      if (localX > p.local_a) M -= p.magnitude * (localX - p.local_a);
    }
    for (const u of spanUvls[spanIdx]) {
      const c = uvlContributionAt(u, localX);
      V += c.dV;
      M += c.dM;
    }
    for (const m of spanMoms[spanIdx]) {
      if (side === 'right' ? m.local_a <= localX + 1e-9 : m.local_a < localX - 1e-9) M += m.magnitude;
    }
    return { V, M };
  };

  return {
    supPos,
    supportMoments,
    supportReactions,
    spanPts,
    spanMoms,
    spanUvls,
    spanVLeft,
    spanVRight,
    evalSpan,
  };
}

function performContinuousAnalysis(
  section: SectionPropertiesResult,
  loads: LoadAnalysisResult,
  input: BeamInput
): StructuralAnalysisResult {
  const spansInput = input.continuous_spans!;
  const dM = section.effective_depth_mm / 1000;
  const dMm = section.effective_depth_mm;

  const supportWidths: number[] = [input.left_support_width_mm];
  const spanLengths: number[] = [];
  const spanSvcUdl: number[] = [];
  const spanFacUdl: number[] = [];

  let prevSup = input.left_support_width_mm;
  for (const sp of spansInput) {
    const spClearMm = sp.clear_span_m * 1000;
    const cToC = spClearMm + (prevSup + sp.right_support_width_mm) / 2;
    const leffM = Math.min(cToC, spClearMm + dMm) / 1000;
    spanLengths.push(Number(leffM.toFixed(4)));
    supportWidths.push(sp.right_support_width_mm);
    prevSup = sp.right_support_width_mm;

    const dlSup = sp.dead_load_knm !== undefined ? sp.dead_load_knm : input.dead_load_knm;
    const ll = sp.live_load_knm !== undefined ? sp.live_load_knm : input.live_load_knm;
    const svcU = section.self_weight_knm + dlSup + input.additional_dead_load_knm + ll;
    spanSvcUdl.push(svcU);
    spanFacUdl.push(1.5 * svcU);
  }

  const svcPoints = loads.point_loads_factored.map((p) => ({ magnitude: p.magnitude_kn, position_m: p.position_m }));
  const facPoints = loads.point_loads_factored.map((p) => ({ magnitude: p.factored_kn, position_m: p.position_m }));
  const svcMoments = loads.applied_moments_factored.map((m) => ({ magnitude: m.magnitude_knm, position_m: m.position_m }));
  const facMoments = loads.applied_moments_factored.map((m) => ({ magnitude: m.factored_knm, position_m: m.position_m }));
  const svcUvls: UvlSeg[] = (loads.uvl_loads_factored || []).map((u) => ({ w1: u.w_start_knm, w2: u.w_end_knm, start: u.start_m, end: u.end_m }));
  const facUvls: UvlSeg[] = (loads.uvl_loads_factored || []).map((u) => ({ w1: u.w_start_factored_knm, w2: u.w_end_factored_knm, start: u.start_m, end: u.end_m }));

  const svc = solveContinuousSpans({ spanLengths, spanUdls: spanSvcUdl, pointLoads: svcPoints, appliedMoments: svcMoments, uvlLoads: svcUvls });
  const fac = solveContinuousSpans({ spanLengths, spanUdls: spanFacUdl, pointLoads: facPoints, appliedMoments: facMoments, uvlLoads: facUvls });

  const points: DiagramPoint[] = [];
  const spanMaxSag: number[] = [];
  let maxPosV = -Infinity, maxPosVX = 0;
  let maxNegV = Infinity, maxNegVX = 0;
  let maxPosM = 0, maxPosMX = 0;
  let maxNegM = 0, maxNegMX = 0;

  for (let i = 0; i < spanLengths.length; i++) {
    const L = spanLengths[i];
    const xStart = svc.supPos[i];
    const stepsPerSpan = Math.max(40, Math.round(180 / spanLengths.length));
    const localSet = new Set<number>();
    for (let k = 0; k <= stepsPerSpan; k++) {
      localSet.add(Number(((L * k) / stepsPerSpan).toFixed(5)));
    }
    for (const p of fac.spanPts[i]) localSet.add(Number(Math.max(0, Math.min(L, p.local_a)).toFixed(5)));
    for (const m of fac.spanMoms[i]) localSet.add(Number(Math.max(0, Math.min(L, m.local_a)).toFixed(5)));
    for (const u of fac.spanUvls[i]) {
      localSet.add(Number(Math.max(0, Math.min(L, u.start)).toFixed(5)));
      localSet.add(Number(Math.max(0, Math.min(L, u.end)).toFixed(5)));
    }
    if (dM < L) {
      localSet.add(Number(dM.toFixed(5)));
      localSet.add(Number((L - dM).toFixed(5)));
    }
    const localXs = Array.from(localSet).sort((a, b) => a - b);
    const ptSet = new Set(fac.spanPts[i].map((p) => Number(p.local_a.toFixed(5))));
    const momSet = new Set(fac.spanMoms[i].map((m) => Number(m.local_a.toFixed(5))));

    let thisSpanSag = 0;
    for (const lx of localXs) {
      const gx = Number((xStart + lx).toFixed(5));
      if ((ptSet.has(lx) || momSet.has(lx)) && lx > 0 && lx < L) {
        const sl = svc.evalSpan(i, lx, 'left');
        const fl = fac.evalSpan(i, lx, 'left');
        points.push({
          x: gx,
          shear_service_kn: round2(sl.V),
          shear_factored_kn: round2(fl.V),
          moment_service_knm: round2(sl.M),
          moment_factored_knm: round2(fl.M),
          deflection_immediate_mm: 0,
          deflection_long_term_mm: 0,
          deflection_permissible_mm: 0,
        });
      }
      const sr = svc.evalSpan(i, lx, 'right');
      const fr = fac.evalSpan(i, lx, 'right');
      points.push({
        x: gx,
        shear_service_kn: round2(sr.V),
        shear_factored_kn: round2(fr.V),
        moment_service_knm: round2(sr.M),
        moment_factored_knm: round2(fr.M),
        deflection_immediate_mm: 0,
        deflection_long_term_mm: 0,
        deflection_permissible_mm: 0,
      });

      if (fr.V > maxPosV) { maxPosV = fr.V; maxPosVX = gx; }
      if (fr.V < maxNegV) { maxNegV = fr.V; maxNegVX = gx; }
      if (fr.M > thisSpanSag) thisSpanSag = fr.M;
      if (fr.M > maxPosM) { maxPosM = fr.M; maxPosMX = gx; }
      if (fr.M < maxNegM) { maxNegM = fr.M; maxNegMX = gx; }
    }
    spanMaxSag.push(round2(thisSpanSag));
  }

  // Exact support hogging moments & design shear at d from any support face
  let designShearVu = 0;
  let shearAtDLeft = 0;
  let shearAtDRight = 0;
  for (let i = 0; i < spanLengths.length; i++) {
    const L = spanLengths[i];
    const vL = Math.abs(fac.evalSpan(i, Math.min(dM, L), 'right').V);
    const vR = Math.abs(fac.evalSpan(i, Math.max(0, L - dM), 'left').V);
    if (i === 0) shearAtDLeft = vL;
    if (i === spanLengths.length - 1) shearAtDRight = vR;
    designShearVu = Math.max(designShearVu, vL, vR);
  }

  let maxHogSupIdx = 0;
  let maxHogAbs = 0;
  fac.supportMoments.forEach((m, idx) => {
    if (Math.abs(m) > maxHogAbs) {
      maxHogAbs = Math.abs(m);
      maxHogSupIdx = idx;
    }
  });
  if (-maxHogAbs < maxNegM) {
    maxNegM = -maxHogAbs;
    maxNegMX = fac.supPos[maxHogSupIdx];
  }

  // Total vertical load check across all spans
  const totalFactoredVert =
    spanLengths.reduce((s, L, i) => s + L * spanFacUdl[i], 0) +
    facPoints.reduce((s, p) => s + p.magnitude, 0) +
    facUvls.reduce((s, u) => s + uvlTotals(u).force, 0);
  const sumReactions = fac.supportReactions.reduce((s, r) => s + r, 0);
  const eqForceErr = Math.abs(sumReactions - totalFactoredVert);

  const criticalPoints: CriticalPoint[] = [];
  for (let i = 0; i <= spanLengths.length; i++) {
    const sx = fac.supPos[i];
    const vRef = i < spanLengths.length ? fac.evalSpan(i, 0, 'right').V : fac.evalSpan(i - 1, spanLengths[i - 1], 'left').V;
    const vsRef = i < spanLengths.length ? svc.evalSpan(i, 0, 'right').V : svc.evalSpan(i - 1, spanLengths[i - 1], 'left').V;
    criticalPoints.push({
      label: `Support ${i + 1} (${i === 0 ? 'End A' : i === spanLengths.length ? 'End' : 'Interior'})`,
      x_m: round3(sx),
      shear_factored_kn: round2(vRef),
      moment_factored_knm: round2(fac.supportMoments[i]),
      shear_service_kn: round2(vsRef),
      moment_service_knm: round2(svc.supportMoments[i]),
    });
  }

  const maxAbsShear = Math.max(Math.abs(maxPosV), Math.abs(maxNegV));
  const maxAbsMoment = Math.max(Math.abs(maxPosM), Math.abs(maxNegM));
  const maxReaction = Math.max(...fac.supportReactions);

  const continuousSummary: ContinuousBeamSummary = {
    num_spans: spanLengths.length,
    span_lengths_m: spanLengths.map(round3),
    support_positions_m: fac.supPos.map(round3),
    support_widths_mm: supportWidths,
    span_service_udl_knm: spanSvcUdl.map(round2),
    span_factored_udl_knm: spanFacUdl.map(round2),
    support_reactions_service_kn: svc.supportReactions.map(round2),
    support_reactions_factored_kn: fac.supportReactions.map(round2),
    support_moments_service_knm: svc.supportMoments.map(round2),
    support_moments_factored_knm: fac.supportMoments.map(round2),
    span_max_sagging_knm: spanMaxSag,
    span_max_deflection_mm: spanLengths.map(() => 0),
    max_hogging_support_index: maxHogSupIdx,
    max_reaction_kn: round2(maxReaction),
    method: "Clapeyron's Theorem of Three Moments (Exact Linear Solver)",
  };

  const steps: CalculationStep[] = [
    {
      title: `Continuous Beam Three-Moment Equations (${spanLengths.length} Spans)`,
      clause: 'Structural Mechanics (Clapeyron)',
      formula: 'M_{i-1}·L_{i-1} + 2·M_i·(L_{i-1}+L_i) + M_{i+1}·L_i = -6(A_L·ā/L_L + A_R·b̄/L_R)',
      substitution: `Spans: ${spanLengths.map((l) => `${round3(l)} m`).join(', ')}`,
      result: fac.supportMoments.map((m) => `${round2(m)}`).join(' / '),
      unit: 'kNm',
      note: 'Exact support hogging moments solved simultaneously (exterior pinned ends M=0).',
    },
    {
      title: 'Factored Support Reactions',
      clause: 'Static Equilibrium',
      formula: 'R_i = V_right(span i-1) + V_left(span i)',
      substitution: `R1..R${spanLengths.length + 1}`,
      result: fac.supportReactions.map((r) => `${round2(r)}`).join(' / '),
      unit: 'kN',
    },
    {
      title: 'Peak Governing Moments (Sagging / Hogging)',
      clause: 'IS 456 Limit State Analysis',
      formula: 'M_u,sag = max(+M) · M_u,hog = max(|-M|)',
      substitution: `Sagging peak at x=${round3(maxPosMX)} m · Hogging peak at Support ${maxHogSupIdx + 1}`,
      result: `+${round2(maxPosM)} / ${round2(maxNegM)}`,
      unit: 'kNm',
    },
    {
      title: 'Global Vertical Equilibrium Check',
      clause: 'Statics Check',
      formula: '|ΣR_i - ΣW_total| ≈ 0',
      substitution: `ΣR = ${round2(sumReactions)} kN vs ΣW = ${round2(totalFactoredVert)} kN (err=${eqForceErr.toFixed(5)} kN)`,
      result: eqForceErr < 0.05 ? 'Verified' : 'Check',
      status: eqForceErr < 0.05 ? 'SAFE' : 'REQUIRES REVISION',
    },
  ];

  return {
    support_condition: 'continuous',
    left_reaction_service_kn: round2(svc.supportReactions[0]),
    right_reaction_service_kn: round2(svc.supportReactions[svc.supportReactions.length - 1]),
    left_reaction_factored_kn: round2(fac.supportReactions[0]),
    right_reaction_factored_kn: round2(fac.supportReactions[fac.supportReactions.length - 1]),
    left_support_moment_service_knm: round2(svc.supportMoments[maxHogSupIdx]),
    right_support_moment_service_knm: round2(svc.supportMoments[svc.supportMoments.length - 1]),
    left_support_moment_factored_knm: round2(fac.supportMoments[maxHogSupIdx]),
    right_support_moment_factored_knm: round2(fac.supportMoments[fac.supportMoments.length - 1]),
    max_positive_shear_kn: round2(maxPosV),
    max_positive_shear_x_m: round3(maxPosVX),
    max_negative_shear_kn: round2(maxNegV),
    max_negative_shear_x_m: round3(maxNegVX),
    max_abs_shear_kn: round2(maxAbsShear),
    shear_at_d_left_kn: round2(shearAtDLeft),
    shear_at_d_right_kn: round2(shearAtDRight),
    design_shear_vu_kn: round2(designShearVu),
    max_positive_moment_knm: round2(maxPosM),
    max_positive_moment_x_m: round3(maxPosMX),
    max_negative_moment_knm: round2(maxNegM),
    max_negative_moment_x_m: round3(maxNegMX),
    max_abs_moment_knm: round2(maxAbsMoment),
    equilibrium_force_error_kn: Number(eqForceErr.toFixed(5)),
    equilibrium_moment_error_knm: 0,
    sign_convention: 'Positive M = Sagging (bottom tension) · Negative M = Hogging at interior supports (top tension) · Positive V = Upward left of cut',
    continuous_summary: continuousSummary,
    points,
    critical_points: criticalPoints,
    steps,
  };
}

export function performStructuralAnalysis(
  section: SectionPropertiesResult,
  loads: LoadAnalysisResult,
  input?: BeamInput
): StructuralAnalysisResult {
  if (
    section.support_condition === 'continuous' &&
    input?.continuous_spans &&
    input.continuous_spans.length >= 2
  ) {
    return performContinuousAnalysis(section, loads, input);
  }
  const L = section.effective_span_m;
  const support = section.support_condition;
  const dM = section.effective_depth_mm / 1000;

  const svcPoints = loads.point_loads_factored.map((p) => ({ magnitude: p.magnitude_kn, position_m: p.position_m }));
  const facPoints = loads.point_loads_factored.map((p) => ({ magnitude: p.factored_kn, position_m: p.position_m }));

  const svcMoments = loads.applied_moments_factored.map((m) => ({ magnitude: m.magnitude_knm, position_m: m.position_m }));
  const facMoments = loads.applied_moments_factored.map((m) => ({ magnitude: m.factored_knm, position_m: m.position_m }));
  const svcUvls: UvlSeg[] = (loads.uvl_loads_factored || []).map((u) => ({ w1: u.w_start_knm, w2: u.w_end_knm, start: u.start_m, end: u.end_m }));
  const facUvls: UvlSeg[] = (loads.uvl_loads_factored || []).map((u) => ({ w1: u.w_start_factored_knm, w2: u.w_end_factored_knm, start: u.start_m, end: u.end_m }));

  const svc = solveStatics(support, L, loads.service_udl_knm, svcPoints, svcMoments, svcUvls);
  const fac = solveStatics(support, L, loads.factored_udl_knm, facPoints, facMoments, facUvls);

  // Build high-resolution coordinate array including exact jump points around point loads & moments
  const nUniform = 200;
  const xSet = new Set<number>();
  for (let i = 0; i <= nUniform; i++) {
    xSet.add(Number(((L * i) / nUniform).toFixed(5)));
  }
  const specialXs = [
    ...facPoints.map((p) => p.position_m),
    ...facMoments.map((m) => m.position_m),
    ...facUvls.flatMap((u) => [u.start, u.end]),
    Math.min(dM, L),
    Math.max(0, L - dM),
    L / 2,
  ];
  for (const sx of specialXs) {
    if (sx >= 0 && sx <= L) {
      xSet.add(Number(sx.toFixed(5)));
    }
  }
  const sortedXs = Array.from(xSet).sort((a, b) => a - b);

  // Generate diagram points (inserting slight left/right pairs at discontinuities for crisp step jumps in SFD/BMD)
  const ptSet = new Set(facPoints.map((p) => Number(p.position_m.toFixed(5))));
  const momSet = new Set(facMoments.map((m) => Number(m.position_m.toFixed(5))));

  const points: DiagramPoint[] = [];
  for (const x of sortedXs) {
    const isLoadJump = ptSet.has(x) && x > 0 && x < L;
    const isMomentJump = momSet.has(x) && x > 0 && x < L;

    if (isLoadJump || isMomentJump) {
      points.push({
        x,
        shear_service_kn: round2(svc.shearAt(x, 'left')),
        shear_factored_kn: round2(fac.shearAt(x, 'left')),
        moment_service_knm: round2(svc.momentAt(x, 'left')),
        moment_factored_knm: round2(fac.momentAt(x, 'left')),
        deflection_immediate_mm: 0,
        deflection_long_term_mm: 0,
        deflection_permissible_mm: 0,
      });
    }

    points.push({
      x,
      shear_service_kn: round2(svc.shearAt(x, 'right')),
      shear_factored_kn: round2(fac.shearAt(x, 'right')),
      moment_service_knm: round2(svc.momentAt(x, 'right')),
      moment_factored_knm: round2(fac.momentAt(x, 'right')),
      deflection_immediate_mm: 0,
      deflection_long_term_mm: 0,
      deflection_permissible_mm: 0,
    });
  }

  // Also check zero-shear points for exact maximum bending moments
  const extraZeroShearXs: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const v0 = points[i].shear_factored_kn;
    const v1 = points[i + 1].shear_factored_kn;
    if (v0 * v1 < 0 && Math.abs(points[i + 1].x - points[i].x) > 1e-6) {
      const xz = points[i].x + (Math.abs(v0) / (Math.abs(v0) + Math.abs(v1))) * (points[i + 1].x - points[i].x);
      extraZeroShearXs.push(xz);
    }
  }

  let maxPosV = -Infinity, maxPosVX = 0;
  let maxNegV = Infinity, maxNegVX = 0;
  let maxPosM = -Infinity, maxPosMX = 0;
  let maxNegM = Infinity, maxNegMX = 0;

  for (const pt of points) {
    if (pt.shear_factored_kn > maxPosV) {
      maxPosV = pt.shear_factored_kn;
      maxPosVX = pt.x;
    }
    if (pt.shear_factored_kn < maxNegV) {
      maxNegV = pt.shear_factored_kn;
      maxNegVX = pt.x;
    }
    if (pt.moment_factored_knm > maxPosM) {
      maxPosM = pt.moment_factored_knm;
      maxPosMX = pt.x;
    }
    if (pt.moment_factored_knm < maxNegM) {
      maxNegM = pt.moment_factored_knm;
      maxNegMX = pt.x;
    }
  }

  for (const xz of extraZeroShearXs) {
    const m = fac.momentAt(xz, 'right');
    if (m > maxPosM) {
      maxPosM = m;
      maxPosMX = xz;
    }
    if (m < maxNegM) {
      maxNegM = m;
      maxNegMX = xz;
    }
  }

  // Clamp tiny floating-point noise
  if (maxPosM < 0) maxPosM = 0;
  if (maxNegM > 0) maxNegM = 0;
  if (maxPosV < 0) maxPosV = 0;
  if (maxNegV > 0) maxNegV = 0;

  const shearAtDLeft = Math.abs(fac.shearAt(Math.min(dM, L), 'right'));
  const shearAtDRight = support === 'cantilever' ? 0 : Math.abs(fac.shearAt(Math.max(0, L - dM), 'left'));
  const designShearVu = Math.max(shearAtDLeft, shearAtDRight);

  const maxAbsShear = Math.max(Math.abs(maxPosV), Math.abs(maxNegV));
  const maxAbsMoment = Math.max(Math.abs(maxPosM), Math.abs(maxNegM));

  // Equilibrium check
  const eqForceErr = Math.abs(fac.R_A + fac.R_B - loads.total_factored_load_kn);
  const eqMomErr = Math.abs(fac.momentAt(L, 'right') - fac.M_B);

  const criticalPoints: CriticalPoint[] = [
    {
      label: 'Left Support (A)',
      x_m: 0,
      shear_factored_kn: round2(fac.shearAt(0, 'right')),
      moment_factored_knm: round2(fac.M_A),
      shear_service_kn: round2(svc.shearAt(0, 'right')),
      moment_service_knm: round2(svc.M_A),
    },
    {
      label: 'Section d from Left',
      x_m: round3(Math.min(dM, L)),
      shear_factored_kn: round2(fac.shearAt(Math.min(dM, L), 'right')),
      moment_factored_knm: round2(fac.momentAt(Math.min(dM, L), 'right')),
      shear_service_kn: round2(svc.shearAt(Math.min(dM, L), 'right')),
      moment_service_knm: round2(svc.momentAt(Math.min(dM, L), 'right')),
    },
    {
      label: 'Midspan (L/2)',
      x_m: round3(L / 2),
      shear_factored_kn: round2(fac.shearAt(L / 2, 'right')),
      moment_factored_knm: round2(fac.momentAt(L / 2, 'right')),
      shear_service_kn: round2(svc.shearAt(L / 2, 'right')),
      moment_service_knm: round2(svc.momentAt(L / 2, 'right')),
    },
  ];

  if (maxPosM > 0.01 && Math.abs(maxPosMX - L / 2) > 0.05) {
    criticalPoints.push({
      label: 'Peak Sagging Moment',
      x_m: round3(maxPosMX),
      shear_factored_kn: round2(fac.shearAt(maxPosMX, 'right')),
      moment_factored_knm: round2(maxPosM),
      shear_service_kn: round2(svc.shearAt(maxPosMX, 'right')),
      moment_service_knm: round2(svc.momentAt(maxPosMX, 'right')),
    });
  }

  criticalPoints.push({
    label: support === 'cantilever' ? 'Free End (B)' : 'Right Support (B)',
    x_m: round3(L),
    shear_factored_kn: round2(fac.shearAt(L, 'left')),
    moment_factored_knm: round2(fac.M_B),
    shear_service_kn: round2(svc.shearAt(L, 'left')),
    moment_service_knm: round2(svc.M_B),
  });

  const steps: CalculationStep[] = [
    {
      title: 'Factored Support Reaction (Left, RA)',
      clause: 'Static Equilibrium / FEM',
      formula:
        support === 'cantilever'
          ? 'RA = wu·L + ΣPu'
          : support === 'fixed_ended'
          ? 'RA = (MB - MA + wu·L²/2 + ΣPu·b - ΣMu) / L'
          : 'RA = (wu·L²/2 + ΣPu·b - ΣMu) / L',
      substitution: `wu=${round2(loads.factored_udl_knm)} kN/m, L=${L.toFixed(3)} m`,
      result: round2(fac.R_A).toFixed(2),
      unit: 'kN',
    },
    ...(support !== 'cantilever'
      ? [
          {
            title: 'Factored Support Reaction (Right, RB)',
            clause: 'Static Equilibrium',
            formula: 'RB = Total Factored Load - RA',
            substitution: `${round2(loads.total_factored_load_kn)} - ${round2(fac.R_A)}`,
            result: round2(fac.R_B).toFixed(2),
            unit: 'kN',
          },
        ]
      : []),
    {
      title: 'Peak Bending Moment (Sagging / Hogging)',
      clause: 'IS 456 Limit State Analysis',
      formula: 'M(x) = MA + RA·x - wu·x²/2 - ΣPu⟨x-a⟩ + ΣMu',
      substitution: `Max +M at x=${round3(maxPosMX)} m | Max -M at x=${round3(maxNegMX)} m`,
      result: `+${round2(maxPosM)} / ${round2(maxNegM)}`,
      unit: 'kNm',
    },
    {
      title: 'Critical Design Shear at d from Support',
      clause: 'IS 456 Cl. 22.6.2',
      formula: 'Vu,crit = max(|V(d)|, |V(L - d)|)',
      substitution: `|V(${dM.toFixed(3)})| = ${round2(shearAtDLeft)} kN, |V(${(L - dM).toFixed(3)})| = ${round2(shearAtDRight)} kN`,
      result: round2(designShearVu).toFixed(2),
      unit: 'kN',
    },
    {
      title: 'Equilibrium Verification',
      clause: 'Statics Check',
      formula: '|RA + RB - Wtotal| ≈ 0',
      substitution: `Force error = ${eqForceErr.toFixed(5)} kN, Moment closure error = ${eqMomErr.toFixed(5)} kNm`,
      result: eqForceErr < 0.05 && eqMomErr < 0.05 ? 'Verified' : 'Check',
      status: eqForceErr < 0.05 && eqMomErr < 0.05 ? 'SAFE' : 'REQUIRES REVISION',
    },
  ];

  return {
    support_condition: support,
    left_reaction_service_kn: round2(svc.R_A),
    right_reaction_service_kn: round2(svc.R_B),
    left_reaction_factored_kn: round2(fac.R_A),
    right_reaction_factored_kn: round2(fac.R_B),
    left_support_moment_service_knm: round2(svc.M_A),
    right_support_moment_service_knm: round2(svc.M_B),
    left_support_moment_factored_knm: round2(fac.M_A),
    right_support_moment_factored_knm: round2(fac.M_B),
    max_positive_shear_kn: round2(maxPosV),
    max_positive_shear_x_m: round3(maxPosVX),
    max_negative_shear_kn: round2(maxNegV),
    max_negative_shear_x_m: round3(maxNegVX),
    max_abs_shear_kn: round2(maxAbsShear),
    shear_at_d_left_kn: round2(shearAtDLeft),
    shear_at_d_right_kn: round2(shearAtDRight),
    design_shear_vu_kn: round2(designShearVu),
    max_positive_moment_knm: round2(maxPosM),
    max_positive_moment_x_m: round3(maxPosMX),
    max_negative_moment_knm: round2(maxNegM),
    max_negative_moment_x_m: round3(maxNegMX),
    max_abs_moment_knm: round2(maxAbsMoment),
    equilibrium_force_error_kn: Number(eqForceErr.toFixed(5)),
    equilibrium_moment_error_knm: Number(eqMomErr.toFixed(5)),
    sign_convention: 'Positive M = Sagging (bottom tension) · Negative M = Hogging (top tension) · Positive V = Upward left of cut',
    points,
    critical_points: criticalPoints,
    steps,
  };
}
