import { useState, useEffect } from 'react';
import { DashboardHeader } from '@/components/DashboardHeader';
import { FilterPanel } from '@/components/FilterPanel';
import { KPIBarChart } from '@/components/KPIBarChart';
import { FileUploadChunked } from '@/components/FileUploadChunked';
import { useKPIData } from '@/hooks/useKPIData';
import { DashboardFilters } from '@/types/dashboard';

const Dashboard = () => {
  const [filters, setFilters] = useState<DashboardFilters>({
    selectedKPIs: [],
    selectedClusters: [],
    selectedLocations: [],
    selectedTimePeriods: [],
    selectedProviders: [],
    selectedTechnologies: [],
    selectedScopes: [],
    selectedTableNames: []
  });
  
  const [hasUploadedData, setHasUploadedData] = useState<boolean>(() => {
    try {
      return !!localStorage.getItem('uploadedKPIData');
    } catch {
      return false;
    }
  });

  // Fetch data from backend
  const { filterOptions, chartData, isLoading, refetch } = useKPIData(filters, hasUploadedData);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-6 py-8">
        <DashboardHeader 
          filters={filters}
          dataCount={chartData.length}
          isLoading={isLoading}
        />

        {/* File Upload Section */}
        <div className="mb-8">
          <FileUploadChunked 
            onUploadComplete={(data) => {
              setHasUploadedData(true);
              refetch();
            }}
          />
        </div>

        <div className="flex gap-8">
          {/* Filter Panel - Fixed width sidebar */}
          <div className="flex-shrink-0">
            <FilterPanel
              filters={filters}
              onFiltersChange={setFilters}
              filterOptions={filterOptions}
            />
          </div>

          {/* Main Content Area */}
          <div className="flex-1 min-w-0 space-y-8">
            {/* KPI Bar Chart */}
            <KPIBarChart
              data={chartData}
              isLoading={isLoading}
            />

            {/* Getting Started Information */}
            {!isLoading && chartData.length === 0 && !hasUploadedData && (
              <div className="mt-8 p-8 border-2 border-dashed border-border rounded-lg text-center">
                <div className="max-w-md mx-auto">
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    🚀 KPI Performance Comparison Dashboard
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    Upload Excel files with your KPI data to begin comprehensive provider analysis. 
                    This dashboard supports:
                  </p>
                  <div className="text-sm text-muted-foreground space-y-2">
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-medium">📊</span> 
                      <span>Primary vs Secondary Provider Comparisons</span>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-medium">📈</span> 
                      <span>Time-based Trend Analysis (Sept Round 1, Round 2, etc.)</span>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-medium">🎯</span> 
                      <span>KPI Grouping and Performance Metrics</span>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-medium">⚡</span> 
                      <span>Client-side processing for data privacy</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            
            {/* Data Status Information */}
            {hasUploadedData && chartData.length === 0 && !isLoading && (
              <div className="mt-8 p-6 bg-muted/20 rounded-lg border border-border">
                <div className="text-center">
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    📋 Data Processed Successfully
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    Your Excel files have been processed. Apply filters to view specific KPI comparisons.
                  </p>
                  <div className="text-sm text-muted-foreground">
                    💡 <strong>Tip:</strong> Use the filter panel to select KPIs, time periods, and providers for analysis
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* System Architecture Status */}
        <div className="mt-12 p-6 bg-muted/20 rounded-lg border border-border">
          <h3 className="text-lg font-semibold text-foreground mb-3">
            🛡️ Client-Side Processing Architecture
          </h3>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>
              <strong>Privacy-First Design:</strong> All data processing happens in your browser - your data never leaves your device
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div className="space-y-2">
                <h4 className="font-medium text-foreground">Data Processing Features:</h4>
                <ul className="list-disc list-inside space-y-1 ml-2">
                  <li>Excel file parsing with <code className="bg-muted px-1 rounded">XLSX</code> library</li>
                  <li>Multi-sheet support and data extraction</li>
                  <li>Automatic KPI detection and grouping</li>
                  <li>Time period alignment and analysis</li>
                  <li>Provider comparison calculations</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium text-foreground">Analysis Capabilities:</h4>
                <ul className="list-disc list-inside space-y-1 ml-2">
                  <li>Primary vs Secondary provider comparison</li>
                  <li>Time-based trend analysis</li>
                  <li>KPI performance metrics</li>
                  <li>Interactive filtering and visualization</li>
                  <li>Real-time data transformation</li>
                </ul>
              </div>
            </div>
            <p className="mt-3">
              <strong>Performance:</strong> Optimized for large Excel files while maintaining data privacy and security
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;