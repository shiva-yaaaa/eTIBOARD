import React, { useState, useRef, useCallback } from 'react';
import { Upload, X, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { ProcessingProgress } from '@/utils/chunkedProcessor';
import { ingestExcelFiles, FileIngestDiagnostics } from '@/utils/excelIngest';
import { ProcessingProgressTracker } from '@/components/ProcessingProgress';

interface FileUploadChunkedProps {
  onUploadComplete: (data: any[]) => void;
}

interface UploadedFile {
  file: File;
  progress?: ProcessingProgress;
  status: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
}

export const FileUploadChunked: React.FC<FileUploadChunkedProps> = ({
  onUploadComplete
}) => {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [diagnostics, setDiagnostics] = useState<Record<number, FileIngestDiagnostics>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleFileSelect = useCallback(async (selectedFiles: FileList) => {
    if (!selectedFiles.length) return;

    const fileList = Array.from(selectedFiles);
    const totalSize = fileList.reduce((sum, file) => sum + file.size, 0);
    const maxSize = 200 * 1024 * 1024; // 200MB total limit

    if (totalSize > maxSize) {
      toast({
        title: "Files too large",
        description: `Total file size (${formatFileSize(totalSize)}) exceeds 200MB limit. Please select smaller files.`,
        variant: "destructive",
      });
      return;
    }

    const invalidFiles = fileList.filter(file => 
      !file.name.toLowerCase().endsWith('.xlsx') && 
      !file.name.toLowerCase().endsWith('.xls')
    );

    if (invalidFiles.length > 0) {
      toast({
        title: "Invalid file type",
        description: `Only Excel files (.xlsx, .xls) are allowed. Invalid files: ${invalidFiles.map(f => f.name).join(', ')}`,
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);

    const newUploadedFiles: UploadedFile[] = fileList.map(file => ({ file, status: 'pending' }));
    setUploadedFiles(newUploadedFiles);

    toast({
      title: "Processing started",
      description: `Processing ${fileList.length} file${fileList.length > 1 ? 's' : ''} with chunked streaming...`,
    });

    try {
      const allData = await ingestExcelFiles(
        fileList,
        { chunkSize: 2500, yieldInterval: 50 },
        (fileIndex, p) => {
          setUploadedFiles(prev => prev.map((f, idx) => idx === fileIndex ? { ...f, progress: p, status: p.stage === 'complete' ? 'completed' : 'processing' } : f));
        },
        (fileIndex, d) => {
          setDiagnostics(prev => ({ ...prev, [fileIndex]: d }));
          // Also log to console for quick inspection
          console.log(`🔎 Diagnostics for file #${fileIndex + 1}:`, d);
        }
      );

      setIsProcessing(false);

      if (allData.length > 0) {
        try {
          localStorage.setItem('uploadedKPIData', JSON.stringify(allData));
        } catch (storageError) {
          const sampleData = allData.slice(0, 20000);
          localStorage.setItem('uploadedKPIData', JSON.stringify(sampleData));
          toast({ title: "Large dataset detected", description: `Processed ${allData.length.toLocaleString()} records. Showing a sample for visualization.` });
        }

        onUploadComplete(allData);
        toast({ title: "Processing complete!", description: `Processed ${allData.length.toLocaleString()} records from ${fileList.length} file${fileList.length > 1 ? 's' : ''}.` });
      } else {
        toast({ title: "No rows parsed", description: "We couldn't extract data rows from the uploaded files. Please verify the headers and content.", variant: 'destructive' });
      }
    } catch (error) {
      console.error('Ingest failed:', error);
      setUploadedFiles(prev => prev.map((f) => ({ ...f, status: 'error', error: error instanceof Error ? error.message : 'Processing failed' })));
      setIsProcessing(false);
      toast({ title: 'Error processing files', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    }
  }, [onUploadComplete, toast]);

  const clearFiles = useCallback(() => {
    setUploadedFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const removeFile = useCallback((indexToRemove: number) => {
    setUploadedFiles(prev => prev.filter((_, index) => index !== indexToRemove));
  }, []);


  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            Chunked Excel File Processor
            <Badge variant="outline" className="ml-auto">
              High Performance
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Upload large Excel files (up to 200MB total). Files are processed in chunks 
              to prevent browser freezing and provide real-time progress updates.
            </AlertDescription>
          </Alert>

          <div className="flex items-center gap-4">
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="flex items-center gap-2"
            >
              <Upload className="h-4 w-4" />
              {isProcessing ? 'Processing...' : 'Select Excel Files'}
            </Button>

            {uploadedFiles.length > 0 && (
              <Button
                variant="outline"
                onClick={clearFiles}
                disabled={isProcessing}
                className="flex items-center gap-2"
              >
                <X className="h-4 w-4" />
                Clear All
              </Button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".xlsx,.xls"
            onChange={(e) => e.target.files && handleFileSelect(e.target.files)}
            className="hidden"
          />

        </CardContent>
      </Card>

      {/* File Processing Results */}
      {uploadedFiles.map((uploadedFile, index) => (
        <div key={index} className="space-y-4">
          {/* File Header */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <FileSpreadsheet className="w-5 h-5" />
                  {uploadedFile.file.name}
                  <Badge 
                    variant={
                      uploadedFile.status === 'completed' ? 'default' :
                      uploadedFile.status === 'processing' ? 'secondary' :
                      uploadedFile.status === 'error' ? 'destructive' : 
                      'outline'
                    }
                  >
                    {uploadedFile.status}
                  </Badge>
                </CardTitle>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">
                    {formatFileSize(uploadedFile.file.size)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeFile(index)}
                    disabled={isProcessing}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
          </Card>

          {/* Progress Tracker */}
          {uploadedFile.progress && (
            <ProcessingProgressTracker
              progress={uploadedFile.progress}
              fileName={uploadedFile.file.name}
            />
          )}

          {/* Diagnostics Panel (collapsed JSON summary) */}
          {diagnostics[index] && (
            <details className="p-3 bg-muted/20 rounded border border-border">
              <summary className="cursor-pointer text-sm text-foreground">Diagnostics: headers & sample rows</summary>
              <pre className="text-xs mt-2 whitespace-pre-wrap break-all">
{JSON.stringify(diagnostics[index], null, 2)}
              </pre>
            </details>
          )}

          {/* Error Display */}
          {uploadedFile.status === 'error' && uploadedFile.error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Error processing {uploadedFile.file.name}: {uploadedFile.error}
              </AlertDescription>
            </Alert>
          )}

        </div>
      ))}

    </div>
  );
};