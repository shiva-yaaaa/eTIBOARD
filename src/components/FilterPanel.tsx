import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ChevronDown, ChevronUp, Filter, X } from 'lucide-react';
import { DashboardFilters, FilterOptions } from '@/types/dashboard';
import { cn } from '@/lib/utils';

interface FilterPanelProps {
  filterOptions: FilterOptions;
  filters: DashboardFilters;
  onFiltersChange: (filters: DashboardFilters) => void;
  isLoading?: boolean;
}

interface FilterSectionProps {
  title: string;
  options: string[];
  selected: string[];
  onSelectionChange: (selected: string[]) => void;
  isOpen: boolean;
  onToggle: () => void;
}

const FilterSection = ({ 
  title, 
  options, 
  selected, 
  onSelectionChange, 
  isOpen, 
  onToggle 
}: FilterSectionProps) => {
  const handleItemToggle = (item: string) => {
    const newSelected = selected.includes(item)
      ? selected.filter(s => s !== item)
      : [...selected, item];
    onSelectionChange(newSelected);
  };

  const handleSelectAll = () => {
    onSelectionChange(selected.length === options.length ? [] : options);
  };

  return (
    <div className="border-b border-border last:border-b-0">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors"
      >
        <span className="font-medium text-foreground">{title}</span>
        <div className="flex items-center gap-2">
          {selected.length > 0 && (
            <Badge variant="outline" className="text-xs">
              {selected.length}
            </Badge>
          )}
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>
      
      {isOpen && (
        <div className="px-4 pb-4">
          <div className="flex items-center justify-between mb-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSelectAll}
              className="text-xs h-7 px-2"
            >
              {selected.length === options.length ? 'Clear All' : 'Select All'}
            </Button>
            {selected.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSelectionChange([])}
                className="text-xs h-7 px-2"
              >
                <X className="h-3 w-3 mr-1" />
                Clear
              </Button>
            )}
          </div>
          
          <ScrollArea className="h-48">
            <div className="space-y-2">
              {options.map((option) => (
                <div key={option} className="flex items-center space-x-2">
                  <Checkbox
                    id={`${title}-${option}`}
                    checked={selected.includes(option)}
                    onCheckedChange={() => handleItemToggle(option)}
                    className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                  />
                  <label
                    htmlFor={`${title}-${option}`}
                    className="text-sm text-foreground cursor-pointer flex-1 hover:text-primary transition-colors"
                  >
                    {option}
                  </label>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
};

export const FilterPanel = ({ 
  filterOptions, 
  filters, 
  onFiltersChange, 
  isLoading 
}: FilterPanelProps) => {
  const [openSections, setOpenSections] = useState({
    kpis: true,
    clusters: false,
    locations: false,
    timePeriods: false,
    providers: false,
    technologies: false,
    scopes: false,
    tableNames: false
  });

  const toggleSection = (section: keyof typeof openSections) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const getTotalSelectedCount = () => {
    return filters.selectedKPIs.length + 
           filters.selectedClusters.length + 
           filters.selectedLocations.length +
           filters.selectedTimePeriods.length +
           filters.selectedProviders.length +
           filters.selectedTechnologies.length +
           filters.selectedScopes.length +
           filters.selectedTableNames.length;
  };

  const clearAllFilters = () => {
    onFiltersChange({
      selectedKPIs: [],
      selectedClusters: [],
      selectedLocations: [],
      selectedTimePeriods: [],
      selectedProviders: [],
      selectedTechnologies: [],
      selectedScopes: [],
      selectedTableNames: []
    });
  };

  if (isLoading) {
    return (
      <Card className="w-80 min-h-[400px] animate-pulse">
        <div className="p-4 space-y-4">
          <div className="h-6 bg-muted rounded w-32"></div>
          <div className="space-y-2">
            <div className="h-4 bg-muted rounded"></div>
            <div className="h-4 bg-muted rounded w-3/4"></div>
            <div className="h-4 bg-muted rounded w-1/2"></div>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="w-80 shadow-sm">
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-5 w-5 text-foreground" />
            <h2 className="text-lg font-semibold text-foreground">Filters</h2>
          </div>
          {getTotalSelectedCount() > 0 && (
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {getTotalSelectedCount()} selected
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="text-xs h-7 px-2"
              >
                Clear All
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="divide-y divide-border">
        <FilterSection
          title="KPI Names"
          options={filterOptions.kpi_names}
          selected={filters.selectedKPIs}
          onSelectionChange={(selected) => 
            onFiltersChange({ ...filters, selectedKPIs: selected })
          }
          isOpen={openSections.kpis}
          onToggle={() => toggleSection('kpis')}
        />
        
        <FilterSection
          title="Clusters"
          options={filterOptions.clusters}
          selected={filters.selectedClusters}
          onSelectionChange={(selected) => 
            onFiltersChange({ ...filters, selectedClusters: selected })
          }
          isOpen={openSections.clusters}
          onToggle={() => toggleSection('clusters')}
        />
        
        <FilterSection
          title="NPS Location Level 2"
          options={filterOptions.nps_location_level2s}
          selected={filters.selectedLocations}
          onSelectionChange={(selected) => 
            onFiltersChange({ ...filters, selectedLocations: selected })
          }
          isOpen={openSections.locations}
          onToggle={() => toggleSection('locations')}
        />
        
        <FilterSection
          title="Time Periods"
          options={filterOptions.time_periods}
          selected={filters.selectedTimePeriods}
          onSelectionChange={(selected) => 
            onFiltersChange({ ...filters, selectedTimePeriods: selected })
          }
          isOpen={openSections.timePeriods}
          onToggle={() => toggleSection('timePeriods')}
        />
        
        {filterOptions.providers.length > 0 && (
          <FilterSection
            title="Providers"
            options={filterOptions.providers}
            selected={filters.selectedProviders}
            onSelectionChange={(selected) => 
              onFiltersChange({ ...filters, selectedProviders: selected })
            }
            isOpen={openSections.providers}
            onToggle={() => toggleSection('providers')}
          />
        )}
        
        {filterOptions.technologies.length > 0 && (
          <FilterSection
            title="Technologies"
            options={filterOptions.technologies}
            selected={filters.selectedTechnologies}
            onSelectionChange={(selected) => 
              onFiltersChange({ ...filters, selectedTechnologies: selected })
            }
            isOpen={openSections.technologies}
            onToggle={() => toggleSection('technologies')}
          />
        )}
        
        {filterOptions.table_names.length > 0 && (
          <FilterSection
            title="Table Names"
            options={filterOptions.table_names}
            selected={filters.selectedTableNames}
            onSelectionChange={(selected) => 
              onFiltersChange({ ...filters, selectedTableNames: selected })
            }
            isOpen={openSections.tableNames}
            onToggle={() => toggleSection('tableNames')}
          />
        )}
        
        {filterOptions.scopes.length > 0 && (
          <FilterSection
            title="Scopes"
            options={filterOptions.scopes}
            selected={filters.selectedScopes}
            onSelectionChange={(selected) => 
              onFiltersChange({ ...filters, selectedScopes: selected })
            }
            isOpen={openSections.scopes}
            onToggle={() => toggleSection('scopes')}
          />
        )}
      </div>
    </Card>
  );
};