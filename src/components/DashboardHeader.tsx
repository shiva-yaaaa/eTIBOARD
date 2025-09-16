import { BarChart3, TrendingUp, Filter } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DashboardFilters } from '@/types/dashboard';

interface DashboardHeaderProps {
  filters: DashboardFilters;
  dataCount: number;
  isLoading?: boolean;
}

export const DashboardHeader = ({ filters, dataCount, isLoading }: DashboardHeaderProps) => {
  const getTotalFilters = () => {
    return filters.selectedKPIs.length + 
           filters.selectedClusters.length + 
           filters.selectedLocations.length;
  };

  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-8 w-8 text-foreground" />
          <h1 className="text-3xl font-bold text-foreground">KPI Performance Dashboard</h1>
        </div>
      </div>
      
      <p className="text-muted-foreground text-lg mb-6">
        Modern data visualization for provider performance comparison and analysis
      </p>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-muted rounded-lg">
              <TrendingUp className="h-5 w-5 text-foreground" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Active KPIs</p>
              <p className="text-2xl font-bold text-foreground">
                {isLoading ? '...' : dataCount}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-muted rounded-lg">
              <Filter className="h-5 w-5 text-foreground" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Active Filters</p>
              <p className="text-2xl font-bold text-foreground">
                {getTotalFilters()}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-muted rounded-lg">
              <BarChart3 className="h-5 w-5 text-foreground" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Status</p>
              <div className="flex items-center gap-2">
                <Badge 
                  variant={isLoading ? "secondary" : "default"}
                  className="text-xs"
                >
                  {isLoading ? 'Loading...' : 'Ready'}
                </Badge>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Active Filters Summary */}
      {getTotalFilters() > 0 && (
        <Card className="p-4 bg-muted/30">
          <div className="flex items-center gap-2 mb-2">
            <Filter className="h-4 w-4 text-foreground" />
            <span className="text-sm font-medium text-foreground">Active Filters:</span>
          </div>
          
          <div className="flex flex-wrap gap-2">
            {filters.selectedKPIs.map(kpi => (
              <Badge key={kpi} variant="default" className="text-xs">
                KPI: {kpi}
              </Badge>
            ))}
            {filters.selectedClusters.map(cluster => (
              <Badge key={cluster} variant="outline" className="text-xs">
                Cluster: {cluster}
              </Badge>
            ))}
            {filters.selectedLocations.map(location => (
              <Badge key={location} variant="outline" className="text-xs">
                Location: {location}
              </Badge>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};