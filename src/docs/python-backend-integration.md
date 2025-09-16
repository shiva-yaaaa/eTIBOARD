# Python Backend Integration Guide

This guide explains how to integrate your Python backend with the KPI Dashboard frontend.

## Required Dependencies

### Python Backend
```bash
pip install fastapi uvicorn pandas numpy python-multipart
```

### Frontend (Already included)
- React Query for API calls
- TypeScript for type safety
- Recharts for data visualization

## API Endpoints

### 1. Filter Options Endpoint

**GET** `/api/filter-options`

Returns available filter options for the dashboard.

**Response Format:**
```json
{
  "data": {
    "kpi_names": ["Customer Satisfaction Score", "Net Promoter Score", ...],
    "clusters": ["North", "South", "East", "West", "Central"],
    "nps_location_level2s": ["Region A", "Region B", ...]
  },
  "success": true
}
```

### 2. Dashboard Data Endpoint

**GET** `/api/dashboard-data?kpi_names=KPI1,KPI2&clusters=North,South&nps_location_level2s=RegionA`

Returns processed and aggregated KPI data for visualization.

**Query Parameters:**
- `kpi_names`: Comma-separated list of KPI names
- `clusters`: Comma-separated list of clusters  
- `nps_location_level2s`: Comma-separated list of NPS location level 2 values

**Response Format:**
```json
{
  "data": [
    {
      "kpi_name": "Customer Satisfaction Score",
      "primary_provider_value": 85.2,
      "secondary_provider_value": 78.9,
      "primary_provider_name": "Eli",
      "secondary_provider_name": "Sundeli"
    }
  ],
  "success": true
}
```

## Sample Python Backend Implementation

### FastAPI Backend Structure

