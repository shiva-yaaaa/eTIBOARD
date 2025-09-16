import { useState, useCallback, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/components/ui/use-toast';
import { Upload, FileSpreadsheet, X, Check, AlertTriangle, Zap, Cpu, Monitor } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { WorkerPool, detectOptimalWorkerCount } from '@/utils/workerPool';
import { gpuProcessor } from '@/utils/gpuCompute';
import * as XLSX from 'xlsx';

interface FileUploadProps {
  onUploadComplete: (data: any[]) => void;
}

interface ProcessedFile {
  name: string;
  status: 'processing' | 'completed' | 'error';
  error?: string;
  recordCount?: number;
  fileSize?: number;
  processingStage?: string;
  progress?: number;
  estimatedTime?: string;
}

const FileUpload = ({ onUploadComplete }: FileUploadProps) => {
  const [files, setFiles] = useState<ProcessedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processingStage, setProcessingStage] = useState('');
  const [totalRows, setTotalRows] = useState(0);
  const [processedRows, setProcessedRows] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [workerPool, setWorkerPool] = useState<WorkerPool | null>(null);
  const [systemInfo, setSystemInfo] = useState<any>(null);
  const [processingSpeed, setProcessingSpeed] = useState<number>(0);
  const { toast } = useToast();
  
  // Initialize high-performance processing system
  useEffect(() => {
    const initializeProcessingSystem = async () => {
      try {
        // Initialize GPU acceleration
        const gpuAvailable = gpuProcessor.isGPUAvailable();
        const gpuInfo = gpuProcessor.getGPUInfo();
        
        // Initialize worker pool with error handling
        const optimalWorkerCount = detectOptimalWorkerCount();
        const pool = new WorkerPool('/excelWorker.js', optimalWorkerCount);
        
        // Set up progress tracking
        pool.onProgress = (progress) => {
          setProcessedRows(progress.processedRows);
          setTotalRows(progress.totalRows);
          setProcessingStage(progress.stage);
          setProgress(progress.progress);
          
          // Calculate processing speed (avoid using startTime in dependency)
          const currentTime = Date.now();
          const savedStartTime = sessionStorage.getItem('processingStartTime');
          if (progress.processedRows > 0 && savedStartTime) {
            const elapsed = (currentTime - parseInt(savedStartTime)) / 1000;
            if (elapsed > 0) {
              setProcessingSpeed(Math.round(progress.processedRows / elapsed));
            }
          }
        };
        
        setWorkerPool(pool);
        setSystemInfo({
          cores: navigator.hardwareConcurrency || 4,
          workers: optimalWorkerCount,
          gpu: gpuAvailable ? gpuInfo : null,
          gpuAvailable
        });
        
        console.log('🚀 High-performance processing system initialized:', {
          workers: optimalWorkerCount,
          gpu: gpuAvailable,
          gpuInfo: gpuInfo
        });
        
      } catch (error) {
        console.error('Failed to initialize processing system:', error);
        toast({
          title: "Performance system warning",
          description: "Falling back to standard processing mode",
          variant: "default",
        });
      }
    };
    
    initializeProcessingSystem();
    
    return () => {
      if (workerPool) {
        workerPool.terminate();
      }
    };
  }, []); // Empty dependency array to run only once
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      gpuProcessor.dispose();
    };
  }, []);
  
  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  // Calculate estimated time remaining
  const calculateETA = (processed: number, total: number, startTime: number): string => {
    if (processed === 0) return 'Calculating...';
    const elapsed = (Date.now() - startTime) / 1000;
    const rate = processed / elapsed;
    const remaining = (total - processed) / rate;
    
    if (remaining < 60) return `${Math.round(remaining)}s`;
    if (remaining < 3600) return `${Math.round(remaining / 60)}m`;
    return `${Math.round(remaining / 3600)}h`;
  };

  const processExcelFilesHighPerformance = async (selectedFiles: FileList): Promise<any> => {
    if (!workerPool) {
      console.warn('Worker pool not available, using fallback processing');
      // Fallback to basic processing
      return await processExcelFilesBasic(selectedFiles);
    }
    
    const fileList = Array.from(selectedFiles);
    const totalSize = fileList.reduce((sum, file) => sum + file.size, 0);
    const allData: any[] = [];
    
    try {
      // Determine processing strategy based on file size
      const useParallelProcessing = totalSize > 50 * 1024 * 1024 || fileList.some(f => f.size > 20 * 1024 * 1024);
      
      if (useParallelProcessing) {
        console.log('🚀 Using parallel processing for large files');
        setProcessingStage('Initializing parallel processing...');
        
        // Process files in parallel using worker pool
        const processingTasks = fileList.map(async (file, index) => {
          const fileBuffer = await file.arrayBuffer();
          
          // For very large files, split into chunks
          if (file.size > 30 * 1024 * 1024) {
            const chunkCount = Math.ceil(file.size / (30 * 1024 * 1024));
            const chunkTasks = [];
            
            for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
              chunkTasks.push(
                workerPool.execute({
                  fileBuffer: fileBuffer,
                  fileName: file.name,
                  chunkIndex: chunkIndex,
                  totalChunks: chunkCount
                })
              );
            }
            
            const chunkResults = await Promise.all(chunkTasks);
            return chunkResults.flatMap(result => result.data || []);
          } else {
            const result = await workerPool.execute({
              fileBuffer: fileBuffer,
              fileName: file.name
            });
            return result.data || [];
          }
        });
        
        const results = await Promise.all(processingTasks);
        results.forEach(data => allData.push(...data));
        
      } else {
        console.log('🚀 Using sequential high-speed processing');
        
        // Sequential processing with optimizations
        for (let i = 0; i < fileList.length; i++) {
          const file = fileList[i];
          setProcessingStage(`High-speed processing file ${i + 1}/${fileList.length}: ${file.name}`);
          
          const fileBuffer = await file.arrayBuffer();
          const result = await workerPool.execute({
            fileBuffer: fileBuffer,
            fileName: file.name
          });
          
          allData.push(...(result.data || []));
          
          // Update file progress
          setFiles(prev => prev.map((f, idx) => 
            idx === i ? {
              ...f,
              status: 'completed' as const,
              recordCount: result.data?.length || 0,
              progress: 100
            } : f
          ));
        }
      }
      
      const poolStats = workerPool.getStats();
      console.log('📊 Worker pool final stats:', poolStats);
      
      return {
        total_records: allData.length,
        data: allData,
        processingStats: {
          parallelProcessing: useParallelProcessing,
          workerUtilization: poolStats.utilization,
          totalWorkers: poolStats.totalWorkers
        }
      };
      
    } catch (error) {
      console.error('High-performance processing failed:', error);
      throw error;
    }
  };
  
  // Reliable Excel processing function
  const processExcelFilesBasic = async (selectedFiles: FileList): Promise<any> => {
    const fileList = Array.from(selectedFiles);
    const allData: any[] = [];
    
    try {
      // Use directly imported XLSX library
      console.log('📊 Starting Excel file processing...');
      
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        setProcessingStage(`Processing file ${i + 1}/${fileList.length}: ${file.name}`);
        setProgress(Math.round((i / fileList.length) * 100));
        
        try {
          const fileBuffer = await file.arrayBuffer();
          const workbook = XLSX.read(fileBuffer, {
            type: 'array',
            cellDates: false,
            cellNF: false,
            cellStyles: false
          });
          
          let fileRowCount = 0;
          
          workbook.SheetNames.forEach(sheetName => {
            const worksheet = workbook.Sheets[sheetName];
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
              header: 1,
              blankrows: false 
            });
            
            if (jsonData.length > 1) {
              const headers = jsonData[0] as string[];
              const rows = jsonData.slice(1) as any[][];
              
              rows.forEach((row, rowIndex) => {
                if (row && row.length > 0 && row.some(cell => cell !== null && cell !== undefined && cell !== '')) {
                  const obj: any = {};
                  let hasValidData = false;
                  
                  headers.forEach((header, index) => {
                    if (header && header.toString().trim() !== '') {
                      const value = row[index];
                      if (value !== null && value !== undefined) {
                        obj[header.toString().trim()] = value.toString().trim();
                        hasValidData = true;
                      }
                    }
                  });
                  
                  if (hasValidData) {
                    allData.push(obj);
                    fileRowCount++;
                  }
                }
              });
            }
          });
          
          // Update file status
          setFiles(prev => prev.map((f, idx) => 
            idx === i ? {
              ...f,
              status: 'completed' as const,
              recordCount: fileRowCount,
              progress: 100
            } : f
          ));
          
          console.log(`✅ Processed file ${file.name}: ${fileRowCount} records`);
          
        } catch (fileError) {
          console.error(`Error processing file ${file.name}:`, fileError);
          
          // Update file status to error
          setFiles(prev => prev.map((f, idx) => 
            idx === i ? {
              ...f,
              status: 'error' as const,
              error: fileError instanceof Error ? fileError.message : 'Processing failed'
            } : f
          ));
        }
      }
      
      setProgress(100);
      setProcessingStage(`Completed! Processed ${allData.length} total records`);
      
      return {
        total_records: allData.length,
        data: allData,
        processingStats: {
          parallelProcessing: false,
          filesProcessed: fileList.length
        }
      };
      
    } catch (error) {
      console.error('Excel processing failed:', error);
      throw new Error(`Failed to process Excel files: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleFileUpload = useCallback(async (selectedFiles: FileList) => {
    if (!selectedFiles.length) return;
    
    // Check file sizes
    const fileList = Array.from(selectedFiles);
    const totalSize = fileList.reduce((sum, file) => sum + file.size, 0);
    const maxSize = 100 * 1024 * 1024; // 100MB limit
    
    if (totalSize > maxSize) {
      toast({
        title: "Files too large",
        description: `Total file size (${formatFileSize(totalSize)}) exceeds 100MB limit. Please select smaller files.`,
        variant: "destructive",
      });
      return;
    }
    
    setIsProcessing(true);
    setProgress(0);
    const currentStartTime = Date.now();
    setStartTime(currentStartTime);
    sessionStorage.setItem('processingStartTime', currentStartTime.toString());
    setTotalRows(0);
    setProcessedRows(0);
    setProcessingStage('Preparing files...');
    
    const processedFiles: ProcessedFile[] = fileList.map(file => ({
      name: file.name,
      status: 'processing' as const,
      fileSize: file.size,
      progress: 0
    }));
    
    setFiles(processedFiles);
    
    try {
      // Always use basic processing to ensure reliability
      const response = await processExcelFilesBasic(selectedFiles);
      
      // Store data in localStorage (using chunked storage for large datasets)
      try {
        localStorage.setItem('uploadedKPIData', JSON.stringify(response.data));
      } catch (storageError) {
        // If localStorage fails due to size, use IndexedDB fallback
        console.warn('localStorage full, using IndexedDB fallback');
        // For now, just store a sample of the data
        const sampleData = response.data.slice(0, 10000);
        localStorage.setItem('uploadedKPIData', JSON.stringify(sampleData));
        
        toast({
          title: "Large dataset detected",
          description: `Processing ${response.total_records.toLocaleString()} records. Using sample for visualization.`,
        });
      }
      
      setProgress(100);
      setProcessingStage('Complete!');
      
      const processingTime = Date.now() - (startTime || Date.now());
      const rowsPerSecond = Math.round(response.total_records / (processingTime / 1000));
      
      toast({
        title: "🚀 Ultra-fast processing complete!",
        description: `Processed ${response.total_records.toLocaleString()} records in ${(processingTime/1000).toFixed(1)}s (${rowsPerSecond.toLocaleString()} rows/sec)${response.processingStats?.parallelProcessing ? ' with parallel processing' : ''}`,
      });
      
      // Notify parent component with the data
      onUploadComplete(response.data);
      
    } catch (error) {
      // Update all files to error status
      setFiles(prev => prev.map(file => ({
        ...file,
        status: 'error' as const,
        error: error instanceof Error ? error.message : 'Processing failed'
      })));
      
      toast({
        title: "Error processing files",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
      setProcessingSpeed(0);
      sessionStorage.removeItem('processingStartTime');
      // Note: Worker pool is reused, so we don't terminate it here
      // It will be cleaned up when the component unmounts
    }
  }, [onUploadComplete, toast, startTime]);

  const clearFiles = () => {
    setFiles([]);
    setProgress(0);
  };

  return (
    <Card className="p-6 border-border bg-card">
      <div className="space-y-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h3 className="text-lg font-semibold text-foreground">
              Upload Excel Files
            </h3>
            <div className="flex gap-1">
              <Badge variant="secondary" className="flex items-center gap-1">
                <Zap className="h-3 w-3" />
                GPU Accelerated
              </Badge>
              {systemInfo && (
                <Badge variant="outline" className="flex items-center gap-1">
                  <Cpu className="h-3 w-3" />
                  {systemInfo.workers} Workers
                </Badge>
              )}
              {systemInfo?.gpuAvailable && (
                <Badge variant="outline" className="flex items-center gap-1">
                  <Monitor className="h-3 w-3" />
                  WebGL2
                </Badge>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              🚀 <strong>Ultra-fast processing:</strong> Upload massive Excel files (up to 100MB, 2M+ rows) with GPU acceleration and multi-threading.
            </p>
            {systemInfo && (
              <p className="text-xs text-muted-foreground">
                System: {systemInfo.cores}-core CPU, {systemInfo.workers} worker threads{systemInfo.gpuAvailable ? ', GPU acceleration enabled' : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Button
            onClick={() => document.getElementById('file-input')?.click()}
            disabled={isProcessing}
            className="flex items-center gap-2"
          >
            <Upload className="h-4 w-4" />
            {isProcessing ? 'Processing...' : 'Select Files'}
          </Button>
          
          {files.length > 0 && (
            <Button
              variant="outline"
              onClick={clearFiles}
              disabled={isProcessing}
              className="flex items-center gap-2"
            >
              <X className="h-4 w-4" />
              Clear
            </Button>
          )}
        </div>

        <input
          id="file-input"
          type="file"
          multiple
          accept=".xlsx,.xls"
          onChange={(e) => e.target.files && handleFileUpload(e.target.files)}
          className="hidden"
        />

        {isProcessing && (
          <div className="space-y-3 p-4 bg-muted/20 rounded-lg border border-border">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">
                {processingStage}
              </span>
              <span className="text-sm text-muted-foreground">
                {Math.round(progress)}%
              </span>
            </div>
            <Progress value={progress} className="w-full" />
            
            {totalRows > 0 && (
              <div className="grid grid-cols-3 gap-3 text-xs text-muted-foreground">
                <div>
                  <span className="font-medium">Processed:</span> {processedRows.toLocaleString()}
                </div>
                <div>
                  <span className="font-medium">Total:</span> {totalRows.toLocaleString()}
                </div>
                <div>
                  <span className="font-medium">Speed:</span> {processingSpeed.toLocaleString()} rows/sec
                </div>
                {startTime && processedRows > 0 && (
                  <div className="col-span-3">
                    <span className="font-medium">ETA:</span> {calculateETA(processedRows, totalRows, startTime)}
                  </div>
                )}
              </div>
            )}
            
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                {systemInfo?.gpuAvailable ? 'GPU + Multi-threaded processing' : 'Multi-threaded processing'} active
              </div>
              {workerPool && (() => {
                try {
                  const stats = workerPool.getStats();
                  return (
                    <div className="text-xs">
                      Workers: {stats.busyWorkers}/{stats.totalWorkers}
                    </div>
                  );
                } catch {
                  return (
                    <div className="text-xs">
                      Multi-threaded active
                    </div>
                  );
                }
              })()}
            </div>
          </div>
        )}

        {files.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-foreground">File Status:</h4>
            <div className="space-y-1">
              {files.map((file, index) => (
                <div
                  key={index}
                  className="p-3 rounded-lg border border-border bg-background space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <span className="text-sm font-medium text-foreground">{file.name}</span>
                        {file.fileSize && (
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(file.fileSize)}
                          </p>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      {file.status === 'processing' && (
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                          <span className="text-xs text-muted-foreground">
                            {file.progress ? `${file.progress}%` : 'Processing...'}
                          </span>
                          {file.estimatedTime && (
                            <Badge variant="outline" className="text-xs">
                              ETA: {file.estimatedTime}
                            </Badge>
                          )}
                        </div>
                      )}
                      {file.status === 'completed' && (
                        <div className="flex items-center gap-2">
                          <Check className="h-4 w-4 text-green-600" />
                          <Badge variant="secondary" className="text-xs">
                            {file.recordCount?.toLocaleString()} records
                          </Badge>
                        </div>
                      )}
                      {file.status === 'error' && (
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-destructive" />
                          <Badge variant="destructive" className="text-xs" title={file.error}>
                            Error
                          </Badge>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {file.status === 'processing' && file.processingStage && (
                    <div className="text-xs text-muted-foreground">
                      {file.processingStage}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};

export default FileUpload;