import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { runBeamDesign } from './server/engine/index.ts';
import {
  deleteDesign,
  getDashboardSummary,
  getDesignById,
  getSettings,
  listDesigns,
  saveDesign,
  saveSettings,
  updateDesign,
} from './server/db.ts';
import { generateBeamPdfBuffer } from './server/reportGenerator.ts';
import type { BeamInput } from './src/types/beam.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'beamx' });
  });

  // Dashboard metrics strictly from SQLite database
  app.get('/api/dashboard', (_req, res) => {
    try {
      res.json(getDashboardSummary());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  // Real-time structural analysis & RCC design calculation
  app.post('/api/analyze', (req, res) => {
    try {
      const input = req.body as BeamInput;
      const result = runBeamDesign(input);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Calculation failed' });
    }
  });

  // List saved designs with optional search/filter
  app.get('/api/designs', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const beamType = typeof req.query.beam_type === 'string' ? req.query.beam_type : undefined;
      res.json(listDesigns(search, status, beamType));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  // Fetch single saved design
  app.get('/api/designs/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid design ID' });
      return;
    }
    const record = getDesignById(id);
    if (!record) {
      res.status(404).json({ error: 'Design not found' });
      return;
    }
    res.json(record);
  });

  // Create & save new beam design (recomputes server-side for integrity)
  app.post('/api/designs', (req, res) => {
    try {
      const input = req.body as BeamInput;
      const result = runBeamDesign(input);
      if (!result.valid) {
        res.status(400).json({ error: 'Validation failed', validation_issues: result.validation_issues });
        return;
      }
      const saved = saveDesign(result.input, result);
      res.status(201).json(saved);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Save failed' });
    }
  });

  // Update & recalculate existing beam design
  app.put('/api/designs/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid design ID' });
      return;
    }
    try {
      const input = req.body as BeamInput;
      const result = runBeamDesign(input);
      if (!result.valid) {
        res.status(400).json({ error: 'Validation failed', validation_issues: result.validation_issues });
        return;
      }
      const updated = updateDesign(id, result.input, result);
      if (!updated) {
        res.status(404).json({ error: 'Design not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Update failed' });
    }
  });

  // Delete saved design
  app.delete('/api/designs/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid design ID' });
      return;
    }
    const ok = deleteDesign(id);
    if (!ok) {
      res.status(404).json({ error: 'Design not found' });
      return;
    }
    res.json({ deleted: true, id });
  });

  // Compare multiple saved designs
  app.post('/api/compare', (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : [];
    const records = ids
      .map((id: number) => getDesignById(id))
      .filter((r: ReturnType<typeof getDesignById>): r is NonNullable<ReturnType<typeof getDesignById>> => r !== null);
    res.json(records);
  });

  // Download PDF for a saved design
  app.get('/api/designs/:id/pdf', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid design ID' });
      return;
    }
    const record = getDesignById(id);
    if (!record) {
      res.status(404).json({ error: 'Design not found' });
      return;
    }
    try {
      const pdf = await generateBeamPdfBuffer(record.result);
      const safeName = `${record.beam_id || 'beam'}_IS456_report.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.send(pdf);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'PDF generation failed' });
    }
  });

  // Generate PDF directly from current beam input (without requiring save first)
  app.post('/api/pdf-preview', async (req, res) => {
    try {
      const input = req.body as BeamInput;
      const result = runBeamDesign(input);
      if (!result.valid) {
        res.status(400).json({ error: 'Validation failed', validation_issues: result.validation_issues });
        return;
      }
      const pdf = await generateBeamPdfBuffer(result);
      const safeName = `${input.beam_id || 'beam'}_IS456_report.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.send(pdf);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'PDF generation failed' });
    }
  });

  // Settings endpoints
  app.get('/api/settings', (_req, res) => {
    res.json(getSettings());
  });

  app.put('/api/settings', (req, res) => {
    try {
      const updated = saveSettings(req.body || {});
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Settings update failed' });
    }
  });

  // Vite middleware in development, static dist in production
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BEAMX server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BEAMX server:', err);
  process.exit(1);
});
