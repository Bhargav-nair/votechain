'use client';

import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { buttonClassName } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { parseCsvFile, parseVoterInput, type VoterImportResult } from '@/lib/voterImport';
import { MAX_VOTERS_PER_BATCH } from '@/lib/config';

const VISIBLE_INVALID = 8;

export interface VoterImportFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Addresses already on the roll; they are reported as duplicates instead of valid. */
  existing?: string[];
  disabled?: boolean;
  label?: string;
  hint?: string;
}

/**
 * Paste-or-upload input for approved wallet addresses, shared by the create wizard and the
 * manage page. Nothing is sent from here: the parent decides when to submit the batches.
 */
export function VoterImportField({
  value,
  onChange,
  existing,
  disabled = false,
  label = 'Wallet addresses',
  hint = 'One address per line, or separated by commas, semicolons or spaces.',
}: VoterImportFieldProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);

  const existingSet = useMemo(
    () => new Set((existing ?? []).map((address) => address.toLowerCase())),
    [existing],
  );

  const parsed = useMemo<VoterImportResult & { known: string[] }>(() => {
    const result = parseVoterInput(value);
    if (existingSet.size === 0) return { ...result, known: [] };

    const known: string[] = [];
    const valid = result.valid.filter((address) => {
      if (!existingSet.has(address.toLowerCase())) return true;
      known.push(address);
      return false;
    });

    return { ...result, valid, known: [...known, ...result.duplicates] };
  }, [value, existingSet]);

  const batches = Math.ceil(parsed.valid.length / MAX_VOTERS_PER_BATCH);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    setFileNote(null);

    try {
      const column = await parseCsvFile(file);
      const merged = value.trim().length > 0 ? `${value.trimEnd()}\n${column.text}` : column.text;
      onChange(merged);
      setFileNote(
        `Read column ${column.column}${column.headerSkipped ? ' (header row skipped)' : ''}: ${column.values} value${column.values === 1 ? '' : 's'}.`,
      );
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'That file could not be read.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Textarea
        label={label}
        mono
        rows={6}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        hint={hint}
        placeholder={
          '0x8ba1f109551bD432803012645Ac136ddd64DBA72\n0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="sr-only"
          id="voter-import-file"
          disabled={disabled}
          onChange={(event) => void upload(event.target.files?.[0])}
        />
        <label
          htmlFor="voter-import-file"
          aria-disabled={disabled || undefined}
          className={buttonClassName({
            variant: 'secondary',
            size: 'sm',
            className: disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer',
          })}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Upload CSV
        </label>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          The first column holding addresses is used; a header row is ignored.
        </span>
      </div>

      {fileError && (
        <p role="alert" className="text-sm text-rose-600">
          {fileError}
        </p>
      )}
      {fileNote && <p className="text-sm text-slate-600">{fileNote}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={parsed.valid.length > 0 ? 'emerald' : 'slate'} dot>
          {parsed.valid.length} valid
        </Badge>
        <Badge tone={parsed.invalid.length > 0 ? 'rose' : 'slate'} dot>
          {parsed.invalid.length} invalid
        </Badge>
        <Badge tone={parsed.known.length > 0 ? 'amber' : 'slate'} dot>
          {parsed.known.length} duplicate{parsed.known.length === 1 ? '' : 's'} removed
        </Badge>
        {batches > 0 && (
          <span className="text-xs text-slate-600">
            {batches} transaction{batches === 1 ? '' : 's'} of up to {MAX_VOTERS_PER_BATCH}{' '}
            addresses
          </span>
        )}
      </div>

      {parsed.truncated && (
        <p
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          This input is too long, so only its start was read. Split the list and add the rest
          separately.
        </p>
      )}

      {parsed.invalid.length > 0 && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
          <p className="text-sm font-medium text-rose-800">
            Not a valid address, or a broken checksum:
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {parsed.invalid.slice(0, VISIBLE_INVALID).map((entry) => (
              <li key={`${entry.line}-${entry.value}`} className="font-mono text-xs text-rose-700">
                line {entry.line}: {entry.value}
              </li>
            ))}
          </ul>
          {parsed.invalid.length > VISIBLE_INVALID && (
            <p className="mt-2 text-xs text-rose-700">
              and {parsed.invalid.length - VISIBLE_INVALID} more.
            </p>
          )}
        </div>
      )}

      {parsed.known.length > 0 && (
        <p className="text-xs break-words text-slate-500">
          Already on the roll, so skipped: {parsed.known.join(', ')}
        </p>
      )}
    </div>
  );
}
