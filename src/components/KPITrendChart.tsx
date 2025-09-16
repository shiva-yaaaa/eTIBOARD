import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { ChartDataPoint } from '@/types/dashboard';

interface KPITrendChartProps {
  data: ChartDataPoint[];
  isLoading?: boolean;
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
}

const CustomTooltip = ({ active, payload, label }: TrendTooltipProps) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border rounded-lg shadow-lg p-3">
        <p className="font-medium text-foreground mb-2">{label}</p>
        <div className="space-y-1">
          {payload.map((entry, index) => (
            <div key={index} className="flex items-center gap-2">
              <div 
                className="w-3 h-3 rounded-sm" 
                style={{ backgroundColor: entry.color }}
              ></div>
              <span className="text-sm text-foreground">
                {entry.name}: <span className="font-medium">{entry.value.toFixed(1)}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

export const KPITrendChart = ({ data, isLoading }: KPITrendChartProps) => {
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
          <CardTitle className="text-foreground">KPI Trend Analysis</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-80 text-muted-foreground">
            <div className="text-center">
              <p className="text-lg font-medium mb-2">No trend data available</p>
              <p className="text-sm">Upload data with time periods to view trends</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Group data by time period for trend analysis
  const trendData = data.reduce((acc: any[], item) => {
    const existing = acc.find(d => d.time_period === item.time_period);
    
    if (existing) {
      existing[`${item.kpi_name}_primary`] = item.primary_provider_value;
      existing[`${item.kpi_name}_secondary`] = item.secondary_provider_value;
    } else {
      acc.push({
        time_period: item.time_period || 'Unknown',
        [`${item.kpi_name}_primary`]: item.primary_provider_value,
        [`${item.kpi_name}_secondary`]: item.secondary_provider_value,
        primary_provider_name: item.primary_provider_name,
        secondary_provider_name: item.secondary_provider_name,
      });
    }
    
    return acc;
  }, []);

  // Get unique KPIs for line colors
  const uniqueKPIs = [...new Set(data.map(item => item.kpi_name))];
  const colors = ['#8884d8', '#82ca9d', '#ffc658', '#ff7c7c', '#8dd1e1'];

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl font-semibold text-foreground">
          KPI Trend Analysis Over Time
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Track KPI performance changes across different time periods
        </p>
      </CardHeader>
      <CardContent>
        <div className="h-96 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={trendData}
              margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
            >
              <CartesianGrid 
                strokeDasharray="3 3" 
                stroke="hsl(var(--chart-grid))" 
                strokeOpacity={0.3}
              />
              <XAxis
                dataKey="time_period"
                tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }}
                stroke="hsl(var(--border))"
                angle={-45}
                textAnchor="end"
                height={100}
              />
              <YAxis
                tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }}
                stroke="hsl(var(--border))"
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              
              {/* Generate lines for each KPI and provider combination */}
              {uniqueKPIs.map((kpi, index) => [
                <Line
                  key={`${kpi}_primary`}
                  type="monotone"
                  dataKey={`${kpi}_primary`}
                  stroke={colors[index % colors.length]}
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  name={`${kpi} (Primary)`}
                />,
                <Line
                  key={`${kpi}_secondary`}
                  type="monotone"
                  dataKey={`${kpi}_secondary`}
                  stroke={colors[index % colors.length]}
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={{ r: 4 }}
                  name={`${kpi} (Secondary)`}
                />
              ]).flat()}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};