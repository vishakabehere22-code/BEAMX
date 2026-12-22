import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AppSettings,
  BeamDesignResult,
  BeamInput,
  DashboardSummary,
  SavedDesignRecord,
} from '../src/types/beam.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.join(DATA_DIR, 'beamx.db');

const db = new DatabaseSync(DB_PATH);

// MySQL-compatible schema using standard SQL types (TEXT/REAL/INTEGER)
db.exec(`
  CREATE TABLE IF NOT EXISTS beam_designs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_name TEXT NOT NULL,
    beam_id TEXT NOT NULL,
    beam_type TEXT NOT NULL,
    support_condition TEXT NOT NULL,
    concrete_grade TEXT NOT NULL,
    steel_grade TEXT NOT NULL,
    overall_status TEXT NOT NULL,
    effective_span_m REAL NOT NULL,
    width_mm REAL NOT NULL,
    overall_depth_mm REAL NOT NULL,
    max_moment_knm REAL NOT NULL,
    max_shear_kn REAL NOT NULL,
    max_deflection_mm REAL NOT NULL,
    ast_required_mm2 REAL NOT NULL,
    ast_provided_mm2 REAL NOT NULL,
    ld_required_mm REAL NOT NULL,
    design_date TEXT NOT NULL,
    input_json TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL
  );
`);

const DEFAULT_SETTINGS: AppSettings = {
  default_concrete_grade: 'M25',
  default_steel_grade: 'Fe500',
  default_bar_type: 'deformed',
  default_cover_mm: 25,
  default_aggregate_size_mm: 20,
  default_hook_type: '90_bend',
  engineer_name: 'Structural Engineer',
  organization_name: 'BeamX Engineering Workspace',
  code_standard: 'IS 456:2000 (Limit State Method)',
};

