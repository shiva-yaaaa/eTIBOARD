import { useState, useMemo } from 'react';
import { DashboardFilters, FilterOptions, ChartDataPoint } from '@/types/dashboard';

// Mock data for demonstration - used when no data is uploaded
const mockFilterOptions: FilterOptions = {
  kpi_names: [],
  clusters: [],
  nps_location_level2s: [],
  time_periods: [],
  providers: [],
  technologies: [],
  scopes: [],
  table_names: []
};

const mockChartData: ChartDataPoint[] = [];

// Infer column names from dataset (tolerant to variations)
const inferColumns = (data: any[]) => {
  const sample = data[0] || {};
  const keys = Object.keys(sample).map(k => k.toLowerCase());

  const findKey = (candidates: string[], fallback?: string) => {
    const exact = candidates.find(c => keys.includes(c));
    if (exact) return Object.keys(sample)[keys.indexOf(exact)];
    const contains = candidates.find(c => keys.find(k => k.includes(c)));
    if (contains) return Object.keys(sample)[keys.findIndex(k => k.includes(contains))];
    return fallback || candidates[0];
  };

  return {
    kpiName: findKey(['kpi name','kpi','kpi_name','metric']),
    provider: findKey(['provider','provider name','vendor','supplier']),
    kpiValue: findKey(['kpi value','value','score','kpi_value']),
    cluster: findKey(['cluster','region','area'], 'Cluster'),
    location: findKey(['nps location level2','location level 2','location','site'], 'NPS Location Level2'),
    technology: findKey(['technology','tech'], 'Technology'),
    scope: findKey(['scope'], 'Scope'),
    tableName: findKey(['table names','table','sheet'], 'Table Names'),
    filePath: findKey(['file paths','file','path'], 'File Paths'),
    timePeriod: findKey(['time period','period','month','date'], 'Time Period'),
  } as const;
};

// Helper: extract unique values by dynamic column
const extractUniqueValues = (data: any[], key: string): string[] => {
  const values = data.map(item => item?.[key]).filter((val: any) => val !== undefined && val !== null && val !== '');
  return [...new Set(values)].map(String).sort();
};

// Extract time period from either explicit column or from file path
const extractTimePeriod = (item: any, cols: ReturnType<typeof inferColumns>): string => {
  const explicit = item?.[cols.timePeriod];
  if (explicit) return String(explicit);
  const filePath = item?.[cols.filePath] || '';
  if (!filePath) return 'Unknown Period';
  const matches = String(filePath).match(/(\w+_Round\d+|\w+_Round\w+|Round\d+|Round\w+)/i);
  return matches ? matches[1] : 'Unknown Period';
};

// Determine primary and secondary providers for a group
const chooseProviders = (items: any[], providerKey: string, preferred: string[] = []): [string, string] => {
  const counts = new Map<string, number>();
  items.forEach(it => {
    const p = (it?.[providerKey] || '').toString();
    if (!p) return;
    counts.set(p, (counts.get(p) || 0) + 1);
  });
  const uniqueProviders = Array.from(counts.keys());

  if (preferred.length >= 2) return [preferred[0], preferred[1]];
  if (preferred.length === 1) {
    const other = uniqueProviders.find(p => p !== preferred[0]) || 'Other';
    return [preferred[0], other];
  }
  // Default: top two by count
  uniqueProviders.sort((a, b) => (counts.get(b)! - counts.get(a)!));
  const p1 = uniqueProviders[0] || 'Provider A';
  const p2 = uniqueProviders.find(p => p !== p1) || 'Provider B';
  return [p1, p2];
};

// Compute average numeric value for provider
const averageValueForProvider = (items: any[], providerKey: string, valueKey: string, providerName: string): number => {
  const rows = items.filter(it => String(it?.[providerKey] || '') === providerName);
  if (rows.length === 0) return 0;
  const nums = rows.map(r => {
    const v = r?.[valueKey];
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^-\d.]/g, ''));
    return isNaN(n) ? 0 : n;
  });
  const sum = nums.reduce((s, x) => s + x, 0);
  return nums.length ? sum / nums.length : 0;
};

