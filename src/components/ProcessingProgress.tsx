import React from 'react';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ProcessingProgress as ProgressData } from '@/utils/chunkedProcessor';
import { Clock, Database, Cpu, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

interface ProcessingProgressProps {
  progress: ProgressData;
  fileName?: string;
  className?: string;
}

export const ProcessingProgressTracker: React.FC<ProcessingProgressProps> = ({
  progress,
  fileName,
  className = ''
}) => {
  const formatTime = (ms: number): string => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  };

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  const getProgressPercentage = (): number => {
    if (progress.totalChunks === 0) return 0;
    return (progress.completedChunks / progress.totalChunks) * 100;
  };

  const getRowsProgressPercentage = (): number => {
    if (progress.totalRows === 0) return 0;
    return (progress.processedRows / progress.totalRows) * 100;
  };

  const getStageIcon = () => {
    switch (progress.stage) {
      case 'reading':
        return <Loader2 className="w-4 h-4 animate-spin" />;
      case 'parsing':
        return <Database className="w-4 h-4" />;
      case 'processing':
        return <Cpu className="w-4 h-4" />;
      case 'complete':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      default:
        return <Loader2 className="w-4 h-4 animate-spin" />;
    }
  };

  const getStageColor = () => {
    switch (progress.stage) {
      case 'reading':
        return 'bg-blue-500';
      case 'parsing':
        return 'bg-yellow-500';
      case 'processing':
        return 'bg-purple-500';
      case 'complete':
        return 'bg-green-500';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getStageLabel = () => {
    switch (progress.stage) {
      case 'reading':
        return 'Reading File';
      case 'parsing':
        return 'Parsing Workbook';
      case 'processing':
        return 'Processing Data';
      case 'complete':
        return 'Complete';
      case 'error':
        return 'Error';
      default:
        return 'Processing';
    }
  };

  return (
    <Card className={`w-full ${className}`}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          {getStageIcon()}
          Processing Progress
          <Badge variant="outline" className={`ml-auto text-xs ${getStageColor()}`}>
            {getStageLabel()}
          </Badge>
        </CardTitle>
        {fileName && (
          <p className="text-sm text-muted-foreground truncate">{fileName}</p>
        )}
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Chunk Progress */}
        <div className="space-y-2">
          <div className="flex justify-between items-center text-sm">
            <span className="font-medium">Chunks Processed</span>
            <span className="text-muted-foreground">
              {progress.completedChunks} / {progress.totalChunks}
            </span>
          </div>
          <Progress 
            value={getProgressPercentage()} 
            className="h-2"
          />
          <div className="text-xs text-muted-foreground">
            {getProgressPercentage().toFixed(1)}% complete
          </div>
        </div>

        {/* Row Progress */}
        {progress.totalRows > 0 && (
          <div className="space-y-2">
            <div className="flex justify-between items-center text-sm">
              <span className="font-medium">Rows Processed</span>
              <span className="text-muted-foreground">
                {progress.processedRows.toLocaleString()} / {progress.totalRows.toLocaleString()}
              </span>
            </div>
            <Progress 
              value={getRowsProgressPercentage()} 
              className="h-2"
            />
            <div className="text-xs text-muted-foreground">
              {getRowsProgressPercentage().toFixed(1)}% of rows processed
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4 pt-2">
          {/* Current Chunk */}
          <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-md">
            <Database className="w-4 h-4 text-blue-500" />
            <div className="flex-1 min-w-0">
              <div className="text-xs text-muted-foreground">Current Chunk</div>
              <div className="text-sm font-medium truncate">
                {progress.currentChunk + 1} of {progress.totalChunks}
              </div>
            </div>
          </div>

          {/* Memory Usage */}
          <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-md">
            <Cpu className="w-4 h-4 text-purple-500" />
            <div className="flex-1 min-w-0">
              <div className="text-xs text-muted-foreground">Memory Usage</div>
              <div className="text-sm font-medium truncate">
                {progress.memoryUsageMB.toFixed(1)} MB
              </div>
            </div>
          </div>

          {/* Time Remaining */}
          {progress.estimatedTimeRemainingMs > 0 && (
            <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-md col-span-2">
              <Clock className="w-4 h-4 text-green-500" />
              <div className="flex-1 min-w-0">
                <div className="text-xs text-muted-foreground">Estimated Time Remaining</div>
                <div className="text-sm font-medium truncate">
                  {formatTime(progress.estimatedTimeRemainingMs)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Error Message */}
        {progress.stage === 'error' && progress.error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md">
            <div className="flex items-center gap-2 text-red-800">
              <AlertCircle className="w-4 h-4" />
              <span className="font-medium">Error</span>
            </div>
            <p className="text-sm text-red-700 mt-1">{progress.error}</p>
          </div>
        )}

        {/* Success Message */}
        {progress.stage === 'complete' && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-md">
            <div className="flex items-center gap-2 text-green-800">
              <CheckCircle className="w-4 h-4" />
              <span className="font-medium">Processing Complete!</span>
            </div>
            <p className="text-sm text-green-700 mt-1">
              Successfully processed {progress.processedRows.toLocaleString()} rows in {progress.completedChunks} chunks.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};