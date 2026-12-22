import {
  AppSettings,
  BeamDesignResult,
  BeamInput,
  DashboardSummary,
  SavedDesignRecord,
} from '../types/beam.ts';

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function analyzeBeamApi(input: BeamInput): Promise<BeamDesignResult> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJson<BeamDesignResult>(res);
}

export async function fetchDashboardApi(): Promise<DashboardSummary> {
  const res = await fetch('/api/dashboard');
  return handleJson<DashboardSummary>(res);
}

export async function listDesignsApi(params?: {
  search?: string;
  status?: string;
  beam_type?: string;
}): Promise<Array<Omit<SavedDesignRecord, 'input' | 'result'>>> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.beam_type) qs.set('beam_type', params.beam_type);
  const res = await fetch(`/api/designs${qs.toString() ? `?${qs.toString()}` : ''}`);
  return handleJson<Array<Omit<SavedDesignRecord, 'input' | 'result'>>>(res);
}

export async function getDesignApi(id: number): Promise<SavedDesignRecord> {
  const res = await fetch(`/api/designs/${id}`);
  return handleJson<SavedDesignRecord>(res);
}

export async function saveDesignApi(input: BeamInput): Promise<SavedDesignRecord> {
  const res = await fetch('/api/designs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJson<SavedDesignRecord>(res);
}

export async function updateDesignApi(id: number, input: BeamInput): Promise<SavedDesignRecord> {
  const res = await fetch(`/api/designs/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJson<SavedDesignRecord>(res);
}

export async function deleteDesignApi(id: number): Promise<{ deleted: boolean; id: number }> {
  const res = await fetch(`/api/designs/${id}`, { method: 'DELETE' });
  return handleJson<{ deleted: boolean; id: number }>(res);
}

export async function compareDesignsApi(ids: number[]): Promise<SavedDesignRecord[]> {
  const res = await fetch('/api/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  return handleJson<SavedDesignRecord[]>(res);
}

export async function downloadPdfPreviewApi(input: BeamInput): Promise<void> {
  const res = await fetch('/api/pdf-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error('Could not generate PDF report. Please resolve validation errors first.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(input.beam_id || 'beam').replace(/[^a-zA-Z0-9_-]/g, '_')}_IS456_Report.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadSavedPdfApi(id: number, beamId: string): Promise<void> {
  const res = await fetch(`/api/designs/${id}/pdf`);
  if (!res.ok) throw new Error('Failed to download PDF report.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(beamId || 'beam').replace(/[^a-zA-Z0-9_-]/g, '_')}_IS456_Report.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchSettingsApi(): Promise<AppSettings> {
  const res = await fetch('/api/settings');
  return handleJson<AppSettings>(res);
}

export async function saveSettingsApi(partial: Partial<AppSettings>): Promise<AppSettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial),
  });
  return handleJson<AppSettings>(res);
}
