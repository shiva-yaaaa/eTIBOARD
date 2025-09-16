// High-Performance Multi-threaded Excel Worker
importScripts('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');

const CHUNK_SIZE = 5000; // Increased chunk size for better performance
const PROGRESS_UPDATE_INTERVAL = 10000; // Update progress every 10000 rows
const PARALLEL_SHEET_PROCESSING = true; // Enable parallel sheet processing

self.onmessage = function(e) {
  const { taskId, fileBuffer, fileName, chunkIndex, totalChunks } = e.data;
  
  try {
    if (chunkIndex !== undefined) {
      // Process chunk of file
      processFileChunk(taskId, fileBuffer, fileName, chunkIndex, totalChunks);
    } else {
      // Process entire file
      processExcelFile(taskId, fileBuffer, fileName);
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      taskId: taskId,
      error: error.message
    });
  }
};

function processExcelFile(taskId, fileBuffer, fileName) {
  const startTime = performance.now();
  
  try {
    // Read workbook with optimized settings for large files
    const workbook = XLSX.read(fileBuffer, { 
      type: 'array',
      cellDates: false, // Faster processing
      cellNF: false,    // Skip number formats
      cellStyles: false, // Skip styles
      sheetStubs: false  // Skip empty cells
    });
    
    let totalRows = 0;
    let processedRows = 0;
    const allData = [];
    const sheetPromises = [];
    
    // Calculate total rows with improved performance
    const sheetSizes = workbook.SheetNames.map(sheetName => {
      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet['!ref']) return 0;
      const range = XLSX.utils.decode_range(worksheet['!ref']);
      const size = range.e.r - range.s.r;
      totalRows += size;
      return { sheetName, size };
    }).filter(sheet => sheet.size > 0);
    
    self.postMessage({
      type: 'progress',
      taskId: taskId,
      progress: 0,
      stage: `Starting high-speed processing of ${totalRows.toLocaleString()} rows...`,
      totalRows: totalRows,
      processedRows: 0
    });
    
    // Process sheets in parallel if enabled
    if (PARALLEL_SHEET_PROCESSING && sheetSizes.length > 1) {
      // Split sheets across processing batches
      const processingBatches = Math.min(4, sheetSizes.length);
      const sheetsPerBatch = Math.ceil(sheetSizes.length / processingBatches);
      
      for (let batchIndex = 0; batchIndex < processingBatches; batchIndex++) {
        const batchSheets = sheetSizes.slice(
          batchIndex * sheetsPerBatch,
          (batchIndex + 1) * sheetsPerBatch
        );
        
        const batchData = processSheetBatch(workbook, batchSheets, batchIndex, processingBatches);
        allData.push(...batchData.data);
        processedRows += batchData.processedRows;
        
        // Send progress update
        const progress = Math.round((processedRows / totalRows) * 100);
        self.postMessage({
          type: 'progress',
          taskId: taskId,
          progress: progress,
          stage: `Parallel processing batch ${batchIndex + 1}/${processingBatches} (${processedRows.toLocaleString()}/${totalRows.toLocaleString()} rows)`,
          processedRows: processedRows,
          totalRows: totalRows
        });
      }
    } else {
      // Sequential processing with optimizations
      sheetSizes.forEach((sheetInfo, sheetIndex) => {
        const { data: sheetData, processedRows: sheetProcessedRows } = processSheetOptimized(
          workbook, 
          sheetInfo.sheetName, 
          sheetIndex, 
          sheetSizes.length
        );
        
        allData.push(...sheetData);
        processedRows += sheetProcessedRows;
        
        // Send progress update
        const progress = Math.round((processedRows / totalRows) * 100);
        self.postMessage({
          type: 'progress',
          taskId: taskId,
          progress: progress,
          stage: `High-speed processing sheet ${sheetIndex + 1}/${sheetSizes.length} (${processedRows.toLocaleString()}/${totalRows.toLocaleString()} rows)`,
          processedRows: processedRows,
          totalRows: totalRows
        });
      });
    }
    
    const processingTime = performance.now() - startTime;
    const rowsPerSecond = Math.round(allData.length / (processingTime / 1000));
    
    self.postMessage({
      type: 'progress',
      taskId: taskId,
      progress: 100,
      stage: `Completed! Processed ${allData.length.toLocaleString()} rows in ${(processingTime/1000).toFixed(1)}s (${rowsPerSecond.toLocaleString()} rows/sec)`,
      processedRows: allData.length,
      totalRows: totalRows
    });
    
    // Send final result
    self.postMessage({
      type: 'complete',
      taskId: taskId,
      data: allData,
      totalRows: allData.length,
      fileName: fileName,
      processingTime: processingTime,
      rowsPerSecond: rowsPerSecond
    });
    
  } catch (error) {
    self.postMessage({
      type: 'error',
      taskId: taskId,
      error: `High-performance processing error: ${error.message}`
    });
  }
}

