import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ChartDataPoint } from '@/types/dashboard';
import { TrendingUp, TrendingDown, Equal } from 'lucide-react';

interface ProviderComparisonProps {
  data: ChartDataPoint[];
  isLoading?: boolean;
}

interface ComparisonMetric {
  kpi_name: string;
  primary_value: number;
  secondary_value: number;
  difference: number;
  percentage_change: number;
  trend: 'up' | 'down' | 'equal';
  time_period?: string;
}

export const ProviderComparison = ({ data, isLoading }: ProviderComparisonProps) => {
  if (isLoading) {
    return (
      <Card className="w-full animate-pulse">
        <CardHeader>
          <div className="h-6 bg-muted rounded w-48"></div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-20 bg-muted rounded"></div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-foreground">Provider Performance Comparison</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-40 text-muted-foreground">
            <p>No comparison data available</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Process data for comparison
  const comparisons: ComparisonMetric[] = data.map(item => {
    const difference = item.primary_provider_value - item.secondary_provider_value;
    const percentage_change = item.secondary_provider_value !== 0 
      ? ((difference / item.secondary_provider_value) * 100)
      : 0;
    
    let trend: 'up' | 'down' | 'equal' = 'equal';
    if (Math.abs(difference) > 0.1) {
      trend = difference > 0 ? 'up' : 'down';
    }

    return {
      kpi_name: item.kpi_name,
      primary_value: item.primary_provider_value,
      secondary_value: item.secondary_provider_value,
      difference,
      percentage_change,
      trend,
      time_period: item.time_period
    };
  });

  const primaryProviderName = data[0]?.primary_provider_name || 'Primary Provider';
  const secondaryProviderName = data[0]?.secondary_provider_name || 'Secondary Provider';

  const getTrendIcon = (trend: 'up' | 'down' | 'equal') => {
    switch (trend) {
      case 'up':
        return <TrendingUp className="h-4 w-4 text-green-600" />;
      case 'down':
        return <TrendingDown className="h-4 w-4 text-red-600" />;
      default:
        return <Equal className="h-4 w-4 text-gray-600" />;
    }
  };

  const getTrendColor = (trend: 'up' | 'down' | 'equal') => {
    switch (trend) {
      case 'up':
        return 'text-green-600';
      case 'down':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl font-semibold text-foreground">
          Provider Performance Comparison
        </CardTitle>
        <div className="flex gap-4">
          <Badge variant="outline" className="bg-chart-primary text-white">
            {primaryProviderName}
          </Badge>
          <Badge variant="outline" className="bg-chart-secondary text-white">
            {secondaryProviderName}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {comparisons.map((comparison, index) => (
            <div key={index} className="border border-border rounded-lg p-4 bg-card">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-foreground">{comparison.kpi_name}</h3>
                  {comparison.time_period && (
                    <Badge variant="secondary" className="text-xs">
                      {comparison.time_period}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {getTrendIcon(comparison.trend)}
                  <span className={`text-sm font-medium ${getTrendColor(comparison.trend)}`}>
                    {comparison.percentage_change > 0 ? '+' : ''}{comparison.percentage_change.toFixed(1)}%
                  </span>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">{primaryProviderName}</p>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-chart-primary rounded-sm"></div>
                    <span className="text-lg font-bold text-foreground">
                      {comparison.primary_value.toFixed(1)}
                    </span>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">{secondaryProviderName}</p>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-chart-secondary rounded-sm"></div>
                    <span className="text-lg font-bold text-foreground">
                      {comparison.secondary_value.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>
              
              <div className="mt-3 pt-3 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Difference:</span>
                  <span className={`text-sm font-medium ${getTrendColor(comparison.trend)}`}>
                    {comparison.difference > 0 ? '+' : ''}{comparison.difference.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Summary Statistics */}
        {comparisons.length > 1 && (
          <div className="mt-6 p-4 bg-muted/20 rounded-lg border border-border">
            <h4 className="font-semibold text-foreground mb-3">Summary Statistics</h4>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-sm text-muted-foreground">Primary Avg</p>
                <p className="text-lg font-bold text-foreground">
                  {(comparisons.reduce((sum, c) => sum + c.primary_value, 0) / comparisons.length).toFixed(1)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Secondary Avg</p>
                <p className="text-lg font-bold text-foreground">
                  {(comparisons.reduce((sum, c) => sum + c.secondary_value, 0) / comparisons.length).toFixed(1)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Avg Difference</p>
                <p className={`text-lg font-bold ${getTrendColor(
                  comparisons.reduce((sum, c) => sum + c.difference, 0) > 0 ? 'up' : 
                  comparisons.reduce((sum, c) => sum + c.difference, 0) < 0 ? 'down' : 'equal'
                )}`}>
                  {(comparisons.reduce((sum, c) => sum + c.difference, 0) / comparisons.length).toFixed(1)}
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};