```python
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import numpy as np
from typing import List, Optional
import re

app = FastAPI(title="KPI Dashboard API")

# CORS configuration for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8080", "https://yourdomain.com"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Data processing functions
def extract_time_period(file_path: str) -> str:
    """
    Extract time period from file path
    Example: 'NPS_Scope/September_Round2/Export_Application.xlsx' -> 'September Round 2'
    """
    # Extract month and round information
    pattern = r'(\w+)_Round(\d+)'
    match = re.search(pattern, file_path)
    
    if match:
        month = match.group(1)
        round_num = f"Round {match.group(2)}"
        return f"{month} {round_num}"
    
    # Fallback extraction
    parts = file_path.split('/')
    if len(parts) >= 2:
        return parts[1].replace('_', ' ')
    
    return "Unknown Period"

def process_csv_data(df: pd.DataFrame) -> pd.DataFrame:
    """
    Process raw CSV data according to requirements:
    1. Extract time_period from file_paths
    2. Group by provider, kpi_name, time_period, cluster, nps_location_level2
    3. Calculate average kpi_value
    """
    # Extract time period
    df['time_period'] = df['file_paths'].apply(extract_time_period)
    
    # Group and aggregate
    aggregated = df.groupby([
        'provider', 'kpi_name', 'time_period', 'cluster', 'nps_location_level2'
    ])['kpi_value'].mean().reset_index()
    
    aggregated.columns = [
        'provider', 'kpi_name', 'time_period', 'cluster', 
        'nps_location_level2', 'avg_kpi_value'
    ]
    
    return aggregated

def transform_for_frontend(df: pd.DataFrame) -> List[dict]:
    """
    Transform aggregated data for frontend consumption
    """
    # Get unique KPIs
    kpis = df['kpi_name'].unique()
    result = []
    
    for kpi in kpis:
        kpi_data = df[df['kpi_name'] == kpi]
        
        # Get providers (dynamically handle any two providers)
        providers = kpi_data['provider'].unique()
        
        if len(providers) >= 2:
            primary_provider = providers[0]  # Could be 'Eli' or any name
            secondary_provider = providers[1]  # Could be 'Sundeli' or any name
            
            primary_value = kpi_data[kpi_data['provider'] == primary_provider]['avg_kpi_value'].mean()
            secondary_value = kpi_data[kpi_data['provider'] == secondary_provider]['avg_kpi_value'].mean()
            
            result.append({
                "kpi_name": kpi,
                "primary_provider_value": round(primary_value, 1),
                "secondary_provider_value": round(secondary_value, 1),
                "primary_provider_name": primary_provider,
                "secondary_provider_name": secondary_provider
            })
    
    return result

# Global variable to store processed data (in production, use a database)
processed_data = None

@app.on_event("startup")
async def load_data():
    """Load and process CSV data on startup"""
    global processed_data
    
    # Load your CSV file
    try:
        df = pd.read_csv("path/to/your/data.csv")  # Update this path
        processed_data = process_csv_data(df)
        print(f"Loaded and processed {len(processed_data)} records")
    except Exception as e:
        print(f"Error loading data: {e}")
        # Create mock data for testing
        processed_data = create_mock_data()

def create_mock_data():
    """Create mock data for testing"""
    import random
    
    kpis = ['Customer Satisfaction Score', 'Net Promoter Score', 'First Call Resolution Rate']
    clusters = ['North', 'South', 'East', 'West']
    locations = ['Region A', 'Region B', 'Region C']
    providers = ['Eli', 'Sundeli']
    
    data = []
    for kpi in kpis:
        for cluster in clusters:
            for location in locations:
                for provider in providers:
                    data.append({
                        'provider': provider,
                        'kpi_name': kpi,
                        'time_period': 'September Round 1',
                        'cluster': cluster,
                        'nps_location_level2': location,
                        'avg_kpi_value': random.uniform(60, 95)
                    })
    
    return pd.DataFrame(data)

@app.get("/api/filter-options")
async def get_filter_options():
    """Return available filter options"""
    try:
        return {
            "data": {
                "kpi_names": sorted(processed_data['kpi_name'].unique().tolist()),
                "clusters": sorted(processed_data['cluster'].unique().tolist()),
                "nps_location_level2s": sorted(processed_data['nps_location_level2'].unique().tolist())
            },
            "success": True
        }
    except Exception as e:
        return {"data": None, "success": False, "message": str(e)}

@app.get("/api/dashboard-data")
async def get_dashboard_data(
    kpi_names: Optional[str] = Query(None),
    clusters: Optional[str] = Query(None),
    nps_location_level2s: Optional[str] = Query(None)
):
    """Return filtered dashboard data"""
    try:
        filtered_data = processed_data.copy()
        
        # Apply filters
        if kpi_names:
            kpi_list = [k.strip() for k in kpi_names.split(',')]
            filtered_data = filtered_data[filtered_data['kpi_name'].isin(kpi_list)]
        
        if clusters:
            cluster_list = [c.strip() for c in clusters.split(',')]
            filtered_data = filtered_data[filtered_data['cluster'].isin(cluster_list)]
        
        if nps_location_level2s:
            location_list = [l.strip() for l in nps_location_level2s.split(',')]
            filtered_data = filtered_data[filtered_data['nps_location_level2'].isin(location_list)]
        
        # Transform for frontend
        chart_data = transform_for_frontend(filtered_data)
        
        return {
            "data": chart_data,
            "success": True
        }
    except Exception as e:
        return {"data": [], "success": False, "message": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

### Running the Backend

```bash
# Save the above code as main.py
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## Frontend Integration

Update the API URL in `src/hooks/useKPIData.ts`:

```typescript
const [apiUrl] = useState('http://localhost:8000/api'); // Your Python backend URL
```

Then uncomment the actual API calls and comment out the mock implementations.

## Deployment Considerations

### Backend Deployment
- Use environment variables for configuration
- Implement proper error handling and logging
- Add authentication if required
- Consider using a proper database instead of in-memory processing
- Set up CORS properly for your frontend domain

### Frontend Integration
- Update API URLs for production
- Add error handling for network failures
- Implement loading states
- Add retry logic for failed requests

## Data Processing Pipeline

1. **Raw CSV Input** → File paths, provider names, KPI values, clusters, locations
2. **Time Period Extraction** → Parse month and round from file paths
3. **Aggregation** → Group by key dimensions and calculate averages
4. **Frontend Transformation** → Structure data for chart visualization
5. **API Response** → JSON format matching frontend TypeScript interfaces

This integration provides a complete full-stack solution for your KPI dashboard requirements.