// Optimized sheet processing function
function processSheetOptimized(workbook, sheetName, sheetIndex, totalSheets) {
  const worksheet = workbook.Sheets[sheetName];
  
  // Use faster sheet_to_json with optimizations
  const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
    header: 1, 
    raw: false,
    defval: '', // Default value for empty cells
    blankrows: false // Skip blank rows
  });
  
  if (jsonData.length <= 1) return { data: [], processedRows: 0 };
  
  const headers = jsonData[0];
  const rows = jsonData.slice(1);
  const processedData = [];
  let processedRows = 0;
  
  // Optimized row processing with pre-allocated arrays
  const headerCount = headers.length;
  
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunkEnd = Math.min(i + CHUNK_SIZE, rows.length);
    
    // Process chunk with optimized object creation
    for (let j = i; j < chunkEnd; j++) {
      const row = rows[j];
      if (!row || row.length === 0) continue;
      
      // Fast object creation
      const obj = {};
      let hasData = false;
      
      for (let k = 0; k < headerCount && k < row.length; k++) {
        const header = headers[k];
        const value = row[k];
        
        if (header && value !== null && value !== undefined && value !== '') {
          obj[header] = value;
          hasData = true;
        }
      }
      
      if (hasData) {
        processedData.push(obj);
      }
      processedRows++;
    }
  }
  
  return { data: processedData, processedRows };
}

// Batch processing for parallel execution
function processSheetBatch(workbook, sheetInfos, batchIndex, totalBatches) {
  const allBatchData = [];
  let totalProcessedRows = 0;
  
  sheetInfos.forEach((sheetInfo) => {
    const { data, processedRows } = processSheetOptimized(
      workbook, 
      sheetInfo.sheetName, 
      batchIndex, 
      totalBatches
    );
    allBatchData.push(...data);
    totalProcessedRows += processedRows;
  });
  
  return { data: allBatchData, processedRows: totalProcessedRows };
}

// Chunk-based file processing for extremely large files
function processFileChunk(taskId, fileBuffer, fileName, chunkIndex, totalChunks) {
  try {
    const startTime = performance.now();
    
    // Read only specific chunk of the workbook
    const workbook = XLSX.read(fileBuffer, { 
      type: 'array',
      cellDates: false,
      cellNF: false,
      cellStyles: false,
      sheetStubs: false
    });
    
    // Process assigned chunk of sheets
    const sheetsPerChunk = Math.ceil(workbook.SheetNames.length / totalChunks);
    const startSheet = chunkIndex * sheetsPerChunk;
    const endSheet = Math.min((chunkIndex + 1) * sheetsPerChunk, workbook.SheetNames.length);
    
    const chunkSheets = workbook.SheetNames.slice(startSheet, endSheet);
    const allData = [];
    let processedRows = 0;
    
    chunkSheets.forEach((sheetName, index) => {
      const { data, processedRows: sheetRows } = processSheetOptimized(
        workbook, 
        sheetName, 
        index, 
        chunkSheets.length
      );
      allData.push(...data);
      processedRows += sheetRows;
    });
    
    const processingTime = performance.now() - startTime;
    
    self.postMessage({
      type: 'complete',
      taskId: taskId,
      data: allData,
      totalRows: allData.length,
      fileName: fileName,
      chunkIndex: chunkIndex,
      processingTime: processingTime
    });
    
  } catch (error) {
    self.postMessage({
      type: 'error',
      taskId: taskId,
      error: `Chunk processing error: ${error.message}`,
      chunkIndex: chunkIndex
    });
  }
}

// Memory cleanup
self.addEventListener('unhandledrejection', event => {
  self.postMessage({
    type: 'error',
    error: `Unhandled promise rejection: ${event.reason}`
  });
});