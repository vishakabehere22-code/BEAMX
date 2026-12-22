import type {
  BarArrangement,
  BeamInput,
  CalculationStep,
  FlexuralDesignResult,
  SectionPropertiesResult,
} from '../../src/types/beam.ts';
import { STANDARD_BAR_DIAS, barAreaMm2, round1, round2 } from './constants.ts';

function computeBarLayout(params: {
  role: BarArrangement['role'];
  reqArea: number;
  dia: number;
  count: number;
  bw: number;
  cover: number;
  stirrupDia: number;
  aggSize: number;
}): BarArrangement {
  const { role, reqArea, dia, count, bw, cover, stirrupDia, aggSize } = params;
  const availableWidth = bw - 2 * cover - 2 * stirrupDia;
  const minClearSpacing = Math.max(dia, aggSize + 5, 25);

  const areaPerBar = barAreaMm2(dia);
  const areaProvided = count * areaPerBar;

  // Max bars in single layer: n*dia + (n-1)*minClearSpacing <= availableWidth
  const maxOneLayer = Math.max(1, Math.floor((availableWidth + minClearSpacing) / (dia + minClearSpacing)));
  let layers = 1;
  let barsPerLayer: number[] = [count];
  let clearSpacing = count > 1 ? (availableWidth - count * dia) / (count - 1) : availableWidth;
  let fits = count <= maxOneLayer && clearSpacing >= minClearSpacing;

  if (count > maxOneLayer) {
    layers = Math.ceil(count / maxOneLayer);
    const base = Math.floor(count / layers);
    const rem = count % layers;
    barsPerLayer = [];
    for (let l = 0; l < layers; l++) {
      barsPerLayer.push(base + (l < rem ? 1 : 0));
    }
    const maxInAnyLayer = Math.max(...barsPerLayer);
    clearSpacing = maxInAnyLayer > 1 ? (availableWidth - maxInAnyLayer * dia) / (maxInAnyLayer - 1) : availableWidth;
    fits = layers <= 2 && clearSpacing >= minClearSpacing;
  }

  const spacingOk = clearSpacing >= minClearSpacing && clearSpacing <= 300;
  const util = areaProvided > 0 ? (reqArea / areaProvided) * 100 : 100;

  return {
    role,
    bar_dia_mm: dia,
    bar_count: count,
    layers,
    bars_per_layer: barsPerLayer,
    area_provided_mm2: round1(areaProvided),
    area_required_mm2: round1(reqArea),
    clear_spacing_mm: round1(Math.max(0, clearSpacing)),
    min_required_spacing_mm: round1(minClearSpacing),
    spacing_ok: spacingOk,
    fits_in_width: fits,
    utilization_pct: round1(util),
    label: `${count}–φ${dia}${layers > 1 ? ` (${layers} layers)` : ''}`,
  };
}

/**
 * Selects optimal practical reinforcement arrangement considering:
 * - Required steel area
 * - Physical fit in web width bw (max 2 layers)
 * - Minimum clear spacing per IS 456 Cl. 26.3.2
 * - Optional maximum bar diameter cap (used by development length auto-correction!)
 */
export function selectOptimalBars(params: {
  role: BarArrangement['role'];
  reqArea: number;
  bw: number;
  cover: number;
  stirrupDia: number;
  aggSize: number;
  minCount?: number;
  maxDiaAllowed?: number;
  manualDia?: number;
  manualCount?: number;
}): BarArrangement {
  const {
    role,
    reqArea,
    bw,
    cover,
    stirrupDia,
    aggSize,
    minCount = 2,
    maxDiaAllowed = 32,
    manualDia,
    manualCount,
  } = params;

  if (manualDia && manualCount && manualDia > 0 && manualCount >= 1) {
    return computeBarLayout({
      role,
      reqArea,
      dia: manualDia,
      count: manualCount,
      bw,
      cover,
      stirrupDia,
      aggSize,
    });
  }

  const effectiveDias = STANDARD_BAR_DIAS.filter((d) => {
    if (d > maxDiaAllowed) return false;
    if (role === 'bottom_tension' || role === 'top_tension') return d >= 10;
    return d >= 8;
  });

  const candidates: Array<{ arr: BarArrangement; score: number }> = [];

  for (const dia of effectiveDias) {
    const areaOne = barAreaMm2(dia);
    const needed = Math.max(minCount, Math.ceil(reqArea / areaOne));
    if (needed > 12) continue;

    const arr = computeBarLayout({
      role,
      reqArea,
      dia,
      count: needed,
      bw,
      cover,
      stirrupDia,
      aggSize,
    });

    if (arr.area_provided_mm2 < reqArea - 0.5) continue;
    if (!arr.fits_in_width) continue;

    // Prefer single layer, minimal steel waste, practical bar diameters (12–25 mm)
    const wasteRatio = reqArea > 0 ? (arr.area_provided_mm2 - reqArea) / reqArea : (arr.area_provided_mm2 / 200);
    const layerPenalty = arr.layers > 1 ? 0.35 : 0;
    const countPenalty = arr.bar_count > 6 ? 0.12 : 0;
    const diaPenalty = dia === 8 ? 0.15 : dia >= 28 ? 0.1 : 0;
    const score = wasteRatio + layerPenalty + countPenalty + diaPenalty;

    candidates.push({ arr, score });
  }

  if (candidates.length === 0) {
    // Fallback: best available larger bar that maximizes area (flagged as not fitting / spacing fail)
    const fallbackDia = Math.min(maxDiaAllowed, 25);
    const needed = Math.max(minCount, Math.ceil(Math.max(reqArea, 1) / barAreaMm2(fallbackDia)));
    return computeBarLayout({
      role,
      reqArea,
      dia: fallbackDia,
      count: needed,
      bw,
      cover,
      stirrupDia,
      aggSize,
    });
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0].arr;
}

