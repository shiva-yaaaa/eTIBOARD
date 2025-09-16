import * as XLSX from 'xlsx';

export interface ChunkProcessorConfig {
  chunkSize: number;
  maxMemoryMB: number;
  yieldInterval: number;
}

export interface ProcessingProgress {
  totalChunks: number;
  completedChunks: number;
  currentChunk: number;
  processedRows: number;
  totalRows: number;
  memoryUsageMB: number;
  estimatedTimeRemainingMs: number;
  stage: 'reading' | 'parsing' | 'processing' | 'complete' | 'error';
  error?: string;
}

export interface ChunkedData {
  headers: string[];
  rows: any[][];
  metadata: {
    fileName: string;
    totalRows: number;
    chunkIndex: number;
    isLastChunk: boolean;
  };
}

export class ChunkedExcelProcessor {
  private config: ChunkProcessorConfig;
  private startTime: number = 0;
  private processedRows: number = 0;

  constructor(config: Partial<ChunkProcessorConfig> = {}) {
    this.config = {
      chunkSize: config.chunkSize || 5000, // Process 5000 rows at a time
      maxMemoryMB: config.maxMemoryMB || 200, // Max 200MB memory usage
      yieldInterval: config.yieldInterval || 100, // Yield every 100ms
    };
  }

  private getMemoryUsage(): number {
    if ('memory' in performance) {
      const perfMemory = (performance as any).memory;
      return perfMemory.usedJSHeapSize / (1024 * 1024);
    }
    return 0;
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private estimateTimeRemaining(progress: ProcessingProgress): number {
    if (progress.completedChunks === 0) return 0;
    
    const elapsed = Date.now() - this.startTime;
    const avgTimePerChunk = elapsed / progress.completedChunks;
    const remainingChunks = progress.totalChunks - progress.completedChunks;
    
    return remainingChunks * avgTimePerChunk;
  }

  async *processFile(
    file: File,
    onProgress?: (progress: ProcessingProgress) => void
  ): AsyncGenerator<ChunkedData, void, unknown> {
    this.startTime = Date.now();
    this.processedRows = 0;

    const progress: ProcessingProgress = {
      totalChunks: 0,
      completedChunks: 0,
      currentChunk: 0,
      processedRows: 0,
      totalRows: 0,
      memoryUsageMB: this.getMemoryUsage(),
      estimatedTimeRemainingMs: 0,
      stage: 'reading'
    };

    try {
      // Read file as array buffer
      onProgress?.(progress);
      
      console.log(`📊 Starting chunked processing of ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)}MB)`);
      
      const arrayBuffer = await file.arrayBuffer();
      progress.stage = 'parsing';
      progress.memoryUsageMB = this.getMemoryUsage();
      onProgress?.(progress);

      // Parse workbook
      const workbook = XLSX.read(arrayBuffer, { 
        type: 'array',
        cellDates: true,
        cellNF: false,
        cellText: false
      });

      // Get first worksheet
      const worksheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[worksheetName];
      
      // Determine sheet range and respect starting offsets
      const sheetRef = worksheet['!ref'] || 'A1';
      const range = XLSX.utils.decode_range(sheetRef);
      const sheetStartRow = range.s.r;
      const sheetEndRow = range.e.r;
      const sheetStartCol = range.s.c;
      const sheetEndCol = range.e.c;

      // Total rows should account for start offset
      const totalRows = sheetEndRow - sheetStartRow + 1;
      const totalChunks = Math.ceil(totalRows / this.config.chunkSize);

      progress.totalRows = totalRows;
      progress.totalChunks = totalChunks;
      progress.stage = 'processing';
      onProgress?.(progress);

      console.log(`📊 File contains ${totalRows} rows, will process in ${totalChunks} chunks`);

      // Process in chunks directly from the original worksheet using range
      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const absStartRow = sheetStartRow + chunkIndex * this.config.chunkSize;
        const absEndRow = Math.min(absStartRow + this.config.chunkSize - 1, sheetEndRow);
        
        progress.currentChunk = chunkIndex;
        progress.memoryUsageMB = this.getMemoryUsage();
        progress.estimatedTimeRemainingMs = this.estimateTimeRemaining(progress);
        onProgress?.(progress);

        console.log(`📊 Processing chunk ${chunkIndex + 1}/${totalChunks} (rows ${absStartRow}-${absEndRow})`);

        // Convert chunk to JSON directly from worksheet using a bounded range
        const chunkData = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          defval: '',
          blankrows: false,
          range: {
            s: { c: sheetStartCol, r: absStartRow },
            e: { c: sheetEndCol, r: absEndRow }
          }
        }) as any[][];

        // Filter out empty rows
        const filteredData = chunkData.filter(row => 
          Array.isArray(row) && row.some(cell => cell !== null && cell !== undefined && cell !== '')
        );

        // Extract headers and data rows
        let headers: string[] = [];
        let dataRows: any[][] = [];

        if (filteredData.length > 0) {
          if (chunkIndex === 0) {
            // First chunk: extract headers from first row
            headers = filteredData[0].map((header, index) => 
              header?.toString().trim() || `Column ${index + 1}`
            );
            dataRows = filteredData.slice(1);
          } else {
            // Subsequent chunks: create consistent headers based on number of columns
            const numColumns = filteredData[0]?.length || 0;
            headers = Array.from({ length: numColumns }, (_, index) => `Column ${index + 1}`);
            dataRows = filteredData; // All rows are data rows for subsequent chunks
          }
        }

        this.processedRows += dataRows.length;
        progress.processedRows = this.processedRows;
        progress.completedChunks = chunkIndex + 1;

        const chunkResult: ChunkedData = {
          headers,
          rows: dataRows,
          metadata: {
            fileName: file.name,
            totalRows,
            chunkIndex,
            isLastChunk: chunkIndex === totalChunks - 1
          }
        };

        yield chunkResult;

        // Memory management
        if (progress.memoryUsageMB > this.config.maxMemoryMB) {
          console.log(`⚠️ Memory usage (${progress.memoryUsageMB.toFixed(1)}MB) exceeds limit, attempting cleanup`);
          
          // Force garbage collection hint (only available in Node.js or when explicitly enabled)
          if (typeof global !== 'undefined' && (global as any).gc) {
            (global as any).gc();
          } else if (typeof window !== 'undefined' && (window as any).gc) {
            (window as any).gc();
          }
          
          // Wait a bit for cleanup
          await this.sleep(100);
        }

        // Yield control to prevent freezing
        await this.sleep(this.config.yieldInterval);
      }

      progress.stage = 'complete';
      progress.estimatedTimeRemainingMs = 0;
      onProgress?.(progress);

      console.log(`✅ Completed processing ${file.name} - ${this.processedRows} rows processed`);

    } catch (error) {
      progress.stage = 'error';
      progress.error = error instanceof Error ? error.message : 'Unknown error';
      onProgress?.(progress);
      
      console.error('❌ Error processing file:', error);
      throw error;
    }
  }

  // Utility method to process entire file and return combined results
  async processFileComplete(
    file: File,
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<{ headers: string[]; rows: any[][]; totalRows: number }> {
    const allData: any[][] = [];
    let headers: string[] = [];
    let totalRows = 0;

    for await (const chunk of this.processFile(file, onProgress)) {
      if (chunk.metadata.chunkIndex === 0 && chunk.headers.length > 0) {
        // Use headers from first chunk
        headers = chunk.headers;
      }
      
      // Add all data rows from this chunk
      allData.push(...chunk.rows);
      totalRows = chunk.metadata.totalRows;
    }

    return { headers, rows: allData, totalRows };
  }
}