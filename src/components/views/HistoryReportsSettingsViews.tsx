import { useState } from 'react';
import { Columns2, Download, FolderOpen, Search, Trash2 } from 'lucide-react';
import { AppSettings, BeamDesignResult, SavedDesignRecord } from '../../types/beam.ts';
import { formatBeamType, formatSupport } from '../../utils/defaults.ts';
import { compareDesignsApi } from '../../utils/api.ts';
import { StatusText } from '../StatusText.tsx';

export function HistoryView({
  designs,
  loading,
  onRefresh,
  onLoadDesign,
  onDeleteDesign,
  onDownloadPdf,
}: {
  designs: Array<Omit<SavedDesignRecord, 'input' | 'result'>>;
  loading: boolean;
  onRefresh: (search: string, status: string, beamType: string) => void;
  onLoadDesign: (id: number) => void;
  onDeleteDesign: (id: number) => void;
  onDownloadPdf: (id: number, beamId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [beamType, setBeamType] = useState('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [compared, setCompared] = useState<SavedDesignRecord[] | null>(null);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runCompare = async () => {
    if (selectedIds.length < 2) return;
    const rows = await compareDesignsApi(selectedIds);
    setCompared(rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Design History</h1>
          <p className="text-sm text-slate-500 mt-1">Search, reload, compare, download PDF reports, or delete saved SQLite beam designs.</p>
        </div>
        {selectedIds.length >= 2 && (
          <button
            onClick={runCompare}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8]"
          >
            <Columns2 className="w-4 h-4" />
            Compare Selected ({selectedIds.length})
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              onRefresh(e.target.value, status, beamType);
            }}
            placeholder="Search by project or beam ID..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            onRefresh(search, e.target.value, beamType);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="SAFE">SAFE</option>
          <option value="REQUIRES REVISION">REQUIRES REVISION</option>
          <option value="UNSAFE">UNSAFE</option>
          <option value="NOT VERIFIED">NOT VERIFIED</option>
        </select>
        <select
          value={beamType}
          onChange={(e) => {
            setBeamType(e.target.value);
            onRefresh(search, status, e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Beam Types</option>
          <option value="rectangular">Rectangular</option>
          <option value="t_beam">T-Beam</option>
          <option value="l_beam">L-Beam</option>
          <option value="cantilever">Cantilever</option>
          <option value="fixed_ended">Fixed-Ended</option>
        </select>
      </div>

      {/* Side-by-side comparison */}
      {compared && compared.length >= 2 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Side-by-Side Beam Comparison</h2>
            <button onClick={() => setCompared(null)} className="text-xs text-slate-500 hover:text-slate-900">Close</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold text-slate-600">Parameter</th>
                  {compared.map((c) => (
                    <th key={c.id} className="py-2.5 px-4 font-semibold text-slate-900">
                      {c.beam_id} <span className="font-normal text-slate-500">({c.project_name})</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Beam Type</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4 font-sans">{formatBeamType(c.beam_type)}</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Support</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4 font-sans">{formatSupport(c.support_condition)}</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Section (bw × D)</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.width_mm} × {c.overall_depth_mm} mm</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Effective Span</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.effective_span_m.toFixed(3)} m</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Materials</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.concrete_grade} / {c.steel_grade}</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Max Moment</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.max_moment_knm.toFixed(2)} kNm</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Max Shear</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.max_shear_kn.toFixed(2)} kN</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Long-Term Defl.</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.max_deflection_mm.toFixed(2)} mm</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Ast Prov / Req</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.ast_provided_mm2.toFixed(0)} / {c.ast_required_mm2.toFixed(0)} mm²</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Max Ld Required</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4">{c.ld_required_mm.toFixed(0)} mm</td>)}</tr>
                <tr><td className="py-2.5 px-4 font-sans text-slate-600">Overall Status</td>{compared.map((c) => <td key={c.id} className="py-2.5 px-4 font-sans"><StatusText status={c.overall_status} compact /></td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading design history...</div>
        ) : designs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">No matching beam designs found in database.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 w-8"></th>
                  <th className="py-2.5 px-4 font-semibold">Beam / Project</th>
                  <th className="py-2.5 px-4 font-semibold">Type & Support</th>
                  <th className="py-2.5 px-4 font-semibold">Section & Grade</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Span</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Max M</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Ld Req</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {designs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleSelect(row.id)}
                        aria-label={`Select ${row.beam_id} for comparison`}
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.beam_id}</div>
                      <div className="text-[11px] text-slate-500">{row.project_name} · {row.design_date}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div>{formatBeamType(row.beam_type)}</div>
                      <div className="text-[11px] text-slate-500">{formatSupport(row.support_condition)}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">{row.width_mm}×{row.overall_depth_mm} · {row.concrete_grade}/{row.steel_grade}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.effective_span_m.toFixed(2)} m</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.max_moment_knm.toFixed(1)} kNm</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.ld_required_mm.toFixed(0)} mm</td>
                    <td className="py-3 px-4"><StatusText status={row.overall_status} compact /></td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button onClick={() => onLoadDesign(row.id)} title="Open & Edit" className="p-1.5 rounded-md text-slate-600 hover:text-[#2563EB] hover:bg-blue-50"><FolderOpen className="w-3.5 h-3.5" /></button>
                        <button onClick={() => onDownloadPdf(row.id, row.beam_id)} title="Download PDF" className="p-1.5 rounded-md text-slate-600 hover:text-[#0891B2] hover:bg-cyan-50"><Download className="w-3.5 h-3.5" /></button>
                        <button onClick={() => onDeleteDesign(row.id)} title="Delete" className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportsView({
  result,
  savedDesigns,
  onDownloadCurrentPdf,
  onDownloadSavedPdf,
}: {
  result: BeamDesignResult | null;
  savedDesigns: Array<Omit<SavedDesignRecord, 'input' | 'result'>>;
  onDownloadCurrentPdf: () => void;
  onDownloadSavedPdf: (id: number, beamId: string) => void;
}) {
  const exportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.input.beam_id || 'beam'}_results.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Engineering Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Generate formal PDF structural calculation sheets with embedded SFD, BMD, Deflection, and reinforcement drawings.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">Active Design Report</div>
          <div className="text-lg font-semibold text-slate-900 mt-0.5">
            {result?.input.beam_id} — {result?.input.project_name}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {result?.section ? `${formatBeamType(result.input.beam_type)} · ${result.section.web_width_mm}×${result.section.overall_depth_mm} mm · ${result.input.concrete_grade}/${result.input.steel_grade}` : 'No valid calculation'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onDownloadCurrentPdf}
            disabled={!result?.valid}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Download PDF Report
          </button>
          <button
            onClick={exportJson}
            disabled={!result?.valid}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium disabled:opacity-50"
          >
            Export JSON
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Included PDF Report Sections</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-700">
          {[
            '01. Project & Beam Metadata',
            '02. Geometry & Material Properties',
            '03. Load Analysis & Combinations',
            '04. Support Reactions & Extremes',
            '05. Vector Shear Force Diagram (SFD)',
            '06. Vector Bending Moment Diagram (BMD)',
            '07. Cracked-Section Deflection Profile',
            '08. Flexural & Shear Design Summary',
            '09. Development Length & Anchorage Table',
            '10. Reinforcement Cross-Section Drawing',
            '11. Final Safety Verification Matrix',
            '12. IS 456:2000 References & Disclaimer',
          ].map((item) => (
            <div key={item} className="py-1.5 border-b border-slate-100 font-medium">{item}</div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Saved Design Reports</h2>
        </div>
        {savedDesigns.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Save a design to download archived PDF reports here.</div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {savedDesigns.map((d) => (
              <div key={d.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70">
                <div>
                  <span className="font-semibold text-slate-900">{d.beam_id}</span>
                  <span className="text-slate-500 ml-2">{d.project_name} · {d.design_date}</span>
                </div>
                <div className="flex items-center gap-4">
                  <StatusText status={d.overall_status} compact />
                  <button
                    onClick={() => onDownloadSavedPdf(d.id, d.beam_id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsView({
  settings,
  onSave,
}: {
  settings: AppSettings | null;
  onSave: (next: Partial<AppSettings>) => void;
}) {
  const [draft, setDraft] = useState<AppSettings>(
    settings || {
      default_concrete_grade: 'M25',
      default_steel_grade: 'Fe500',
      default_bar_type: 'deformed',
      default_cover_mm: 25,
      default_aggregate_size_mm: 20,
      default_hook_type: '90_bend',
      engineer_name: 'Structural Engineer',
      organization_name: 'BeamX Engineering Workspace',
      code_standard: 'IS 456:2000 (Limit State Method)',
    }
  );
  const [savedFlag, setSavedFlag] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Workspace Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Default design parameters persisted in the SQLite database for new beam calculations.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Engineer Name</label>
            <input type="text" value={draft.engineer_name} onChange={(e) => setDraft({ ...draft, engineer_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Organization</label>
            <input type="text" value={draft.organization_name} onChange={(e) => setDraft({ ...draft, organization_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Concrete Grade</label>
            <select value={draft.default_concrete_grade} onChange={(e) => setDraft({ ...draft, default_concrete_grade: e.target.value as AppSettings['default_concrete_grade'] })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {['M20', 'M25', 'M30', 'M35', 'M40'].map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Steel Grade</label>
            <select value={draft.default_steel_grade} onChange={(e) => setDraft({ ...draft, default_steel_grade: e.target.value as AppSettings['default_steel_grade'] })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              <option value="Fe415">Fe415</option>
              <option value="Fe500">Fe500</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Clear Cover (mm)</label>
            <input type="number" step="5" value={draft.default_cover_mm} onChange={(e) => setDraft({ ...draft, default_cover_mm: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Anchorage Bend</label>
            <select value={draft.default_hook_type} onChange={(e) => setDraft({ ...draft, default_hook_type: e.target.value as AppSettings['default_hook_type'] })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              <option value="90_bend">90° Standard Bend (8φ)</option>
              <option value="180_hook">180° Standard Hook (16φ)</option>
              <option value="none">Straight</option>
            </select>
          </div>
        </div>
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500">Standard: {draft.code_standard}</span>
          <div className="flex items-center gap-3">
            {savedFlag && <span className="text-xs font-medium text-emerald-700">Settings saved</span>}
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium">
              Save Preferences
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