export function generateReinforcementSelection(params: {
  input: BeamInput;
  section: SectionPropertiesResult;
  flexure: FlexuralDesignResult;
  stirrupDia: number;
  maxBottomDiaAllowed?: number;
  maxTopDiaAllowed?: number;
}): {
  bottom: BarArrangement;
  top: BarArrangement;
  compression?: BarArrangement;
  steps: CalculationStep[];
} {
  const { input, section, flexure, stirrupDia, maxBottomDiaAllowed, maxTopDiaAllowed } = params;
  const isManual = input.selection_mode === 'manual' && input.manual_reinforcement;

  const bottomReq = Math.max(flexure.governing_bottom_ast_req_mm2, flexure.ast_min_mm2);
  const topTensionReq = flexure.governing_top_ast_req_mm2;
  const topCompReq = flexure.governing_top_asc_req_mm2;
  const topGovReq = Math.max(topTensionReq, topCompReq);

  const bottom = selectOptimalBars({
    role: 'bottom_tension',
    reqArea: bottomReq,
    bw: section.web_width_mm,
    cover: section.clear_cover_mm,
    stirrupDia,
    aggSize: input.aggregate_size_mm,
    minCount: 2,
    maxDiaAllowed: maxBottomDiaAllowed,
    manualDia: isManual ? input.manual_reinforcement?.bottom_bar_dia : undefined,
    manualCount: isManual ? input.manual_reinforcement?.bottom_bar_count : undefined,
  });

  // Top reinforcement: serves as hanger bars if no top tension/compression, or main hogging/compression bars
  const topRole: BarArrangement['role'] =
    topTensionReq > 10 ? 'top_tension' : topCompReq > 10 ? 'compression' : 'top_hanger';

  const top = selectOptimalBars({
    role: topRole,
    reqArea: topGovReq > 10 ? topGovReq : Math.max(2 * barAreaMm2(10), 0.1 * bottom.area_provided_mm2),
    bw: section.web_width_mm,
    cover: section.clear_cover_mm,
    stirrupDia,
    aggSize: input.aggregate_size_mm,
    minCount: 2,
    maxDiaAllowed: maxTopDiaAllowed,
    manualDia: isManual ? input.manual_reinforcement?.top_bar_dia : undefined,
    manualCount: isManual ? input.manual_reinforcement?.top_bar_count : undefined,
  });

  const steps: CalculationStep[] = [
    {
      title: 'Bottom Main Reinforcement Selection',
      clause: 'IS 456 Cl. 26.3.2 & 26.5.1',
      formula: 'Ast,prov = n × (π·φ²/4) ≥ Ast,req',
      substitution: `${bottom.bar_count} bars of φ${bottom.bar_dia_mm} mm (${bottom.layers} layer${bottom.layers > 1 ? 's' : ''}, clear spacing ${bottom.clear_spacing_mm} mm ≥ ${bottom.min_required_spacing_mm} mm)`,
      result: `${round1(bottom.area_provided_mm2)} mm² (${bottom.label})`,
      status: bottom.area_provided_mm2 >= bottomReq - 0.5 && bottom.fits_in_width ? 'SAFE' : 'REQUIRES REVISION',
    },
    {
      title: topRole === 'top_hanger' ? 'Top Hanger Reinforcement' : 'Top Main / Compression Reinforcement',
      clause: 'IS 456 Cl. 26.5.1.2',
      formula: 'Asc/Ast,top = n × (π·φ²/4)',
      substitution: `${top.bar_count} bars of φ${top.bar_dia_mm} mm (clear spacing ${top.clear_spacing_mm} mm)`,
      result: `${round1(top.area_provided_mm2)} mm² (${top.label})`,
      status: top.area_provided_mm2 >= (topGovReq > 10 ? topGovReq - 0.5 : 0) && top.fits_in_width ? 'SAFE' : 'REQUIRES REVISION',
    },
  ];

  // Side face reinforcement note (IS 456 Cl. 26.5.1.3)
  if (section.overall_depth_mm > 750) {
    const sfa = round2(0.001 * section.web_width_mm * section.overall_depth_mm);
    steps.push({
      title: 'Side Face Reinforcement Required',
      clause: 'IS 456 Cl. 26.5.1.3',
      formula: 'Asf = 0.1% of web area (distributed equally on both faces)',
      substitution: `0.001 × ${section.web_width_mm} × ${section.overall_depth_mm}`,
      result: round1(sfa).toFixed(1),
      unit: 'mm²',
      note: `Provide ${round1(sfa / 2)} mm² on each vertical face at ≤ 300 mm spacing.`,
    });
  }

  return {
    bottom,
    top,
    compression: topCompReq > 10 ? top : undefined,
    steps,
  };
}
