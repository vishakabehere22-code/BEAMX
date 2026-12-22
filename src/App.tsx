/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import {
  AppSettings,
  BeamDesignResult,
  BeamInput,
  BeamType,
  DashboardSummary,
  SavedDesignRecord,
} from './types/beam.ts';
import {
  analyzeBeamApi,
  deleteDesignApi,
  downloadPdfPreviewApi,
  downloadSavedPdfApi,
  fetchDashboardApi,
  fetchSettingsApi,
  getDesignApi,
  listDesignsApi,
  saveDesignApi,
  saveSettingsApi,
  updateDesignApi,
} from './utils/api.ts';
import { NavSection, createDefaultBeamInput } from './utils/defaults.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { StatusText } from './components/StatusText.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { BeamInputView } from './components/views/BeamInputView.tsx';
import { GeometryView, LoadAnalysisView } from './components/views/GeometryAndLoadsViews.tsx';
import { AnalysisOverviewView, DiagramSingleView } from './components/views/AnalysisViews.tsx';
import {
  DetailingView,
  DevelopmentLengthView,
  FlangedBeamView,
  RccDesignView,
} from './components/views/DesignAndDetailingViews.tsx';
import {
  HistoryView,
  ReportsView,
  SettingsView,
} from './components/views/HistoryReportsSettingsViews.tsx';

import { CompareView } from './components/views/CompareView.tsx';

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  new_design: 'New Beam Design',
  compare: 'Compare Beams',
  geometry: 'Beam Geometry',
  loads: 'Load Analysis',
  analysis: 'Structural Analysis',
  sfd: 'SFD Diagram',
  bmd: 'BMD Diagram',
  deflection: 'Deflection Analysis',
  rcc_design: 'RCC Design',
  dev_length: 'Development Length',
  detailing: 'Reinforcement Detailing',
  t_beam: 'T-Beam Design',
  l_beam: 'L-Beam Design',
  history: 'Design History',
  reports: 'Reports',
  settings: 'Settings',
};

