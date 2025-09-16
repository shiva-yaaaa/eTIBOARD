import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ChunkedData } from '@/utils/chunkedProcessor';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Eye, 
  EyeOff, 
  BarChart3, 
  Download,
  RefreshCw,
  Filter
} from 'lucide-react';

interface StreamingDataDisplayProps {
  chunks: ChunkedData[];
  isProcessing: boolean;
  className?: string;
  maxPreviewRows?: number;
}

interface DataStats {
  totalRows: number;
  totalColumns: number;
  chunksReceived: number;
  avgRowsPerChunk: number;
  memoryEstimateMB: number;
}

export const StreamingDataDisplay: React.FC<StreamingDataDisplayProps> = ({
  chunks,
  isProcessing,
  className = '',
  maxPreviewRows = 100
}) => {
  const [showPreview, setShowPreview] = useState(true);
  const [previewRows, setPreviewRows] = useState(maxPreviewRows);
  const [lastUpdateTime, setLastUpdateTime] = useState<number>(Date.now());

  // Update timestamp when chunks change
  useEffect(() => {
    setLastUpdateTime(Date.now());
  }, [chunks]);

  // Compute statistics
  const stats: DataStats = useMemo(() => {
    if (chunks.length === 0) {
      return {
        totalRows: 0,
        totalColumns: 0,
        chunksReceived: 0,
        avgRowsPerChunk: 0,
        memoryEstimateMB: 0
      };
    }

    const totalRows = chunks.reduce((sum, chunk) => sum + chunk.rows.length, 0);
    const totalColumns = chunks[0]?.headers.length || 0;
    const avgRowsPerChunk = chunks.length > 0 ? totalRows / chunks.length : 0;
    
    // Rough memory estimate: assume 50 bytes per cell on average
    const memoryEstimateMB = (totalRows * totalColumns * 50) / (1024 * 1024);

    return {
      totalRows,
      totalColumns,
      chunksReceived: chunks.length,
      avgRowsPerChunk,
      memoryEstimateMB
    };
  }, [chunks]);

  // Get combined data for preview
  const previewData = useMemo(() => {
    if (!showPreview || chunks.length === 0) return { headers: [], rows: [] };

    const headers = chunks[0].headers;
    const allRows: any[][] = [];

    for (const chunk of chunks) {
      allRows.push(...chunk.rows);
      if (allRows.length >= previewRows) {
        break;
      }
    }

    return {
      headers,
      rows: allRows.slice(0, previewRows)
    };
  }, [chunks, showPreview, previewRows]);

  const formatTime = (timestamp: number): string => {
    return new Date(timestamp).toLocaleTimeString();
  };

  const exportToCsv = () => {
    if (chunks.length === 0) return;

    const headers = chunks[0].headers;
    const allRows: any[][] = [];
    
    chunks.forEach(chunk => {
      allRows.push(...chunk.rows);
    });

    const csvContent = [
      headers.join(','),
      ...allRows.map(row => 
        row.map(cell => 
          typeof cell === 'string' && cell.includes(',') 
            ? `"${cell.replace(/"/g, '""')}"` 
            : cell
        ).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `processed_data_${chunks[0]?.metadata.fileName || 'data'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (chunks.length === 0) {
    return (
      <Card className={`w-full ${className}`}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            Processed Data
            <Badge variant="outline" className="ml-auto">
              {isProcessing ? 'Waiting...' : 'No Data'}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            {isProcessing ? 'Waiting for data chunks...' : 'No data to display'}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={`w-full ${className}`}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5" />
          Processed Data
          <Badge variant="outline" className="ml-auto">
            {isProcessing ? 'Streaming...' : 'Complete'}
          </Badge>
        </CardTitle>
        
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <RefreshCw className="w-4 h-4" />
          Last updated: {formatTime(lastUpdateTime)}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Statistics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-3 bg-blue-50 rounded-lg">
            <div className="text-xs text-blue-600 font-medium">Total Rows</div>
            <div className="text-lg font-bold text-blue-800">
              {stats.totalRows.toLocaleString()}
            </div>
          </div>

          <div className="p-3 bg-green-50 rounded-lg">
            <div className="text-xs text-green-600 font-medium">Columns</div>
            <div className="text-lg font-bold text-green-800">
              {stats.totalColumns}
            </div>
          </div>

          <div className="p-3 bg-purple-50 rounded-lg">
            <div className="text-xs text-purple-600 font-medium">Chunks</div>
            <div className="text-lg font-bold text-purple-800">
              {stats.chunksReceived}
            </div>
          </div>

          <div className="p-3 bg-orange-50 rounded-lg">
            <div className="text-xs text-orange-600 font-medium">Est. Memory</div>
            <div className="text-lg font-bold text-orange-800">
              {stats.memoryEstimateMB.toFixed(1)}MB
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPreview(!showPreview)}
            className="gap-2"
          >
            {showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {showPreview ? 'Hide' : 'Show'} Preview
          </Button>

          {showPreview && (
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-muted-foreground" />
              <select 
                value={previewRows}
                onChange={(e) => setPreviewRows(Number(e.target.value))}
                className="px-2 py-1 border rounded text-sm"
              >
                <option value={50}>50 rows</option>
                <option value={100}>100 rows</option>
                <option value={250}>250 rows</option>
                <option value={500}>500 rows</option>
              </select>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={exportToCsv}
            disabled={stats.totalRows === 0}
            className="gap-2 ml-auto"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
        </div>

        {/* Data Preview */}
        {showPreview && previewData.headers.length > 0 && (
          <div className="border rounded-lg">
            <div className="p-3 bg-muted/50 border-b">
              <div className="text-sm font-medium">
                Data Preview ({previewData.rows.length} of {stats.totalRows.toLocaleString()} rows)
              </div>
            </div>
            
            <ScrollArea className="h-96 w-full">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    {previewData.headers.map((header, index) => (
                      <TableHead key={index} className="min-w-24">
                        {header}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewData.rows.map((row, rowIndex) => (
                    <TableRow key={rowIndex}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {rowIndex + 1}
                      </TableCell>
                      {row.map((cell, cellIndex) => (
                        <TableCell key={cellIndex} className="max-w-32 truncate">
                          {cell?.toString() || ''}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </div>
        )}

        {/* Chunk Summary */}
        <div className="space-y-2">
          <div className="text-sm font-medium">Processing Summary</div>
          <div className="space-y-1">
            {chunks.map((chunk, index) => (
              <div 
                key={index} 
                className="flex items-center justify-between py-1 px-2 bg-muted/30 rounded text-xs"
              >
                <span>Chunk {chunk.metadata.chunkIndex + 1}</span>
                <span className="text-muted-foreground">
                  {chunk.rows.length.toLocaleString()} rows
                </span>
                {chunk.metadata.isLastChunk && (
                  <Badge variant="outline" className="text-xs">Final</Badge>
                )}
              </div>
            ))}
          </div>
        </div>

        {isProcessing && (
          <div className="text-center py-2">
            <div className="text-sm text-muted-foreground">
              Processing more chunks... Stay tuned!
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};