import { AlertCircle, Calculator, Download, Plus, Save, Trash2 } from 'lucide-react';
import {
  BeamDesignResult,
  BeamInput,
  BeamType,
  ConcreteGrade,
  ContinuousSpanInput,
  PointLoad,
  SteelGrade,
  SupportCondition,
  UvlLoad,
} from '../../types/beam.ts';
import { StatusText } from '../StatusText.tsx';
import { CrossSectionSVG } from '../ReinforcementDrawings.tsx';
import { formatBeamType } from '../../utils/defaults.ts';

interface BeamInputViewProps {
  input: BeamInput;
  result: BeamDesignResult | null;
  analyzing: boolean;
  saving: boolean;
  editingId: number | null;
  onChange: (next: BeamInput) => void;
  onAnalyze: () => void;
  onSave: () => void;
  onDownloadPdf: () => void;
  onLoadPreset: (type: BeamType) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] text-slate-900 font-mono tabular-nums';
const TEXT_INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] text-slate-900';
const LABEL_CLASS = 'block text-xs font-medium text-slate-600 mb-1';

export function BeamInputView({
  input,
  result,
  analyzing,
  saving,
  editingId,
  onChange,
  onAnalyze,
  onSave,
  onDownloadPdf,
  onLoadPreset,
}: BeamInputViewProps) {
  const update = <K extends keyof BeamInput>(key: K, val: BeamInput[K]) => {
    onChange({ ...input, [key]: val });
  };

  const handleBeamTypeChange = (type: BeamType) => {
    let support: SupportCondition = input.support_condition;
    if (type === 'cantilever') support = 'cantilever';
    else if (type === 'fixed_ended') support = 'fixed_ended';
    else if (type === 'continuous') support = 'continuous';
    else if ((support === 'cantilever' || support === 'continuous') && (type === 'rectangular' || type === 't_beam' || type === 'l_beam')) {
      support = 'simply_supported';
    }
    const nextSpans: ContinuousSpanInput[] | undefined =
      support === 'continuous'
        ? input.continuous_spans && input.continuous_spans.length >= 2
          ? input.continuous_spans
          : [
              { id: 'sp-1', clear_span_m: 5.0, right_support_width_mm: 300 },
              { id: 'sp-2', clear_span_m: 5.0, right_support_width_mm: 300 },
            ]
        : input.continuous_spans;
    onChange({
      ...input,
      beam_type: type,
      support_condition: support,
      continuous_spans: nextSpans,
      clear_span_m:
        support === 'continuous' && nextSpans
          ? Number(nextSpans.reduce((s, sp) => s + sp.clear_span_m, 0).toFixed(2))
          : input.clear_span_m,
      flange_thickness_mm:
        (type === 't_beam' || type === 'l_beam') && input.flange_thickness_mm === 0
          ? 125
          : input.flange_thickness_mm,
      actual_flange_width_mm:
        type === 't_beam' && input.actual_flange_width_mm <= input.width_mm
          ? 1400
          : type === 'l_beam' && input.actual_flange_width_mm <= input.width_mm
          ? 800
          : input.actual_flange_width_mm,
      slab_extension_mm: type === 'l_beam' && input.slab_extension_mm === 0 ? 550 : input.slab_extension_mm,
      right_support_width_mm: support === 'cantilever' ? 0 : Math.max(input.right_support_width_mm, 300),
    });
  };

  const handleSupportChange = (support: SupportCondition) => {
    const nextSpans: ContinuousSpanInput[] | undefined =
      support === 'continuous'
        ? input.continuous_spans && input.continuous_spans.length >= 2
          ? input.continuous_spans
          : [
              { id: 'sp-1', clear_span_m: 5.0, right_support_width_mm: 300 },
              { id: 'sp-2', clear_span_m: 5.0, right_support_width_mm: 300 },
            ]
        : input.continuous_spans;
    onChange({
      ...input,
      support_condition: support,
      continuous_spans: nextSpans,
      clear_span_m:
        support === 'continuous' && nextSpans
          ? Number(nextSpans.reduce((s, sp) => s + sp.clear_span_m, 0).toFixed(2))
          : input.clear_span_m,
      right_support_width_mm: support === 'cantilever' ? 0 : Math.max(input.right_support_width_mm, 300),
    });
  };

  const totalContinuousSpan =
    input.support_condition === 'continuous' && input.continuous_spans && input.continuous_spans.length > 0
      ? Number(input.continuous_spans.reduce((s, sp) => s + sp.clear_span_m, 0).toFixed(2))
      : input.clear_span_m;

  const updateContinuousSpans = (spans: ContinuousSpanInput[]) => {
    onChange({
      ...input,
      continuous_spans: spans,
      clear_span_m: Number(spans.reduce((s, sp) => s + (sp.clear_span_m || 0), 0).toFixed(2)),
    });
  };

  const addContinuousSpan = () => {
    const cur = input.continuous_spans || [];
    updateContinuousSpans([
      ...cur,
      { id: `sp-${Date.now()}`, clear_span_m: 5.0, right_support_width_mm: 300 },
    ]);
  };

  const updateSpan = (idx: number, patch: Partial<ContinuousSpanInput>) => {
    const next = [...(input.continuous_spans || [])];
    next[idx] = { ...next[idx], ...patch };
    updateContinuousSpans(next);
  };

  const removeSpan = (idx: number) => {
    const cur = input.continuous_spans || [];
    if (cur.length <= 2) return;
    updateContinuousSpans(cur.filter((_, i) => i !== idx));
  };

  const addPointLoad = () => {
    const next: PointLoad = {
      id: `pl-${Date.now()}`,
      magnitude_kn: 15,
      position_m: Number((input.clear_span_m / 2).toFixed(2)),
      load_type: 'live',
      label: `Load ${(input.point_loads?.length || 0) + 1}`,
    };
    update('point_loads', [...(input.point_loads || []), next]);
  };

  const updatePointLoad = (idx: number, patch: Partial<PointLoad>) => {
    const next = [...(input.point_loads || [])];
    next[idx] = { ...next[idx], ...patch };
    update('point_loads', next);
  };

  const removePointLoad = (idx: number) => {
    update(
      'point_loads',
      (input.point_loads || []).filter((_, i) => i !== idx)
    );
  };

  const addMoment = () => {
    update('applied_moments', [
      ...(input.applied_moments || []),
      {
        id: `m-${Date.now()}`,
        magnitude_knm: 15,
        position_m: Number((totalContinuousSpan / 2).toFixed(2)),
        load_type: 'live',
      },
    ]);
  };

  const addUvl = (shape: 'tri_up' | 'tri_down' | 'trap' = 'tri_up') => {
    const endPos = Number(
      (input.support_condition === 'continuous' && input.continuous_spans?.length
        ? input.continuous_spans[0].clear_span_m
        : input.clear_span_m
      ).toFixed(2)
    );
    const next: UvlLoad = {
      id: `uvl-${Date.now()}`,
      w_start_knm: shape === 'tri_up' ? 0 : shape === 'tri_down' ? 18 : 8,
      w_end_knm: shape === 'tri_up' ? 18 : shape === 'tri_down' ? 0 : 20,
      start_m: 0,
      end_m: endPos,
      load_type: 'live',
      label: shape === 'trap' ? 'Trapezoidal UVL' : 'Triangular UVL',
    };
    update('uvl_loads', [...(input.uvl_loads || []), next]);
  };

  const updateUvl = (idx: number, patch: Partial<UvlLoad>) => {
    const next = [...(input.uvl_loads || [])];
    next[idx] = { ...next[idx], ...patch };
    update('uvl_loads', next);
  };

  const removeUvl = (idx: number) => {
    update(
      'uvl_loads',
      (input.uvl_loads || []).filter((_, i) => i !== idx)
    );
  };

  const isContinuous = input.support_condition === 'continuous';
  const isFlanged = input.beam_type === 't_beam' || input.beam_type === 'l_beam';
  const errors = result?.validation_issues?.filter((i) => i.severity === 'error') || [];
  const warnings = result?.validation_issues?.filter((i) => i.severity === 'warning') || [];

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {editingId ? `Edit Beam Design — ${input.beam_id}` : 'New Beam Design'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure beam geometry, loading, material grades, and IS 456:2000 design preferences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onAnalyze}
            disabled={analyzing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Calculator className="w-4 h-4" />
            {analyzing ? 'Calculating...' : 'Analyze & Design'}
          </button>
          <button
            onClick={onSave}
            disabled={saving || !result?.valid}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1528] hover:bg-[#162744] text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : editingId ? 'Update Saved' : 'Save Design'}
          </button>
          <button
            onClick={onDownloadPdf}
            disabled={!result?.valid}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            PDF
          </button>
        </div>
      </div>

      {/* Benchmark Presets Row */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500 font-medium mr-1">Load preset:</span>
        {(['rectangular', 't_beam', 'l_beam', 'cantilever', 'fixed_ended', 'continuous'] as BeamType[]).map((bt) => (
          <button
            key={bt}
            onClick={() => onLoadPreset(bt)}
            className={`px-3 py-1.5 rounded-md border transition-colors whitespace-nowrap ${
              input.beam_type === bt
                ? 'bg-slate-900 text-white border-slate-900 font-medium'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {formatBeamType(bt)}
          </button>
        ))}
      </div>

      {/* Validation Alerts */}
      {errors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
            <AlertCircle className="w-4 h-4" />
            Input validation errors ({errors.length})
          </div>
          {errors.map((e, i) => (
            <div key={i} className="text-xs text-red-700 pl-6">• {e.message}</div>
          ))}
        </div>
      )}
      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-semibold text-amber-800">Engineering advisories</div>
          {warnings.map((w, i) => (
            <div key={i} className="text-xs text-amber-700">• {w.message}</div>
          ))}
        </div>
      )}

      {/* Two-column layout: Form left, Live Summary + Section Preview right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* A. Project Info */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">1. Project Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Project Name</label>
                <input
                  type="text"
                  value={input.project_name}
                  onChange={(e) => update('project_name', e.target.value)}
                  className={TEXT_INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Beam ID</label>
                <input
                  type="text"
                  value={input.beam_id}
                  onChange={(e) => update('beam_id', e.target.value)}
                  className={TEXT_INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Design Date</label>
                <input
                  type="date"
                  value={input.design_date}
                  onChange={(e) => update('design_date', e.target.value)}
                  className={TEXT_INPUT_CLASS}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Location / Grid</label>
                <input
                  type="text"
                  value={input.location}
                  onChange={(e) => update('location', e.target.value)}
                  className={TEXT_INPUT_CLASS}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Description</label>
                <input
                  type="text"
                  value={input.project_description}
                  onChange={(e) => update('project_description', e.target.value)}
                  className={TEXT_INPUT_CLASS}
                />
              </div>
            </div>
          </section>

          {/* B. Beam Type & Support */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">2. Beam Type & Support Condition</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLASS}>Beam Cross-Section / System</label>
                <select
                  value={input.beam_type}
                  onChange={(e) => handleBeamTypeChange(e.target.value as BeamType)}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="rectangular">Rectangular Beam</option>
                  <option value="t_beam">T-Beam (Flanged)</option>
                  <option value="l_beam">L-Beam (Edge Flanged)</option>
                  <option value="cantilever">Cantilever Beam</option>
                  <option value="fixed_ended">Fixed-Ended Beam</option>
                  <option value="continuous">Continuous Beam (Multi-Span)</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Support Condition (Independent)</label>
                <select
                  value={input.support_condition}
                  onChange={(e) => handleSupportChange(e.target.value as SupportCondition)}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="simply_supported">Simply Supported</option>
                  <option value="cantilever">Cantilever (Fixed-Free)</option>
                  <option value="fixed_ended">Fixed-Ended</option>
                  <option value="continuous">Continuous (Multi-Span)</option>
                </select>
              </div>
            </div>
          </section>

          {/* C. Beam Geometry */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold text-slate-900">3. Beam Geometry</h2>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={input.sizing_mode === 'auto'}
                  onChange={(e) => update('sizing_mode', e.target.checked ? 'auto' : 'manual')}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                Automatic beam sizing
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className={LABEL_CLASS}>{isContinuous ? 'Total Clear Span (m)' : 'Clear Span (m)'}</label>
                <input
                  type="number"
                  step="0.1"
                  disabled={isContinuous}
                  value={isContinuous ? totalContinuousSpan : input.clear_span_m}
                  onChange={(e) => update('clear_span_m', Number(e.target.value))}
                  className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-500`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Left Support (mm)</label>
                <input
                  type="number"
                  step="10"
                  value={input.left_support_width_mm}
                  onChange={(e) => update('left_support_width_mm', Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Right Support (mm)</label>
                <input
                  type="number"
                  step="10"
                  disabled={input.support_condition === 'cantilever' || isContinuous}
                  value={input.right_support_width_mm}
                  onChange={(e) => update('right_support_width_mm', Number(e.target.value))}
                  className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-400`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Clear Cover (mm)</label>
                <input
                  type="number"
                  step="5"
                  value={input.clear_cover_mm}
                  onChange={(e) => update('clear_cover_mm', Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>{isFlanged ? 'Web Width bw (mm)' : 'Beam Width b (mm)'}</label>
                <input
                  type="number"
                  step="10"
                  disabled={input.sizing_mode === 'auto'}
                  value={input.width_mm}
                  onChange={(e) => update('width_mm', Number(e.target.value))}
                  className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-400`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Overall Depth D (mm)</label>
                <input
                  type="number"
                  step="25"
                  disabled={input.sizing_mode === 'auto'}
                  value={input.overall_depth_mm}
                  onChange={(e) => update('overall_depth_mm', Number(e.target.value))}
                  className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-400`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Aggregate Size (mm)</label>
                <select
                  value={input.aggregate_size_mm}
                  onChange={(e) => update('aggregate_size_mm', Number(e.target.value))}
                  className={INPUT_CLASS}
                >
                  <option value={10}>10 mm</option>
                  <option value={12}>12 mm</option>
                  <option value={20}>20 mm</option>
                  <option value={25}>25 mm</option>
                  <option value={40}>40 mm</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Effective Depth d (mm)</label>
                <input
                  type="number"
                  disabled={input.auto_effective_depth}
                  value={input.auto_effective_depth ? (result?.section?.effective_depth_mm ?? input.overall_depth_mm - 43) : (input.effective_depth_mm ?? input.overall_depth_mm - 43)}
                  onChange={(e) => update('effective_depth_mm', Number(e.target.value))}
                  className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-500`}
                />
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={input.auto_effective_depth}
                    onChange={(e) => update('auto_effective_depth', e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Auto calculate d
                </label>
              </div>
            </div>

            {/* Dynamic Continuous Beam Spans Editor */}
            {isContinuous && (
              <div className="mt-5 pt-4 border-t border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Continuous Beam Spans (Minimum 2)</div>
                    <div className="text-[11px] text-slate-500">Leave per-span DL/LL blank to use the global UDL values below.</div>
                  </div>
                  <button
                    onClick={addContinuousSpan}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Span
                  </button>
                </div>
                <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-slate-500 px-1">
                  <div className="col-span-2">Span</div>
                  <div className="col-span-3">Clear Span (m)</div>
                  <div className="col-span-2">Right Sup (mm)</div>
                  <div className="col-span-2">DL Override</div>
                  <div className="col-span-2">LL Override</div>
                  <div className="col-span-1" />
                </div>
                {(input.continuous_spans || []).map((sp, idx) => (
                  <div key={sp.id} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-2 text-xs font-medium text-slate-700 px-1">Span {idx + 1}</div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        step="0.1"
                        min="0.5"
                        value={sp.clear_span_m}
                        onChange={(e) => updateSpan(idx, { clear_span_m: Number(e.target.value) })}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        step="10"
                        min="0"
                        value={sp.right_support_width_mm}
                        onChange={(e) => updateSpan(idx, { right_support_width_mm: Number(e.target.value) })}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder={`${input.dead_load_knm}`}
                        value={sp.dead_load_knm ?? ''}
                        onChange={(e) =>
                          updateSpan(idx, { dead_load_knm: e.target.value === '' ? undefined : Number(e.target.value) })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder={`${input.live_load_knm}`}
                        value={sp.live_load_knm ?? ''}
                        onChange={(e) =>
                          updateSpan(idx, { live_load_knm: e.target.value === '' ? undefined : Number(e.target.value) })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        onClick={() => removeSpan(idx)}
                        disabled={(input.continuous_spans || []).length <= 2}
                        className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md"
                        aria-label="Remove span"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Dynamic Flange Inputs */}
            {isFlanged && (
              <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Flange Thickness Df (mm)</label>
                  <input
                    type="number"
                    step="5"
                    value={input.flange_thickness_mm}
                    onChange={(e) => update('flange_thickness_mm', Number(e.target.value))}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Actual Flange Width (mm)</label>
                  <input
                    type="number"
                    step="50"
                    value={input.actual_flange_width_mm}
                    onChange={(e) => update('actual_flange_width_mm', Number(e.target.value))}
                    className={INPUT_CLASS}
                  />
                </div>
                {input.beam_type === 'l_beam' && (
                  <>
                    <div>
                      <label className={LABEL_CLASS}>Slab Extension (mm)</label>
                      <input
                        type="number"
                        step="50"
                        value={input.slab_extension_mm}
                        onChange={(e) => update('slab_extension_mm', Number(e.target.value))}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Flange Direction</label>
                      <select
                        value={input.flange_direction}
                        onChange={(e) => update('flange_direction', e.target.value as 'left' | 'right')}
                        className={TEXT_INPUT_CLASS}
                      >
                        <option value="right">Right Side</option>
                        <option value="left">Left Side</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* D. Loading Details */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">4. Loading Details</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={input.include_self_weight}
                    onChange={(e) => update('include_self_weight', e.target.checked)}
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Include beam self-weight
                </label>
                {isFlanged && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(input.slab_self_weight_included)}
                      onChange={(e) => update('slab_self_weight_included', e.target.checked)}
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Slab weight already in DL (rib only)
                  </label>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={LABEL_CLASS}>Dead Load UDL (kN/m)</label>
                <input
                  type="number"
                  step="0.5"
                  value={input.dead_load_knm}
                  onChange={(e) => update('dead_load_knm', Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Live Load UDL (kN/m)</label>
                <input
                  type="number"
                  step="0.5"
                  value={input.live_load_knm}
                  onChange={(e) => update('live_load_knm', Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Additional Dead Load (kN/m)</label>
                <input
                  type="number"
                  step="0.5"
                  value={input.additional_dead_load_knm}
                  onChange={(e) => update('additional_dead_load_knm', Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Dynamic Point Loads */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">Point Loads</span>
                <button
                  onClick={addPointLoad}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Point Load
                </button>
              </div>
              {(input.point_loads || []).length === 0 ? (
                <p className="text-xs text-slate-400">No point loads applied.</p>
              ) : (
                <div className="space-y-2">
                  {input.point_loads.map((pl, idx) => (
                    <div key={pl.id} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4">
                        <input
                          type="number"
                          step="1"
                          value={pl.magnitude_kn}
                          onChange={(e) => updatePointLoad(idx, { magnitude_kn: Number(e.target.value) })}
                          placeholder="kN"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          step="0.1"
                          value={pl.position_m}
                          onChange={(e) => updatePointLoad(idx, { position_m: Number(e.target.value) })}
                          placeholder="pos (m)"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-3">
                        <select
                          value={pl.load_type}
                          onChange={(e) => updatePointLoad(idx, { load_type: e.target.value as 'dead' | 'live' })}
                          className={TEXT_INPUT_CLASS}
                        >
                          <option value="live">Live (kN)</option>
                          <option value="dead">Dead (kN)</option>
                        </select>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          onClick={() => removePointLoad(idx)}
                          className="p-2 text-slate-400 hover:text-red-600 rounded-md"
                          aria-label="Remove point load"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Applied Concentrated Moments */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">Applied Concentrated Moments</span>
                <button
                  onClick={addMoment}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Moment
                </button>
              </div>
              {(input.applied_moments || []).length === 0 ? (
                <p className="text-xs text-slate-400">No external concentrated moments applied.</p>
              ) : (
                <div className="space-y-2">
                  {input.applied_moments.map((am, idx) => (
                    <div key={am.id} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4">
                        <input
                          type="number"
                          step="1"
                          value={am.magnitude_knm}
                          onChange={(e) => {
                            const next = [...input.applied_moments];
                            next[idx] = { ...next[idx], magnitude_knm: Number(e.target.value) };
                            update('applied_moments', next);
                          }}
                          placeholder="kNm"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          step="0.1"
                          value={am.position_m}
                          onChange={(e) => {
                            const next = [...input.applied_moments];
                            next[idx] = { ...next[idx], position_m: Number(e.target.value) };
                            update('applied_moments', next);
                          }}
                          placeholder="pos (m)"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-3">
                        <select
                          value={am.load_type}
                          onChange={(e) => {
                            const next = [...input.applied_moments];
                            next[idx] = { ...next[idx], load_type: e.target.value as 'dead' | 'live' };
                            update('applied_moments', next);
                          }}
                          className={TEXT_INPUT_CLASS}
                        >
                          <option value="live">Live (kNm)</option>
                          <option value="dead">Dead (kNm)</option>
                        </select>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          onClick={() => update('applied_moments', input.applied_moments.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-400 hover:text-red-600 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Uniformly Varying Loads (UVL — Triangular / Trapezoidal) */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-700">UVL Loads (Triangular / Trapezoidal)</span>
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                  <button
                    onClick={() => addUvl('tri_up')}
                    className="text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    + Triangular (0→w)
                  </button>
                  <button
                    onClick={() => addUvl('tri_down')}
                    className="text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    + Triangular (w→0)
                  </button>
                  <button
                    onClick={() => addUvl('trap')}
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Trapezoidal
                  </button>
                </div>
              </div>
              {(input.uvl_loads || []).length === 0 ? (
                <p className="text-xs text-slate-400">No triangular or trapezoidal varying loads applied.</p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-slate-500 px-1">
                    <div className="col-span-2">w₁ (kN/m)</div>
                    <div className="col-span-2">w₂ (kN/m)</div>
                    <div className="col-span-2">Start (m)</div>
                    <div className="col-span-2">End (m)</div>
                    <div className="col-span-3">Load Type</div>
                    <div className="col-span-1" />
                  </div>
                  {(input.uvl_loads || []).map((uvl, idx) => (
                    <div key={uvl.id} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-2">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={uvl.w_start_knm}
                          onChange={(e) => updateUvl(idx, { w_start_knm: Number(e.target.value) })}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={uvl.w_end_knm}
                          onChange={(e) => updateUvl(idx, { w_end_knm: Number(e.target.value) })}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={uvl.start_m}
                          onChange={(e) => updateUvl(idx, { start_m: Number(e.target.value) })}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={uvl.end_m}
                          onChange={(e) => updateUvl(idx, { end_m: Number(e.target.value) })}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="col-span-3">
                        <select
                          value={uvl.load_type}
                          onChange={(e) => updateUvl(idx, { load_type: e.target.value as 'dead' | 'live' })}
                          className={TEXT_INPUT_CLASS}
                        >
                          <option value="live">Live (kN/m)</option>
                          <option value="dead">Dead (kN/m)</option>
                        </select>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          onClick={() => removeUvl(idx)}
                          className="p-2 text-slate-400 hover:text-red-600 rounded-md"
                          aria-label="Remove UVL load"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* E. Materials & F. Design Preferences */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">5. Materials & Design Preferences</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div>
                <label className={LABEL_CLASS}>Concrete Grade</label>
                <select
                  value={input.concrete_grade}
                  onChange={(e) => update('concrete_grade', e.target.value as ConcreteGrade)}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="M20">M20 (20 MPa)</option>
                  <option value="M25">M25 (25 MPa)</option>
                  <option value="M30">M30 (30 MPa)</option>
                  <option value="M35">M35 (35 MPa)</option>
                  <option value="M40">M40 (40 MPa)</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Steel Grade</label>
                <select
                  value={input.steel_grade}
                  onChange={(e) => update('steel_grade', e.target.value as SteelGrade)}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="Fe415">Fe415 (HYSD)</option>
                  <option value="Fe500">Fe500 (HYSD)</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Bar Surface Type</label>
                <select
                  value={input.bar_type}
                  onChange={(e) => update('bar_type', e.target.value as 'deformed' | 'plain')}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="deformed">Deformed (HYSD)</option>
                  <option value="plain">Plain Mild Steel</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Flexural Design Mode</label>
                <select
                  value={input.reinforcement_mode}
                  onChange={(e) => update('reinforcement_mode', e.target.value as 'auto' | 'singly' | 'doubly')}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="auto">Automatic (Singly / Doubly)</option>
                  <option value="singly">Force Singly Reinforced</option>
                  <option value="doubly">Force Doubly Reinforced</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Bar Selection</label>
                <select
                  value={input.selection_mode}
                  onChange={(e) => update('selection_mode', e.target.value as 'auto' | 'manual')}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="auto">Automatic Optimal</option>
                  <option value="manual">Manual Override</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>End Anchorage Bend</label>
                <select
                  value={input.anchorage_hook_type || '90_bend'}
                  onChange={(e) => update('anchorage_hook_type', e.target.value as 'none' | '90_bend' | '180_hook')}
                  className={TEXT_INPUT_CLASS}
                >
                  <option value="90_bend">90° Standard Bend (8φ)</option>
                  <option value="180_hook">180° Standard Hook (16φ)</option>
                  <option value="none">Straight (No Bend)</option>
                </select>
              </div>
            </div>

            {input.selection_mode === 'manual' && (
              <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className={LABEL_CLASS}>Bottom Bar Dia (mm)</label>
                  <select
                    value={input.manual_reinforcement?.bottom_bar_dia ?? 16}
                    onChange={(e) =>
                      update('manual_reinforcement', {
                        ...input.manual_reinforcement,
                        bottom_bar_dia: Number(e.target.value),
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    {[10, 12, 16, 20, 25, 28, 32].map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Bottom Count</label>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    value={input.manual_reinforcement?.bottom_bar_count ?? 4}
                    onChange={(e) =>
                      update('manual_reinforcement', {
                        ...input.manual_reinforcement,
                        bottom_bar_count: Number(e.target.value),
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Top Bar Dia (mm)</label>
                  <select
                    value={input.manual_reinforcement?.top_bar_dia ?? 12}
                    onChange={(e) =>
                      update('manual_reinforcement', {
                        ...input.manual_reinforcement,
                        top_bar_dia: Number(e.target.value),
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    {[8, 10, 12, 16, 20, 25].map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Top Count</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={input.manual_reinforcement?.top_bar_count ?? 2}
                    onChange={(e) =>
                      update('manual_reinforcement', {
                        ...input.manual_reinforcement,
                        top_bar_count: Number(e.target.value),
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Sticky Live Summary Panel */}
        <div className="xl:col-span-4 space-y-5 xl:sticky xl:top-20">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h2 className="text-sm font-semibold text-slate-900">Live Design Summary</h2>
              {result && <StatusText status={result.overall_status} compact />}
            </div>

            {result?.auto_sized_dimensions && (
              <div className="mb-3 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
                {result.auto_sized_dimensions.note}
              </div>
            )}

            {result?.valid && result.safety_checks.some((c) => c.status !== 'SAFE') && (
              <div className="mb-4 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                <div className="font-semibold text-amber-900">Checks requiring adjustment</div>
                {result.safety_checks
                  .filter((c) => c.status !== 'SAFE')
                  .map((c, idx) => (
                    <div key={`${c.check}-${idx}`} className="text-amber-800">
                      <span className="font-medium">{c.check}:</span>{' '}
                      <span className="font-mono tabular-nums">{c.demand} vs {c.capacity}</span>
                    </div>
                  ))}
              </div>
            )}

            {result?.valid && result.section && result.analysis && result.reinforcement && result.deflection && result.development_length ? (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Effective Span</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">{result.section.effective_span_m.toFixed(3)} m</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Section (bw × D)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">{result.section.web_width_mm} × {result.section.overall_depth_mm} mm</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Factored UDL</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">{result.loads?.factored_udl_knm.toFixed(2)} kN/m</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Self-Weight</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">{result.loads?.self_weight_knm.toFixed(2)} kN/m</dd>
                  </div>
                  {(result.loads?.total_uvl_factored_kn ?? 0) > 0 && (
                    <div className="col-span-2">
                      <dt className="text-slate-500">Total UVL Load (Factored / Service)</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {result.loads?.total_uvl_factored_kn?.toFixed(2)} kN / {result.loads?.total_uvl_service_kn?.toFixed(2)} kN
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-slate-500">Max Moment (Mu)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#2563EB]">{result.analysis.max_abs_moment_knm.toFixed(2)} kNm</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Max Shear (Vu)</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#0891B2]">{result.analysis.max_abs_shear_kn.toFixed(2)} kN</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Long-Term Defl.</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">{result.deflection.long_term_total_mm} mm</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Max Ld Required</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">{result.development_length.max_ld_required_mm} mm</dd>
                  </div>
                  <div className="col-span-2 pt-2 border-t border-slate-100">
                    <dt className="text-slate-500">Bottom / Top Reinforcement</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {result.reinforcement.bottom_bars.label} · {result.reinforcement.top_bars.label}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">Shear Stirrups</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {result.reinforcement.stirrup_legs}L-φ{result.reinforcement.stirrup_dia_mm} @ {result.reinforcement.stirrup_spacing_support_mm} mm c/c (support)
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 pt-4 border-t border-slate-100">
                  <CrossSectionSVG result={result} id="input-preview-cross-section" />
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                Resolve input validation errors to preview live structural results and section drawing.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
