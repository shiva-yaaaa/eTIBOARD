// Dashboard data types matching the CSV schema requirements

export interface RawDataRow {
  file_paths: string;
  provider: string;
  kpi_name: string;
  kpi_value: number;
  cluster: string;
  nps_location_level2: string;
}

export interface ProcessedDataPoint {
  provider: string;
  kpi_name: string;
  kpi_value: number;
  time_period: string;
  cluster: string;
  nps_location_level2: string;
}

export interface AggregatedDataPoint {
  provider: string;
  kpi_name: string;
  avg_kpi_value: number;
  time_period: string;
  cluster: string;
  nps_location_level2: string;
}

export interface ChartDataPoint {
  kpi_name: string;
  primary_provider_value: number;
  secondary_provider_value: number;
  primary_provider_name: string;
  secondary_provider_name: string;
  time_period?: string;
}

export interface FilterOptions {
  kpi_names: string[];
  clusters: string[];
  nps_location_level2s: string[];
  time_periods: string[];
  providers: string[];
  technologies: string[];
  scopes: string[];
  table_names: string[];
}

export interface DashboardFilters {
  selectedKPIs: string[];
  selectedClusters: string[];
  selectedLocations: string[];
  selectedTimePeriods: string[];
  selectedProviders: string[];
  selectedTechnologies: string[];
  selectedScopes: string[];
  selectedTableNames: string[];
}

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
}