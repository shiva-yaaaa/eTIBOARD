import * as XLSX from 'xlsx';
import { ProcessingProgress } from '@/utils/chunkedProcessor';

export interface IngestOptions {
  chunkSize?: number;
  yieldInterval?: number;
}

export type CanonicalRow = {
  'KPI Name'?: string;
  'Provider'?: string;
  'KPI Value'?: number;
  'Cluster'?: string;
  'NPS Location Level2'?: string;
  'Technology'?: string;
  'Scope'?: string;
  'Table Names'?: string;
  'File Paths'?: string;
  'Time Period'?: string;
} & Record<string, any>;

export interface SheetDiagnostics {
  sheetName: string;
  headerRow: number;
  headers: string[];
  columnMap: Record<string, number>;
  totalRows: number;
}

export interface FileIngestDiagnostics {
  fileName: string;
  sheets: SheetDiagnostics[];
  sampleRows: CanonicalRow[];
}

const DEFAULT_OPTIONS: Required<IngestOptions> = {
  chunkSize: 2500,
  yieldInterval: 50,
};

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

function getMemoryUsageMB(): number {
  const anyPerf: any = performance as any;
  if (anyPerf && anyPerf.memory && anyPerf.memory.usedJSHeapSize) {
    return anyPerf.memory.usedJSHeapSize / (1024 * 1024);
  }
  return 0;
}

function sanitizeNumber(val: any): number {
  if (typeof val === 'number') return val;
  const n = parseFloat(String(val).replace(/[^-\d.]/g, ''));
  return isNaN(n) ? 0 : n;
}

function inferHeaderRow(worksheet: XLSX.WorkSheet, range: XLSX.Range): number {
  // Scan first ~50 rows from the sheet start to find the densest row (most non-empty cells)
  const maxScan = Math.min(range.s.r + 50, range.e.r);
  let bestRow = range.s.r;
  let bestCount = -1;
  for (let r = range.s.r; r <= maxScan; r++) {
    let count = 0;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = worksheet[addr];
      if (cell && cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== '') {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestRow = r;
    }
  }
  return bestRow;
}

export function buildColumnMap(headers: string[]): Record<string, number> {
  const lower = headers.map(h => String(h || '').toLowerCase().trim());
  const idx = (cands: string[]) => {
    for (const c of cands) {
      const i = lower.indexOf(c);
      if (i >= 0) return i;
    }
    // fallback: contains match
    for (const c of cands) {
      const i = lower.findIndex(k => k.includes(c));
      if (i >= 0) return i;
    }
    return -1;
  };

  return {
    kpiName: idx(['kpi name','kpi','kpi_name','metric']),
    provider: idx(['provider','provider name','vendor','supplier']),
    kpiValue: idx(['kpi value','value','score','kpi_value']),
    cluster: idx(['cluster','region','area']),
    location: idx(['nps location level2','location level 2','location','site']),
    technology: idx(['technology','tech']),
    scope: idx(['scope']),
    tableName: idx(['table names','table','sheet']),
    timePeriod: idx(['time period','period','month','date']),
  } as any;
}

function extractTimePeriod(fileNameOrPath: string): string {
  const matches = String(fileNameOrPath).match(/(\w+_Round\d+|\w+_Round\w+|Round\d+|Round\w+)/i);
  return matches ? matches[1] : '';
}

