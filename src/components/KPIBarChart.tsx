import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from 'recharts';
import { ChartDataPoint } from '@/types/dashboard';
import { ChevronLeft, ChevronRight, BarChart3, Filter } from 'lucide-react';
import { useState, useMemo } from 'react';

interface KPIBarChartProps {
  data: ChartDataPoint[];
  isLoading?: boolean;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  viewMode?: 'kpi' | 'timeperiod';
}

const CustomTooltip = ({ active, payload, label, viewMode }: ChartTooltipProps) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-card border border-border rounded-lg shadow-lg p-4 min-w-[250px]">
        <p className="font-semibold text-foreground mb-3 text-base">{label}</p>
        
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-chart-primary rounded-sm"></div>
              <span className="text-sm text-foreground">{data.primary_name}</span>
            </div>
            <span className="font-semibold text-foreground">{data.primary_value.toFixed(2)}</span>
          </div>
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-chart-secondary rounded-sm"></div>
              <span className="text-sm text-foreground">{data.secondary_name}</span>
            </div>
            <span className="font-semibold text-foreground">{data.secondary_value.toFixed(2)}</span>
          </div>
          
          <div className="border-t border-border pt-2 mt-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Data Points:</span>
              <span className="font-medium">{data.data_points}</span>
            </div>
            
            {viewMode === 'kpi' && data.time_periods && (
              <div className="mt-1">
                <span className="text-xs text-muted-foreground">Time Periods: </span>
                <span className="text-xs font-medium">{data.time_periods.filter(Boolean).join(', ') || 'N/A'}</span>
              </div>
            )}
            
            {viewMode === 'timeperiod' && data.kpis && (
              <div className="mt-1">
                <span className="text-xs text-muted-foreground">KPIs: </span>
                <span className="text-xs font-medium">{data.kpis.slice(0, 3).join(', ')}{data.kpis.length > 3 ? ` +${data.kpis.length - 3} more` : ''}</span>
              </div>
            )}
            
            <div className="mt-1 text-xs text-muted-foreground">
              <span>Difference: </span>
              <span className={`font-medium ${
                data.primary_value > data.secondary_value ? 'text-green-600' : 
                data.primary_value < data.secondary_value ? 'text-red-600' : 'text-gray-600'
              }`}>
                {data.primary_value > data.secondary_value ? '+' : ''}{(data.primary_value - data.secondary_value).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

const DataLabel = ({ x, y, width, height, value, fill }: any) => {
  return (
    <text
      x={x + width / 2}
      y={y - 5}
      textAnchor="middle"
      fill="hsl(var(--chart-text))"
      fontSize="12"
      fontWeight="500"
    >
      {value.toFixed(1)}
    </text>
  );
};

export const KPIBarChart = ({ data, isLoading }: KPIBarChartProps) => {
  const [currentPage, setCurrentPage] = useState(0);
  const [viewMode, setViewMode] = useState<'kpi' | 'timeperiod'>('kpi');
  const ITEMS_PER_PAGE = 10;
  
  // Process and group data intelligently
  const processedData = useMemo(() => {
    if (!data || data.length === 0) return { groupedData: [], totalGroups: 0, uniqueKPIs: [], uniqueTimePeriods: [] };
    
    // Get unique KPIs and time periods
    const uniqueKPIs = [...new Set(data.map(item => item.kpi_name))];
    const uniqueTimePeriods = [...new Set(data.map(item => item.time_period || 'Unknown Period'))];
    
    // Group data based on view mode
    let groupedData: any[] = [];
    
    if (viewMode === 'kpi') {
      // Group by KPI, show comparison across time periods
      groupedData = uniqueKPIs.map(kpi => {
        const kpiData = data.filter(item => item.kpi_name === kpi);
        
        // Calculate averages across time periods for this KPI
        const primaryAvg = kpiData.reduce((sum, item) => sum + item.primary_provider_value, 0) / kpiData.length;
        const secondaryAvg = kpiData.reduce((sum, item) => sum + item.secondary_provider_value, 0) / kpiData.length;
        
        return {
          name: kpi,
          primary_value: primaryAvg,
          secondary_value: secondaryAvg,
          data_points: kpiData.length,
          time_periods: [...new Set(kpiData.map(item => item.time_period))],
          primary_name: kpiData[0]?.primary_provider_name || 'Primary',
          secondary_name: kpiData[0]?.secondary_provider_name || 'Secondary'
        };
      });
    } else {
      // Group by time period, show comparison across KPIs
      groupedData = uniqueTimePeriods.map(period => {
        const periodData = data.filter(item => (item.time_period || 'Unknown Period') === period);
        
        // Calculate averages across KPIs for this time period
        const primaryAvg = periodData.reduce((sum, item) => sum + item.primary_provider_value, 0) / periodData.length;
        const secondaryAvg = periodData.reduce((sum, item) => sum + item.secondary_provider_value, 0) / periodData.length;
        
        return {
          name: period,
          primary_value: primaryAvg,
          secondary_value: secondaryAvg,
          data_points: periodData.length,
          kpis: [...new Set(periodData.map(item => item.kpi_name))],
          primary_name: periodData[0]?.primary_provider_name || 'Primary',
          secondary_name: periodData[0]?.secondary_provider_name || 'Secondary'
        };
      });
    }
    
    return {
      groupedData,
      totalGroups: Math.ceil(groupedData.length / ITEMS_PER_PAGE),
      uniqueKPIs,
      uniqueTimePeriods
    };
  }, [data, viewMode]);
  
  // Get current page data
  const currentPageData = processedData.groupedData.slice(
    currentPage * ITEMS_PER_PAGE,
    (currentPage + 1) * ITEMS_PER_PAGE
  );
  
  if (isLoading) {
    return (
      <Card className="w-full min-h-[400px] animate-pulse">
        <CardHeader>
          <div className="h-6 bg-muted rounded w-48"></div>
        </CardHeader>
        <CardContent>
          <div className="h-80 bg-muted rounded"></div>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Card className="w-full min-h-[400px]">
        <CardHeader>
          <CardTitle className="text-foreground">KPI Performance Comparison</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-80 text-muted-foreground">
            <div className="text-center">
              <p className="text-lg font-medium mb-2">No data available</p>
              <p className="text-sm">Select KPIs from the filter panel to view data</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <CardTitle className="text-xl font-semibold text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              KPI Performance Comparison
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {viewMode === 'kpi' 
                ? `Comparing ${processedData.uniqueKPIs.length} KPIs across ${processedData.uniqueTimePeriods.length} time periods`
                : `Comparing ${processedData.uniqueTimePeriods.length} time periods across ${processedData.uniqueKPIs.length} KPIs`
              }
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs">
              {data.length} data points
            </Badge>
            
            <div className="flex border rounded-md">
              <Button
                variant={viewMode === 'kpi' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => {
                  setViewMode('kpi');
                  setCurrentPage(0);
                }}
                className="rounded-r-none border-r"
              >
                By KPI
              </Button>
              <Button
                variant={viewMode === 'timeperiod' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => {
                  setViewMode('timeperiod');
                  setCurrentPage(0);
                }}
                className="rounded-l-none"
              >
                By Time
              </Button>
            </div>
          </div>
        </div>
        
        {/* Pagination Controls */}
        {processedData.totalGroups > 1 && (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.max(0, prev - 1))}
                disabled={currentPage === 0}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              
              <span className="text-sm text-muted-foreground">
                Page {currentPage + 1} of {processedData.totalGroups}
              </span>
              
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.min(processedData.totalGroups - 1, prev + 1))}
                disabled={currentPage === processedData.totalGroups - 1}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            
            <div className="text-xs text-muted-foreground">
              Showing {currentPageData.length} of {processedData.groupedData.length} {viewMode === 'kpi' ? 'KPIs' : 'time periods'}
            </div>
          </div>
        )}
      </CardHeader>
      
      <CardContent>
        <div className="h-96 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={currentPageData}
              margin={{ top: 20, right: 30, left: 20, bottom: 80 }}
              barCategoryGap="15%"
            >
              <CartesianGrid 
                strokeDasharray="3 3" 
                stroke="hsl(var(--chart-grid))" 
                strokeOpacity={0.3}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                stroke="hsl(var(--border))"
                angle={-45}
                textAnchor="end"
                height={80}
                interval={0}
              />
              <YAxis
                tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                stroke="hsl(var(--border))"
                label={{ value: 'Average Value', angle: -90, position: 'insideLeft' }}
              />
              <Tooltip content={<CustomTooltip viewMode={viewMode} />} />
              <Legend />
              
              {/* Primary Provider Bars */}
              <Bar
                dataKey="primary_value"
                fill="hsl(var(--chart-primary))"
                name={currentPageData[0]?.primary_name || 'Primary Provider'}
                radius={[2, 2, 0, 0]}
              />
              
              {/* Secondary Provider Bars */}
              <Bar
                dataKey="secondary_value"
                fill="hsl(var(--chart-secondary))"
                name={currentPageData[0]?.secondary_name || 'Secondary Provider'}
                radius={[2, 2, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        
        {/* Data Summary */}
        <div className="mt-4 p-3 bg-muted/20 rounded-lg border border-border">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-4">
              <span>
                <strong>View:</strong> {viewMode === 'kpi' ? 'Grouped by KPI' : 'Grouped by Time Period'}
              </span>
              <span>
                <strong>Data Points:</strong> {currentPageData.reduce((sum, item) => sum + item.data_points, 0)}
              </span>
              <div className="flex items-center gap-2 ml-4">
                <div className="w-3 h-3 bg-chart-primary rounded-sm"></div>
                <span>{currentPageData[0]?.primary_name || 'Primary'}</span>
                <div className="w-3 h-3 bg-chart-secondary rounded-sm ml-2"></div>
                <span>{currentPageData[0]?.secondary_name || 'Secondary'}</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