// Build chart data with dynamic columns and providers
const processChartData = (rawData: any[], filters: DashboardFilters): ChartDataPoint[] => {
  console.log('Processing chart data. Raw data count:', rawData.length);
  console.log('Filters:', filters);
  
  let filteredData = rawData;

  // Apply filters only if they are selected
  if (filters.selectedKPIs.length > 0) {
    filteredData = filteredData.filter(item => {
      const kpiName = String(item?.['KPI Name'] || '');
      return filters.selectedKPIs.some(kpi => kpiName.toLowerCase().includes(kpi.toLowerCase()));
    });
  }

  if (filters.selectedClusters.length > 0) {
    filteredData = filteredData.filter(item => {
      const cluster = String(item?.[cols.cluster] || '');
      return filters.selectedClusters.some(c => cluster.toLowerCase().includes(c.toLowerCase()));
    });
  }

  if (filters.selectedLocations.length > 0) {
    filteredData = filteredData.filter(item => {
      const location = String(item?.[cols.location] || '');
      return filters.selectedLocations.some(l => location.toLowerCase().includes(l.toLowerCase()));
    });
  }

  if (filters.selectedProviders.length > 0) {
    filteredData = filteredData.filter(item => {
      const provider = String(item?.[cols.provider] || '');
      return filters.selectedProviders.some(p => provider.toLowerCase().includes(p.toLowerCase()));
    });
  }

  if (filters.selectedTechnologies.length > 0) {
    filteredData = filteredData.filter(item => {
      const tech = String(item?.[cols.technology] || '');
      return filters.selectedTechnologies.some(t => tech.toLowerCase().includes(t.toLowerCase()));
    });
  }

  if (filters.selectedTimePeriods.length > 0) {
    filteredData = filteredData.filter(item => {
      const period = extractTimePeriod(item, cols);
      return filters.selectedTimePeriods.some(tp => period.toLowerCase().includes(tp.toLowerCase()));
    });
  }

  if (filters.selectedTableNames.length > 0) {
    filteredData = filteredData.filter(item => {
      const tableName = String(item?.[cols.tableName] || '');
      return filters.selectedTableNames.some(t => tableName.toLowerCase().includes(t.toLowerCase()));
    });
  }

  if (filters.selectedScopes.length > 0) {
    filteredData = filteredData.filter(item => {
      const scope = String(item?.[cols.scope] || '');
      return filters.selectedScopes.some(s => scope.toLowerCase().includes(s.toLowerCase()));
    });
  }

  console.log('Filtered data count:', filteredData.length);

  // Group by KPI (aggregate across clusters for simplicity)
  const grouped = new Map<string, any[]>();
  filteredData.forEach(item => {
    const kpi = String(item?.['KPI Name'] || 'Unknown KPI');
    if (!grouped.has(kpi)) grouped.set(kpi, []);
    grouped.get(kpi)!.push(item);
  });

  console.log('Unique KPIs found:', grouped.size);

  const chartData: ChartDataPoint[] = [];

  grouped.forEach((items, kpi) => {
    // Get unique providers in this KPI group
    const providers = [...new Set(items.map(i => String(i?.['Provider'] || '')).filter(p => p))];
    
    if (providers.length === 1) {
      // Single provider: show value against baseline (0 or average)
      const provider = providers[0];
      const values = items.map(i => {
        const v = i?.['KPI Value'];
        return typeof v === 'number' ? v : parseFloat(String(v).replace(/[^-\d.]/g, '')) || 0;
      });
      const avgValue = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
      
      chartData.push({
        kpi_name: kpi,
        primary_provider_value: avgValue,
        secondary_provider_value: 0, // baseline
        primary_provider_name: provider,
        secondary_provider_name: 'Baseline',
        time_period: 'All Periods',
      });
    } else if (providers.length >= 2) {
      // Multiple providers: compare them
      const [p1, p2] = providers.slice(0, 2);
      const v1 = averageValueForProvider(items, 'Provider', 'KPI Value', p1);
      const v2 = averageValueForProvider(items, 'Provider', 'KPI Value', p2);
      
      chartData.push({
        kpi_name: kpi,
        primary_provider_value: v1,
        secondary_provider_value: v2,
        primary_provider_name: p1,
        secondary_provider_name: p2,
        time_period: 'All Periods',
      });
    }
  });

  // Sort by KPI name for better display
  chartData.sort((a, b) => a.kpi_name.localeCompare(b.kpi_name));
  
  const limitedData = chartData.slice(0, MAX_CHART_DATA_POINTS);
  if (chartData.length > MAX_CHART_DATA_POINTS) {
    console.log(`Chart data limited to ${MAX_CHART_DATA_POINTS} points for performance. Total available: ${chartData.length}`);
  }
  
  console.log(`Returning ${limitedData.length} chart data points`);
  console.log('Sample chart data:', limitedData.slice(0, 3));
  
  return limitedData;
};

const MAX_CHART_DATA_POINTS = 500;

export const useKPIData = (filters: DashboardFilters, hasUploadedData: boolean = false) => {
  const [version, setVersion] = useState(0);

  const rawData = useMemo(() => {
    if (!hasUploadedData) return [];
    try {
      const storedData = localStorage.getItem('uploadedKPIData');
      if (!storedData) return [];
      const data = JSON.parse(storedData);
      if (Array.isArray(data) && data.length > 50000) {
        console.log(`Large dataset detected: ${data.length.toLocaleString()} records. Optimizing for performance...`);
      }
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error('Error loading data:', error);
      return [];
    }
  }, [hasUploadedData, version]);

  const filterOptions = useMemo((): FilterOptions => {
    if (!rawData.length) return mockFilterOptions;
    const cols = inferColumns(rawData);
    const kpi_names = extractUniqueValues(rawData, cols.kpiName);
    const clusters = extractUniqueValues(rawData, cols.cluster);
    const nps_location_level2s = extractUniqueValues(rawData, cols.location);
    const providers = extractUniqueValues(rawData, cols.provider);
    const technologies = extractUniqueValues(rawData, cols.technology);
    const scopes = extractUniqueValues(rawData, cols.scope);
    const table_names = extractUniqueValues(rawData, cols.tableName);
    const time_periods = [...new Set(rawData.map(item => extractTimePeriod(item, cols)).filter(p => p !== 'Unknown Period'))].sort();

    return { kpi_names, clusters, nps_location_level2s, time_periods, providers, technologies, scopes, table_names };
  }, [rawData]);

  const chartData = useMemo(() => {
    if (!rawData.length) return mockChartData;
    return processChartData(rawData, filters);
  }, [rawData, filters]);

  const [isLoading, setIsLoading] = useState(false);
  const refetch = () => {
    setIsLoading(true);
    // bump version to re-read localStorage synchronously in this tab
    setVersion(v => v + 1);
    setTimeout(() => setIsLoading(false), 100);
  };

  return { filterOptions, chartData, isLoading, refetch };
};