export async function ingestExcelFile(
  file: File,
  options: IngestOptions = {},
  onProgress?: (p: ProcessingProgress) => void,
  onDiagnostics?: (d: FileIngestDiagnostics) => void
): Promise<CanonicalRow[]> {
  const config = { ...DEFAULT_OPTIONS, ...options };
  const start = Date.now();
  const rowsOut: CanonicalRow[] = [];
  const sampleRows: CanonicalRow[] = [];
  const sheetsDiagnostics: SheetDiagnostics[] = [];

  const progress: ProcessingProgress = {
    totalChunks: 0,
    completedChunks: 0,
    currentChunk: 0,
    processedRows: 0,
    totalRows: 0,
    memoryUsageMB: getMemoryUsageMB(),
    estimatedTimeRemainingMs: 0,
    stage: 'reading'
  };
  onProgress?.(progress);

  const arrayBuffer = await file.arrayBuffer();
  progress.stage = 'parsing';
  progress.memoryUsageMB = getMemoryUsageMB();
  onProgress?.(progress);

  const workbook = XLSX.read(arrayBuffer, {
    type: 'array',
    cellDates: true,
    cellText: false,
    cellNF: false,
  });

  // Precompute total rows across sheets (post-header)
  let grandTotalRows = 0;
  const sheetMeta: { name: string; range: XLSX.Range; headerRow: number }[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const sheetRef = ws['!ref'] || 'A1';
    const range = XLSX.utils.decode_range(sheetRef);
    const headerRow = inferHeaderRow(ws, range);
    const totalRowsInSheet = Math.max(0, range.e.r - headerRow);
    grandTotalRows += totalRowsInSheet;
    sheetMeta.push({ name: sheetName, range, headerRow });
  }

  progress.totalRows = grandTotalRows;
  progress.totalChunks = Math.ceil(grandTotalRows / config.chunkSize);
  progress.stage = 'processing';
  onProgress?.(progress);

  let processed = 0;

  for (const meta of sheetMeta) {
    const ws = workbook.Sheets[meta.name];
    const headersRowRange = { s: { c: meta.range.s.c, r: meta.headerRow }, e: { c: meta.range.e.c, r: meta.headerRow } };
    const headersMatrix = XLSX.utils.sheet_to_json(ws, { header: 1, range: headersRowRange, defval: '' }) as any[][];
    const headers = (headersMatrix[0] || []).map((h: any, i: number) => h?.toString().trim() || `Column ${i+1}`);
    const colMap = buildColumnMap(headers);

    sheetsDiagnostics.push({
      sheetName: meta.name,
      headerRow: meta.headerRow,
      headers,
      columnMap: colMap,
      totalRows: Math.max(0, meta.range.e.r - meta.headerRow)
    });

    // Data starts the row after header
    let startRow = meta.headerRow + 1;
    while (startRow <= meta.range.e.r) {
      const endRow = Math.min(startRow + config.chunkSize - 1, meta.range.e.r);

      const chunkRange = { s: { c: meta.range.s.c, r: startRow }, e: { c: meta.range.e.c, r: endRow } };
      const chunk = XLSX.utils.sheet_to_json(ws, { header: 1, range: chunkRange, defval: '' }) as any[][];

      // Convert rows to canonical objects
      for (const row of chunk) {
        if (!row || !row.some(cell => cell !== undefined && cell !== null && String(cell).trim() !== '')) continue;
        const obj: CanonicalRow = {};

        const kpiName = colMap.kpiName >= 0 ? row[colMap.kpiName] : undefined;
        const provider = colMap.provider >= 0 ? row[colMap.provider] : undefined;
        const kpiValue = colMap.kpiValue >= 0 ? row[colMap.kpiValue] : undefined;
        const cluster = colMap.cluster >= 0 ? row[colMap.cluster] : undefined;
        const location = colMap.location >= 0 ? row[colMap.location] : undefined;
        const technology = colMap.technology >= 0 ? row[colMap.technology] : undefined;
        const scope = colMap.scope >= 0 ? row[colMap.scope] : undefined;
        const tableName = colMap.tableName >= 0 ? row[colMap.tableName] : undefined;
        const timePeriodCol = colMap.timePeriod >= 0 ? row[colMap.timePeriod] : undefined;

        obj['KPI Name'] = kpiName?.toString()?.trim();
        obj['Provider'] = provider?.toString()?.trim();
        if (kpiValue !== undefined && kpiValue !== null && String(kpiValue).trim() !== '') {
          obj['KPI Value'] = sanitizeNumber(kpiValue);
        }
        if (cluster) obj['Cluster'] = String(cluster).trim();
        if (location) obj['NPS Location Level2'] = String(location).trim();
        if (technology) obj['Technology'] = String(technology).trim();
        if (scope) obj['Scope'] = String(scope).trim();
        if (tableName) obj['Table Names'] = String(tableName).trim();

        obj['File Paths'] = file.name;
        obj['Time Period'] = timePeriodCol ? String(timePeriodCol).trim() : (extractTimePeriod(file.name) || undefined);

        // Only add if has meaningful fields
        if (obj['KPI Name'] || obj['Provider'] || obj['KPI Value'] !== undefined) {
          rowsOut.push(obj);
          if (sampleRows.length < 3) sampleRows.push({ ...obj });
        }
      }

      processed += (endRow - startRow + 1);
      progress.processedRows = processed;
      progress.completedChunks = Math.min(progress.totalChunks, Math.ceil(processed / config.chunkSize));
      progress.currentChunk = progress.completedChunks - 1;

      const elapsed = Date.now() - start;
      const doneChunks = Math.max(1, progress.completedChunks);
      const avgPerChunk = elapsed / doneChunks;
      const remainingChunks = Math.max(0, progress.totalChunks - progress.completedChunks);
      progress.estimatedTimeRemainingMs = Math.round(avgPerChunk * remainingChunks);
      progress.memoryUsageMB = getMemoryUsageMB();
      onProgress?.(progress);

      startRow = endRow + 1;
      await sleep(config.yieldInterval);
    }
  }

  progress.stage = 'complete';
  progress.estimatedTimeRemainingMs = 0;
  progress.memoryUsageMB = getMemoryUsageMB();
  onProgress?.(progress);

  const diag: FileIngestDiagnostics = { fileName: file.name, sheets: sheetsDiagnostics, sampleRows };
  if (onDiagnostics) onDiagnostics(diag);
  return rowsOut;
}

export async function ingestExcelFiles(
  files: File[],
  options: IngestOptions = {},
  onFileProgress?: (fileIndex: number, p: ProcessingProgress) => void,
  onFileDiagnostics?: (fileIndex: number, d: FileIngestDiagnostics) => void
): Promise<CanonicalRow[]> {
  const all: CanonicalRow[] = [];
  for (let i = 0; i < files.length; i++) {
    const data = await ingestExcelFile(
      files[i], 
      options, 
      (p) => onFileProgress?.(i, p),
      (d) => onFileDiagnostics?.(i, d)
    );
    all.push(...data);
  }
  return all;
}