export default function App() {
  const [active, setActive] = useState<NavSection>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [input, setInput] = useState<BeamInput>(() => createDefaultBeamInput('rectangular'));
  const [result, setResult] = useState<BeamDesignResult | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [designs, setDesigns] = useState<Array<Omit<SavedDesignRecord, 'input' | 'result'>>>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const showToast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const [dash, list] = await Promise.all([fetchDashboardApi(), listDesignsApi()]);
      setDashboard(dash);
      setDesigns(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load database summary', 'error');
    }
  }, [showToast]);

  const runAnalysis = useCallback(async (nextInput: BeamInput) => {
    setAnalyzing(true);
    try {
      const res = await analyzeBeamApi(nextInput);
      setResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Calculation error', 'error');
    } finally {
      setAnalyzing(false);
    }
  }, [showToast]);

  // Initial load: settings + dashboard + initial calculation of workspace draft
  useEffect(() => {
    fetchSettingsApi()
      .then((s) => {
        setSettings(s);
      })
      .catch(() => {});
    refreshDashboard();
    runAnalysis(input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced real-time recalculation when beam input changes
  useEffect(() => {
    const timer = setTimeout(() => {
      runAnalysis(input);
    }, 260);
    return () => clearTimeout(timer);
  }, [input, runAnalysis]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = editingId
        ? await updateDesignApi(editingId, input)
        : await saveDesignApi(input);
      setEditingId(saved.id);
      setResult(saved.result);
      await refreshDashboard();
      showToast(editingId ? `Updated ${saved.beam_id} in database.` : `Saved ${saved.beam_id} to database.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save design', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDesign = async (id: number) => {
    try {
      const record = await getDesignApi(id);
      setInput(record.input);
      setResult(record.result);
      setEditingId(record.id);
      setActive('new_design');
      showToast(`Loaded ${record.beam_id} (${record.project_name}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load design', 'error');
    }
  };

  const handleDeleteDesign = async (id: number) => {
    try {
      await deleteDesignApi(id);
      if (editingId === id) setEditingId(null);
      await refreshDashboard();
      showToast('Design deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleHistoryFilter = async (search: string, status: string, beamType: string) => {
    setHistoryLoading(true);
    try {
      const list = await listDesignsApi({ search, status, beam_type: beamType });
      setDesigns(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Filter failed', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleStartPreset = (type: BeamType, goToSection?: NavSection) => {
    const preset = createDefaultBeamInput(type);
    if (settings) {
      preset.concrete_grade = settings.default_concrete_grade;
      preset.steel_grade = settings.default_steel_grade;
      preset.bar_type = settings.default_bar_type;
      preset.clear_cover_mm = settings.default_cover_mm;
      preset.aggregate_size_mm = settings.default_aggregate_size_mm;
      preset.anchorage_hook_type = settings.default_hook_type;
    }
    setEditingId(null);
    setInput(preset);
    setActive(goToSection || (type === 't_beam' ? 't_beam' : type === 'l_beam' ? 'l_beam' : 'new_design'));
  };

  const handleDownloadCurrentPdf = async () => {
    try {
      await downloadPdfPreviewApi(input);
      showToast('PDF engineering report generated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed', 'error');
    }
  };

  const handleDownloadSavedPdf = async (id: number, beamId: string) => {
    try {
      await downloadSavedPdfApi(id, beamId);
      showToast(`Downloaded PDF for ${beamId}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed', 'error');
    }
  };

  const handleSaveSettings = async (partial: Partial<AppSettings>) => {
    try {
      const updated = await saveSettingsApi(partial);
      setSettings(updated);
      showToast('Settings updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save settings', 'error');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] text-slate-900">
      <Sidebar
        active={active}
        onSelect={setActive}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="font-semibold text-slate-900 whitespace-nowrap">{SECTION_TITLES[active]}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-slate-500 truncate hidden sm:inline">
                {input.project_name} · {input.beam_id}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {result && (
              <div className="hidden md:block">
                <StatusText status={result.overall_status} compact />
              </div>
            )}
            <button
              onClick={() => {
                setEditingId(null);
                setInput(createDefaultBeamInput('rectangular'));
                setActive('new_design');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1528] hover:bg-[#162744] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Design
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {active === 'dashboard' && (
            <DashboardView
              dashboard={dashboard}
              loading={!dashboard}
              onNavigate={setActive}
              onLoadDesign={handleLoadDesign}
              onDeleteDesign={handleDeleteDesign}
              onDownloadPdf={handleDownloadSavedPdf}
              onStartPreset={(type) => handleStartPreset(type, 'new_design')}
            />
          )}
          {active === 'new_design' && (
            <BeamInputView
              input={input}
              result={result}
              analyzing={analyzing}
              saving={saving}
              editingId={editingId}
              onChange={setInput}
              onAnalyze={() => runAnalysis(input)}
              onSave={handleSave}
              onDownloadPdf={handleDownloadCurrentPdf}
              onLoadPreset={(bt) => handleStartPreset(bt, 'new_design')}
            />
          )}
          {active === 'compare' && (
            <CompareView
              currentInput={input}
              currentResult={result}
              savedDesigns={designs}
            />
          )}
          {active === 'geometry' && (
            <GeometryView input={input} result={result} onChange={setInput} />
          )}
          {active === 'loads' && (
            <LoadAnalysisView result={result} onNavigateEdit={() => setActive('new_design')} />
          )}
          {active === 'analysis' && <AnalysisOverviewView result={result} />}
          {active === 'sfd' && <DiagramSingleView kind="sfd" result={result} />}
          {active === 'bmd' && <DiagramSingleView kind="bmd" result={result} />}
          {active === 'deflection' && <DiagramSingleView kind="deflection" result={result} />}
          {active === 'rcc_design' && <RccDesignView result={result} />}
          {active === 'dev_length' && <DevelopmentLengthView result={result} />}
          {active === 'detailing' && <DetailingView result={result} />}
          {active === 't_beam' && (
            <FlangedBeamView
              kind="t_beam"
              result={result}
              onSwitchToBeamType={(t) => handleStartPreset(t, 't_beam')}
            />
          )}
          {active === 'l_beam' && (
            <FlangedBeamView
              kind="l_beam"
              result={result}
              onSwitchToBeamType={(t) => handleStartPreset(t, 'l_beam')}
            />
          )}
          {active === 'history' && (
            <HistoryView
              designs={designs}
              loading={historyLoading}
              onRefresh={handleHistoryFilter}
              onLoadDesign={handleLoadDesign}
              onDeleteDesign={handleDeleteDesign}
              onDownloadPdf={handleDownloadSavedPdf}
            />
          )}
          {active === 'reports' && (
            <ReportsView
              result={result}
              savedDesigns={designs}
              onDownloadCurrentPdf={handleDownloadCurrentPdf}
              onDownloadSavedPdf={handleDownloadSavedPdf}
            />
          )}
          {active === 'settings' && (
            <SettingsView settings={settings} onSave={handleSaveSettings} />
          )}
        </main>
      </div>

      {/* Transient Feedback Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg ${
            toast.kind === 'error' ? 'bg-red-700 text-white' : 'bg-[#0B1528] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
