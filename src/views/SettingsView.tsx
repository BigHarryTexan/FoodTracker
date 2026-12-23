import { useRef, useState } from 'react';
import {
  CURRENT_SCHEMA_VERSION,
  validateBackupJson,
  type BackupValidationSummary,
} from '../domain/backup';
import { generateEntriesCsv } from '../domain/csv';
import { toLocalDateKey } from '../domain/dates';
import type {
  AppSettings,
  BackupPayloadV1,
  EntryWithSnapshots,
  ThemeMode,
} from '../domain/types';
import { triggerTextDownload } from '../utils/download';

interface SettingsViewProps {
  settings: AppSettings;
  entries: EntryWithSnapshots[];
  hasSampleData: boolean;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onCreateBackup: () => Promise<string>;
  onRestoreBackup: (payload: BackupPayloadV1) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  onRemoveSampleData: () => Promise<void>;
}

export function SettingsView({
  settings,
  entries,
  hasSampleData,
  onUpdateSettings,
  onCreateBackup,
  onRestoreBackup,
  onLoadSampleData,
  onRemoveSampleData,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: 'info' | 'danger' | 'warning'; text: string } | null>(null);
  const [validation, setValidation] = useState<BackupValidationSummary | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [csvStart, setCsvStart] = useState('');
  const [csvEnd, setCsvEnd] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const handleBackup = async () => {
    setMessage(null);
    const confirmed = window.confirm(
      'This will download a JSON file containing your personal food library and consumption history to this device. Continue?'
    );
    if (!confirmed) return;
    try {
      const filename = await onCreateBackup();
      setMessage({ kind: 'info', text: `Backup downloaded: ${filename}` });
    } catch (err) {
      setMessage({
        kind: 'danger',
        text: err instanceof Error ? err.message : 'Backup failed.',
      });
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    setMessage(null);
    setValidation(null);
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateBackupJson(text);
      setValidation(result);
      if (!result.valid) {
        setMessage({
          kind: 'danger',
          text: `Backup validation failed. Your existing data was NOT modified.`,
        });
      }
    } catch (err) {
      setMessage({
        kind: 'danger',
        text: `Could not read file: ${err instanceof Error ? err.message : 'unknown error'}`,
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!validation?.valid || !validation.payload) return;
    setRestoring(true);
    setMessage(null);
    try {
      await onRestoreBackup(validation.payload);
      setValidation(null);
      setMessage({ kind: 'info', text: 'Backup restored successfully.' });
    } catch (err) {
      setMessage({
        kind: 'danger',
        text: `Restore failed safely — existing data remains intact. (${err instanceof Error ? err.message : 'error'})`,
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleExportCsv = () => {
    setMessage(null);
    const confirmed = window.confirm(
      'This will download a CSV spreadsheet containing your personal food log data. Continue?'
    );
    if (!confirmed) return;
    const csv = generateEntriesCsv(entries, {
      startDateKey: csvStart || undefined,
      endDateKey: csvEnd || undefined,
      includeArchived,
      includeBom: true,
    });
    const filename = `FoodTracker_Export_${toLocalDateKey(new Date())}.csv`;
    triggerTextDownload(csv, filename, 'text/csv;charset=utf-8');
    setMessage({ kind: 'info', text: `CSV exported: ${filename}` });
  };

  return (
    <div>
      {message && (
        <div
          className={`callout ${
            message.kind === 'danger'
              ? 'callout-danger'
              : message.kind === 'warning'
                ? 'callout-warning'
                : 'callout-info'
          }`}
          role="status"
        >
          {message.text}
        </div>
      )}

      {/* Appearance & Calendar */}
      <section className="section">
        <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
          Preferences
        </h2>
        <div className="panel">
          <div className="field">
            <label htmlFor="theme-mode">Appearance</label>
            <select
              id="theme-mode"
              className="select"
              value={settings.themeMode}
              onChange={(e) =>
                onUpdateSettings({ ...settings, themeMode: e.target.value as ThemeMode })
              }
            >
              <option value="system">System default</option>
              <option value="light">Light (Minimalist Maritime)</option>
              <option value="dark">Dark (Minimalist Maritime)</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="week-start">Week Starts On</label>
            <select
              id="week-start"
              className="select"
              value={String(settings.weekStartsOn)}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  weekStartsOn: Number(e.target.value) === 1 ? 1 : 0,
                })
              }
            >
              <option value="0">Sunday (00:00 local)</option>
              <option value="1">Monday (00:00 local)</option>
            </select>
          </div>
        </div>
      </section>

      {/* JSON Backup & Restore */}
      <section className="section">
        <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
          Backup &amp; Recovery
        </h2>
        <div className="callout callout-warning small">
          <strong>Important:</strong> Data is stored locally in your browser&apos;s IndexedDB. Browser storage is not a permanent backup and may be cleared by your device or browser. Download periodic JSON backups.
        </div>
        <div className="panel">
          <div className="small muted" style={{ marginBottom: '0.75rem' }}>
            Last successful backup:{' '}
            <strong>
              {settings.lastBackupAt
                ? new Date(settings.lastBackupAt).toLocaleString()
                : 'Never'}
            </strong>
            {settings.lastBackupFilename ? ` (${settings.lastBackupFilename})` : ''}
          </div>
          <div className="flex-row">
            <button type="button" className="btn btn-primary" onClick={handleBackup}>
              Download JSON Backup
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Restore from JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
          </div>

          {validation && !validation.valid && (
            <div className="callout callout-danger small" style={{ marginTop: '0.85rem', marginBottom: 0 }}>
              <strong>Validation Errors:</strong>
              {validation.errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}

          {validation?.valid && validation.preview && (
            <div className="callout callout-info small" style={{ marginTop: '0.85rem', marginBottom: 0 }}>
              <strong>Backup Verified — Ready to Restore</strong>
              <div style={{ marginTop: '0.35rem' }}>
                Exported: {validation.preview.exportedLocalTimestamp}
                <br />
                Foods: {validation.preview.foodCount} · Saved Meals: {validation.preview.savedMealCount} · Favorites: {validation.preview.favoriteCount}
                <br />
                Log Entries: {validation.preview.entryCount} · Snapshots: {validation.preview.snapshotCount} · Custom Portions: {validation.preview.portionCount}
              </div>
              <p style={{ margin: '0.5rem 0' }}>
                <strong>Warning:</strong> V1.0 restore replaces your current local dataset with this backup.
              </p>
              <div className="flex-row">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={restoring}
                  onClick={handleConfirmRestore}
                >
                  {restoring ? 'Restoring…' : 'Confirm Replace & Restore'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setValidation(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* CSV Export */}
      <section className="section">
        <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
          CSV Export (Excel Compatible)
        </h2>
        <div className="panel">
          <div className="field-row">
            <div className="field">
              <label htmlFor="csv-start">From Date (optional)</label>
              <input
                id="csv-start"
                type="date"
                className="input"
                value={csvStart}
                onChange={(e) => setCsvStart(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="csv-end">To Date (optional)</label>
              <input
                id="csv-end"
                type="date"
                className="input"
                value={csvEnd}
                onChange={(e) => setCsvEnd(e.target.value)}
              />
            </div>
          </div>
          <label className="checkbox-row small">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            Include archived records (schema-ready)
          </label>
          <button type="button" className="btn" onClick={handleExportCsv}>
            Export CSV
          </button>
        </div>
      </section>

      {/* Optional Sample Data */}
      <section className="section">
        <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
          Sample Data (Optional)
        </h2>
        <div className="panel">
          <p className="small muted" style={{ marginTop: 0 }}>
            Your food library starts completely empty. You can optionally load clearly marked <em>sample / unverified</em> foods, a saved meal, and two sample days to test parsing and reporting — and remove them cleanly anytime without touching your real entries.
          </p>
          <div className="flex-row">
            {!hasSampleData ? (
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  await onLoadSampleData();
                  setMessage({
                    kind: 'info',
                    text: 'Sample data loaded (tagged as sample / unverified).',
                  });
                }}
              >
                Load Sample Data
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  if (
                    window.confirm(
                      'Remove all sample foods, meals, and sample entries? Your own entries will not be touched.'
                    )
                  ) {
                    await onRemoveSampleData();
                    setMessage({ kind: 'info', text: 'Sample data removed.' });
                  }
                }}
              >
                Remove Sample Data
              </button>
            )}
          </div>
        </div>
      </section>

      {/* iPhone Install Instructions (PWA-001) */}
      <section className="section">
        <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
          Install on iPhone
        </h2>
        <div className="panel small">
          <ol style={{ margin: 0, paddingLeft: '1.2rem', lineHeight: 1.65 }}>
            <li>Open the HTTPS site URL in <strong>Safari</strong> on your iPhone.</li>
            <li>Tap the <strong>Share</strong> button (square with upward arrow).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Confirm the name <strong>Food Tracker</strong> and tap <strong>Add</strong>.</li>
            <li>Launch from your Home Screen for full offline standalone use.</li>
          </ol>
        </div>
      </section>

      <section className="section small muted" style={{ textAlign: 'center' }}>
        Personal Food &amp; Nutrition Tracker · V1.0 · Schema v{CURRENT_SCHEMA_VERSION}
        <br />
        Local-first · No account · No cloud upload · No ads
      </section>
    </div>
  );
}