function rowToSummary(row: Record<string, unknown>): Omit<SavedDesignRecord, 'input' | 'result'> {
  return {
    id: Number(row.id),
    project_name: String(row.project_name),
    beam_id: String(row.beam_id),
    beam_type: row.beam_type as SavedDesignRecord['beam_type'],
    support_condition: row.support_condition as SavedDesignRecord['support_condition'],
    concrete_grade: row.concrete_grade as SavedDesignRecord['concrete_grade'],
    steel_grade: row.steel_grade as SavedDesignRecord['steel_grade'],
    overall_status: row.overall_status as SavedDesignRecord['overall_status'],
    effective_span_m: Number(row.effective_span_m),
    width_mm: Number(row.width_mm),
    overall_depth_mm: Number(row.overall_depth_mm),
    max_moment_knm: Number(row.max_moment_knm),
    max_shear_kn: Number(row.max_shear_kn),
    max_deflection_mm: Number(row.max_deflection_mm),
    ast_required_mm2: Number(row.ast_required_mm2),
    ast_provided_mm2: Number(row.ast_provided_mm2),
    ld_required_mm: Number(row.ld_required_mm),
    design_date: String(row.design_date),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function rowToFull(row: Record<string, unknown>): SavedDesignRecord {
  return {
    ...rowToSummary(row),
    input: JSON.parse(String(row.input_json)) as BeamInput,
    result: JSON.parse(String(row.result_json)) as BeamDesignResult,
  };
}

export function listDesigns(search?: string, statusFilter?: string, beamTypeFilter?: string): Array<Omit<SavedDesignRecord, 'input' | 'result'>> {
  const conditions: string[] = [];
  const params: Array<string> = [];

  if (search && search.trim()) {
    conditions.push('(project_name LIKE ? OR beam_id LIKE ?)');
    const pat = `%${search.trim()}%`;
    params.push(pat, pat);
  }
  if (statusFilter && statusFilter !== 'all') {
    conditions.push('overall_status = ?');
    params.push(statusFilter);
  }
  if (beamTypeFilter && beamTypeFilter !== 'all') {
    conditions.push('beam_type = ?');
    params.push(beamTypeFilter);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const stmt = db.prepare(`
    SELECT id, project_name, beam_id, beam_type, support_condition, concrete_grade, steel_grade,
           overall_status, effective_span_m, width_mm, overall_depth_mm, max_moment_knm, max_shear_kn,
           max_deflection_mm, ast_required_mm2, ast_provided_mm2, ld_required_mm, design_date, created_at, updated_at
    FROM beam_designs
    ${where}
    ORDER BY updated_at DESC, id DESC
  `);
  const rows = stmt.all(...params) as Array<Record<string, unknown>>;
  return rows.map(rowToSummary);
}

export function getDesignById(id: number): SavedDesignRecord | null {
  const stmt = db.prepare('SELECT * FROM beam_designs WHERE id = ?');
  const row = stmt.get(id) as Record<string, unknown> | undefined;
  return row ? rowToFull(row) : null;
}

export function saveDesign(input: BeamInput, result: BeamDesignResult): SavedDesignRecord {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO beam_designs (
      project_name, beam_id, beam_type, support_condition, concrete_grade, steel_grade,
      overall_status, effective_span_m, width_mm, overall_depth_mm, max_moment_knm, max_shear_kn,
      max_deflection_mm, ast_required_mm2, ast_provided_mm2, ld_required_mm, design_date,
      input_json, result_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    input.project_name || 'Untitled Project',
    input.beam_id || 'B1',
    input.beam_type,
    input.support_condition,
    input.concrete_grade,
    input.steel_grade,
    result.overall_status,
    result.section?.effective_span_m ?? input.clear_span_m,
    result.section?.web_width_mm ?? input.width_mm,
    result.section?.overall_depth_mm ?? input.overall_depth_mm,
    result.analysis?.max_abs_moment_knm ?? 0,
    result.analysis?.max_abs_shear_kn ?? 0,
    result.deflection?.long_term_total_mm ?? 0,
    result.flexure?.governing_bottom_ast_req_mm2 ?? 0,
    result.reinforcement?.bottom_bars.area_provided_mm2 ?? 0,
    result.development_length?.max_ld_required_mm ?? 0,
    input.design_date || now.slice(0, 10),
    JSON.stringify(input),
    JSON.stringify(result),
    now,
    now
  );

  const inserted = getDesignById(Number(info.lastInsertRowid));
  if (!inserted) throw new Error('Failed to retrieve saved beam design.');
  return inserted;
}

export function updateDesign(id: number, input: BeamInput, result: BeamDesignResult): SavedDesignRecord | null {
  const existing = getDesignById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE beam_designs SET
      project_name = ?, beam_id = ?, beam_type = ?, support_condition = ?,
      concrete_grade = ?, steel_grade = ?, overall_status = ?,
      effective_span_m = ?, width_mm = ?, overall_depth_mm = ?,
      max_moment_knm = ?, max_shear_kn = ?, max_deflection_mm = ?,
      ast_required_mm2 = ?, ast_provided_mm2 = ?, ld_required_mm = ?,
      design_date = ?, input_json = ?, result_json = ?, updated_at = ?
    WHERE id = ?
  `);

  stmt.run(
    input.project_name || 'Untitled Project',
    input.beam_id || 'B1',
    input.beam_type,
    input.support_condition,
    input.concrete_grade,
    input.steel_grade,
    result.overall_status,
    result.section?.effective_span_m ?? input.clear_span_m,
    result.section?.web_width_mm ?? input.width_mm,
    result.section?.overall_depth_mm ?? input.overall_depth_mm,
    result.analysis?.max_abs_moment_knm ?? 0,
    result.analysis?.max_abs_shear_kn ?? 0,
    result.deflection?.long_term_total_mm ?? 0,
    result.flexure?.governing_bottom_ast_req_mm2 ?? 0,
    result.reinforcement?.bottom_bars.area_provided_mm2 ?? 0,
    result.development_length?.max_ld_required_mm ?? 0,
    input.design_date || now.slice(0, 10),
    JSON.stringify(input),
    JSON.stringify(result),
    now,
    id
  );

  return getDesignById(id);
}

export function deleteDesign(id: number): boolean {
  const stmt = db.prepare('DELETE FROM beam_designs WHERE id = ?');
  const info = stmt.run(id);
  return Number(info.changes) > 0;
}

export function getDashboardSummary(): DashboardSummary {
  const all = listDesigns();
  const projects = new Set(all.map((d) => d.project_name.trim().toLowerCase()).filter(Boolean));
  const typeMap = new Map<string, number>();
  const statusMap = new Map<string, number>();

  for (const d of all) {
    typeMap.set(d.beam_type, (typeMap.get(d.beam_type) || 0) + 1);
    statusMap.set(d.overall_status, (statusMap.get(d.overall_status) || 0) + 1);
  }

  return {
    total_designs: all.length,
    completed_designs: all.filter((d) => d.overall_status === 'SAFE').length,
    revision_designs: all.filter((d) => d.overall_status === 'REQUIRES REVISION').length,
    unsafe_designs: all.filter((d) => d.overall_status === 'UNSAFE').length,
    saved_projects: projects.size,
    beam_type_distribution: Array.from(typeMap.entries()).map(([type, count]) => ({ type, count })),
    status_distribution: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    recent_designs: all.slice(0, 8),
  };
}

export function getSettings(): AppSettings {
  const stmt = db.prepare('SELECT setting_key, setting_value FROM app_settings');
  const rows = stmt.all() as Array<{ setting_key: string; setting_value: string }>;
  const merged = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const row of rows) {
    if (row.setting_key in DEFAULT_SETTINGS) {
      const k = row.setting_key as keyof AppSettings;
      if (typeof DEFAULT_SETTINGS[k] === 'number') {
        merged[k] = Number(row.setting_value);
      } else {
        merged[k] = row.setting_value;
      }
    }
  }
  return merged as unknown as AppSettings;
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const next = { ...current, ...partial };
  const upsert = db.prepare(`
    INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
  `);
  for (const [k, v] of Object.entries(next)) {
    upsert.run(k, String(v));
  }
  return next;
}
