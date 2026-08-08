'use client';

import { useState, useRef } from 'react';
import { Upload, FileText, CheckCircle, AlertCircle, X } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useImportCsv } from '../hooks/use-prospects';
import type { CsvImportResult } from '../types';

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ImportDialog({ open, onClose }: ImportDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importMutation = useImportCsv();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected && selected.type === 'text/csv') {
      setFile(selected);
      setResult(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (dropped && (dropped.type === 'text/csv' || dropped.name.endsWith('.csv'))) {
      setFile(dropped);
      setResult(null);
    }
  };

  const handleImport = async () => {
    if (!file) return;
    const res = await importMutation.mutateAsync(file);
    setResult(res);
  };

  const handleClose = () => {
    setFile(null);
    setResult(null);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Import Prospects from CSV"
      description="Upload a CSV file to bulk-import prospects into your pipeline."
      size="lg"
      footer={
        result ? (
          <Button onClick={handleClose}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button onClick={handleImport} disabled={!file} isLoading={importMutation.isPending}>
              <Upload className="w-4 h-4" />
              Import
            </Button>
          </>
        )
      }
    >
      {/* Result Summary */}
      {result ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-4 rounded-lg bg-[hsl(var(--success)/0.08)] border border-[hsl(var(--success)/0.2)]">
            <CheckCircle className="w-5 h-5 text-[var(--color-success)] shrink-0" />
            <div>
              <p className="font-medium text-[var(--color-text)]">Import Complete</p>
              <p className="text-sm text-[var(--color-text-muted)]">
                {result.total} rows processed
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Imported', value: result.imported, color: 'var(--color-success)' },
              { label: 'Skipped', value: result.skipped, color: 'var(--color-warning)' },
              {
                label: 'Duplicates',
                value: result.duplicates.length,
                color: 'var(--color-text-muted)',
              },
              { label: 'Errors', value: result.errors.length, color: 'var(--color-error)' },
            ].map(({ label, value, color }) => (
              <div
                key={label}
                className="rounded-lg border border-[var(--color-border)] p-3 text-center"
              >
                <p className="text-2xl font-bold" style={{ color }}>
                  {value}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">{label}</p>
              </div>
            ))}
          </div>

          {result.errors.length > 0 && (
            <div className="rounded-lg border border-[var(--color-error)] bg-[hsl(var(--error)/0.05)] p-3 max-h-40 overflow-y-auto">
              <p className="text-sm font-medium text-[var(--color-error)] mb-2">Errors</p>
              {result.errors.slice(0, 10).map((err, i) => (
                <p key={i} className="text-xs text-[var(--color-text-muted)]">
                  Row {err.row}: {err.message}
                </p>
              ))}
              {result.errors.length > 10 && (
                <p className="text-xs text-[var(--color-text-muted)] mt-1">
                  …and {result.errors.length - 10} more
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Dropzone */}
          <div
            className={`
              relative rounded-xl border-2 border-dashed p-8 text-center transition-colors duration-200
              ${
                file
                  ? 'border-[var(--color-primary)] bg-[hsl(var(--primary)/0.04)]'
                  : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
              }
            `}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <FileText className="w-8 h-8 text-[var(--color-primary)]" />
                <div className="text-left">
                  <p className="font-medium text-[var(--color-text)]">{file.name}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setFile(null)}
                  aria-label="Remove file"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <>
                <Upload className="w-10 h-10 mx-auto text-[var(--color-text-muted)] mb-3" />
                <p className="text-sm font-medium text-[var(--color-text)]">
                  Drop your CSV file here, or{' '}
                  <button
                    type="button"
                    className="text-[var(--color-primary)] hover:underline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    browse
                  </button>
                </p>
                <p className="text-xs text-[var(--color-text-muted)] mt-1">
                  Supported columns: name, email, phone, company, jobTitle, source, country, city
                </p>
              </>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {importMutation.isError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[hsl(var(--error)/0.08)] border border-[hsl(var(--error)/0.2)]">
              <AlertCircle className="w-4 h-4 text-[var(--color-error)] shrink-0" />
              <p className="text-sm text-[var(--color-error)]">
                Import failed. Please check your CSV format.
              </p>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
