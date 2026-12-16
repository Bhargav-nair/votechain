import { getAddress, isAddress } from 'ethers';

export interface InvalidAddress {
  /** 1-based line the value came from, or the CSV row when a file was imported. */
  line: number;
  value: string;
}

export interface VoterImportResult {
  /** Checksummed addresses, in input order, with duplicates removed. */
  valid: string[];
  invalid: InvalidAddress[];
  /** Checksummed repeats of an address that already appeared earlier in the input. */
  duplicates: string[];
  /** True when the input was longer than the parser limit, so its end was ignored. */
  truncated: boolean;
}

export interface CsvAddressColumn {
  /** The chosen column, one value per line, ready for parseVoterInput. */
  text: string;
  /** 1-based index of the column that was read. */
  column: number;
  headerSkipped: boolean;
  values: number;
}

const SEPARATORS = /[\s,;]+/;
const MAX_INPUT_CHARS = 200_000;
const MAX_CSV_BYTES = 1_000_000;

/**
 * Reads pasted or uploaded addresses. Values may be separated by newlines, commas, semicolons
 * or any whitespace. Every accepted address is normalised to its checksummed form.
 */
export function parseVoterInput(text: string): VoterImportResult {
  const valid: string[] = [];
  const invalid: InvalidAddress[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();

  const truncated = text.length > MAX_INPUT_CHARS;
  const source = truncated ? text.slice(0, MAX_INPUT_CHARS) : text;

  source.split(/\r\n|\r|\n/).forEach((line, index) => {
    const lineNumber = index + 1;

    for (const token of line.split(SEPARATORS)) {
      const value = token.trim();
      if (!value) continue;

      if (!isAddress(value)) {
        invalid.push({ line: lineNumber, value });
        continue;
      }

      const normalised = getAddress(value);
      const identity = normalised.toLowerCase();

      if (seen.has(identity)) {
        duplicates.push(normalised);
        continue;
      }

      seen.add(identity);
      valid.push(normalised);
    }
  });

  return { valid, invalid, duplicates, truncated };
}

/** Splits a CSV (or a tab/semicolon separated export) into rows of raw cell values. */
export function parseCsvRows(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);

    if (quoted) {
      if (character === '"') {
        if (text.charAt(index + 1) === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"') {
      quoted = true;
      continue;
    }

    if (character === delimiter) {
      row.push(cell);
      cell = '';
      continue;
    }

    if (character === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }

    if (character === '\r') continue;

    cell += character;
  }

  row.push(cell);
  rows.push(row);

  return rows.filter((entry) => entry.some((value) => value.trim().length > 0));
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts: Array<[string, number]> = [
    [',', firstLine.split(',').length - 1],
    [';', firstLine.split(';').length - 1],
    ['\t', firstLine.split('\t').length - 1],
  ];

  counts.sort((a, b) => b[1] - a[1]);
  const best = counts[0];
  return best && best[1] > 0 ? best[0] : ',';
}

function stripByteOrderMark(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Reads an address column out of a CSV file. The first column that holds any valid address
 * wins, and a header row above the addresses is dropped.
 */
export async function parseCsvFile(file: File): Promise<CsvAddressColumn> {
  if (file.size > MAX_CSV_BYTES) {
    throw new Error('That file is larger than 1 MB. Split the list and import it in parts.');
  }

  const text = stripByteOrderMark(await file.text());
  const rows = parseCsvRows(text);

  if (rows.length === 0) throw new Error('That file is empty.');

  const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);

  for (let column = 0; column < width; column += 1) {
    const cells = rows.map((row) => (row[column] ?? '').trim());
    const found = cells.filter((cell) => cell.length > 0 && isAddress(cell)).length;
    if (found === 0) continue;

    const headerSkipped =
      !isAddress(cells[0] ?? '') && cells.slice(1).some((cell) => isAddress(cell));
    const values = headerSkipped ? cells.slice(1) : cells;

    return {
      text: values.join('\n'),
      column: column + 1,
      headerSkipped,
      values: values.filter((value) => value.length > 0).length,
    };
  }

  throw new Error('No column in that file contains wallet addresses.');
}
