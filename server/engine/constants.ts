import type { ConcreteGrade, SteelGrade } from '../../src/types/beam.ts';

export const CONCRETE_UNIT_WEIGHT_KNM3 = 25.0; // IS 875 Part 1 - Reinforced concrete
export const STANDARD_BAR_DIAS = [8, 10, 12, 16, 20, 25, 28, 32] as const;
export const STIRRUP_BAR_DIAS = [8, 10, 12] as const;
export const STEEL_ES_MPA = 200000;

export const CONCRETE_FCK: Record<ConcreteGrade, number> = {
  M20: 20,
  M25: 25,
  M30: 30,
  M35: 35,
  M40: 40,
};

export const STEEL_FY: Record<SteelGrade, number> = {
  Fe415: 415,
  Fe500: 500,
};

// IS 456:2000 Clause 38.1 Note - Limiting neutral axis depth ratio xu,max / d
export const XU_MAX_RATIO: Record<SteelGrade, number> = {
  Fe415: 0.4791, // rounded commonly as 0.48 (exact: 0.0035 / (0.0055 + 0.87*fy/Es) = 0.479)
  Fe500: 0.4560, // commonly 0.46 (exact: 0.456)
};

// IS 456:2000 Table 20 - Maximum shear stress τc,max (N/mm²)
export const TAU_C_MAX: Record<ConcreteGrade, number> = {
  M20: 2.8,
  M25: 3.1,
  M30: 3.5,
  M35: 3.7,
  M40: 4.0,
};

// IS 456:2000 Clause 26.2.1.1 - Design bond stress τbd (plain bars in tension, N/mm²)
export const TAU_BD_PLAIN: Record<ConcreteGrade, number> = {
  M20: 1.2,
  M25: 1.4,
  M30: 1.5,
  M35: 1.7,
  M40: 1.9,
};

// IS 456:2000 Annex B Table 21 - Permissible bending compressive stress σcbc (N/mm²) for modular ratio m = 280/(3*σcbc)
export const SIGMA_CBC: Record<ConcreteGrade, number> = {
  M20: 7.0,
  M25: 8.5,
  M30: 10.0,
  M35: 11.5,
  M40: 13.0,
};

// IS 456:2000 Table 19 - Design shear strength of concrete τc (N/mm²)
// Columns: pt (%)
const TABLE_19_PT = [0.15, 0.25, 0.50, 0.75, 1.00, 1.25, 1.50, 1.75, 2.00, 2.25, 2.50, 2.75, 3.00];
const TABLE_19_VALUES: Record<ConcreteGrade, number[]> = {
  M20: [0.28, 0.36, 0.48, 0.56, 0.62, 0.67, 0.72, 0.75, 0.79, 0.81, 0.82, 0.82, 0.82],
  M25: [0.29, 0.36, 0.49, 0.57, 0.64, 0.70, 0.74, 0.78, 0.82, 0.85, 0.88, 0.90, 0.92],
  M30: [0.29, 0.37, 0.50, 0.59, 0.66, 0.71, 0.76, 0.80, 0.84, 0.88, 0.91, 0.94, 0.96],
  M35: [0.29, 0.37, 0.50, 0.59, 0.67, 0.73, 0.78, 0.82, 0.86, 0.90, 0.93, 0.96, 0.99],
  M40: [0.30, 0.38, 0.51, 0.60, 0.68, 0.74, 0.79, 0.84, 0.88, 0.92, 0.95, 0.98, 1.01],
};

export function interpolateTauC(grade: ConcreteGrade, ptPercent: number): number {
  const vals = TABLE_19_VALUES[grade];
  const pt = Math.max(0.15, Math.min(3.0, ptPercent));
  for (let i = 0; i < TABLE_19_PT.length - 1; i++) {
    const p0 = TABLE_19_PT[i];
    const p1 = TABLE_19_PT[i + 1];
    if (pt >= p0 && pt <= p1) {
      const ratio = (pt - p0) / (p1 - p0);
      return vals[i] + ratio * (vals[i + 1] - vals[i]);
    }
  }
  return vals[vals.length - 1];
}

// Stress in compression steel fsc (MPa) from strain esc using IS 456:2000 SP 16 bilinear/table interpolation
export function getSteelStressFromStrain(grade: SteelGrade, strain: number): number {
  const absStrain = Math.abs(strain);
  const fy = STEEL_FY[grade];
  const fyd = 0.87 * fy;

  if (grade === 'Fe415') {
    const pts: Array<[number, number]> = [
      [0.00000, 0.0],
      [0.00144, 288.7],
      [0.00163, 306.7],
      [0.00192, 324.8],
      [0.00241, 342.8],
      [0.00276, 351.8],
      [0.00380, 360.9],
    ];
    if (absStrain >= 0.00380) return fyd;
    for (let i = 0; i < pts.length - 1; i++) {
      if (absStrain >= pts[i][0] && absStrain <= pts[i + 1][0]) {
        const t = (absStrain - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + t * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return Math.min(absStrain * STEEL_ES_MPA, 288.7);
  } else {
    // Fe500 per SP 16 Table F / IS 456 Fig. 23A
    const pts: Array<[number, number]> = [
      [0.00000, 0.0],
      [0.00174, 347.8],
      [0.00195, 369.6],
      [0.00226, 391.3],
      [0.00277, 413.0],
      [0.00312, 423.9],
      [0.00417, 434.8],
    ];
    if (absStrain >= 0.00417) return fyd;
    for (let i = 0; i < pts.length - 1; i++) {
      if (absStrain >= pts[i][0] && absStrain <= pts[i + 1][0]) {
        const t = (absStrain - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + t * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return Math.min(absStrain * STEEL_ES_MPA, 347.8);
  }
}

export function barAreaMm2(diaMm: number): number {
  return (Math.PI * diaMm * diaMm) / 4;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
