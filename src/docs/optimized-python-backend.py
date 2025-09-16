"""
Optimized Python Backend for Large KPI File Processing
Handles 70,000+ line files efficiently with proper data structures
"""

from fastapi import FastAPI, File, UploadFile, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import numpy as np
from typing import List, Optional, Dict, Any
import io
import re
from pathlib import Path
import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Optimized KPI Dashboard API", version="2.0")

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8080", "https://yourdomain.com"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global data storage - In production, use Redis or a database
class DataStore:
    def __init__(self):
        self.raw_data: pd.DataFrame = pd.DataFrame()
        self.processed_data: pd.DataFrame = pd.DataFrame()
        self.filter_options: Dict[str, List[str]] = {}
    
    def clear(self):
        self.raw_data = pd.DataFrame()
        self.processed_data = pd.DataFrame()
        self.filter_options = {}

# Global store instance
data_store = DataStore()

# Thread pool for CPU-intensive tasks
executor = ThreadPoolExecutor(max_workers=4)

def extract_time_period(file_path: str) -> str:
    """Extract time period from file path efficiently"""
    if not file_path or pd.isna(file_path):
        return "Unknown Period"
    
    # Pre-compiled regex for better performance
    pattern = re.compile(r'(\w+)_Round(\d+)')
    match = pattern.search(str(file_path))
    
    if match:
        month, round_num = match.groups()
        return f"{month} Round {round_num}"
    
    # Fallback: split and clean
    parts = str(file_path).split('/')
    if len(parts) >= 2:
        return parts[1].replace('_', ' ')
    
    return "Unknown Period"

def process_chunk(chunk: pd.DataFrame) -> pd.DataFrame:
    """Process a data chunk efficiently"""
    # Vectorized time period extraction
    chunk['time_period'] = chunk['file_paths'].apply(extract_time_period)
    
    # Convert kpi_value to numeric, handling errors
    chunk['kpi_value'] = pd.to_numeric(chunk['kpi_value'], errors='coerce')
    
    # Remove rows with null values in critical columns
    chunk = chunk.dropna(subset=['provider', 'kpi_name', 'kpi_value'])
    
    return chunk

def aggregate_data_efficiently(df: pd.DataFrame) -> pd.DataFrame:
    """Efficiently aggregate large datasets using pandas optimizations"""
    logger.info(f"Starting aggregation of {len(df)} records")
    
    # Group by all dimensions and calculate mean
    aggregated = (df.groupby([
        'provider', 'kpi_name', 'time_period', 
        'cluster', 'nps_location_level2'
    ], as_index=False)['kpi_value']
    .agg(['mean', 'count', 'std']))
    
    # Flatten column names
    aggregated.columns = ['avg_kpi_value', 'record_count', 'std_kpi_value']
    aggregated = aggregated.reset_index()
    
    # Round for cleaner output
    aggregated['avg_kpi_value'] = aggregated['avg_kpi_value'].round(2)
    
    logger.info(f"Aggregation complete: {len(aggregated)} groups created")
    return aggregated

def transform_for_visualization(df: pd.DataFrame, 
                              selected_kpis: Optional[List[str]] = None,
                              selected_clusters: Optional[List[str]] = None,
                              selected_locations: Optional[List[str]] = None) -> List[Dict[str, Any]]:
    """Transform aggregated data for frontend visualization"""
    
    # Apply filters efficiently
    filtered_df = df.copy()
    
    if selected_kpis:
        filtered_df = filtered_df[filtered_df['kpi_name'].isin(selected_kpis)]
    if selected_clusters:
        filtered_df = filtered_df[filtered_df['cluster'].isin(selected_clusters)]
    if selected_locations:
        filtered_df = filtered_df[filtered_df['nps_location_level2'].isin(selected_locations)]
    
    if filtered_df.empty:
        return []
    
    # Group by KPI and get provider comparisons
    result = []
    unique_kpis = filtered_df['kpi_name'].unique()
    
    for kpi in unique_kpis:
        kpi_data = filtered_df[filtered_df['kpi_name'] == kpi]
        
        # Get provider averages across all dimensions
        provider_averages = kpi_data.groupby('provider')['avg_kpi_value'].mean()
        
        if len(provider_averages) >= 2:
            providers = provider_averages.index.tolist()
            primary_provider = providers[0]
            secondary_provider = providers[1]
            
            result.append({
                "kpi_name": kpi,
                "primary_provider_value": round(provider_averages[primary_provider], 1),
                "secondary_provider_value": round(provider_averages[secondary_provider], 1),
                "primary_provider_name": primary_provider,
                "secondary_provider_name": secondary_provider
            })
    
    return result

@app.post("/api/upload-files")
async def upload_and_process_files(files: List[UploadFile] = File(...)):
    """Upload and process multiple Excel files efficiently"""
    
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    
    logger.info(f"Processing {len(files)} files")
    data_store.clear()
    
    try:
        all_dataframes = []
        
        # Process files in parallel
        async def process_single_file(file: UploadFile) -> pd.DataFrame:
            content = await file.read()
            
            # Use thread pool for CPU-intensive Excel reading
            loop = asyncio.get_event_loop()
            df = await loop.run_in_executor(
                executor, 
                lambda: pd.read_excel(
                    io.BytesIO(content), 
                    engine='openpyxl',
                    dtype={
                        'kpi_value': 'float64',
                        'provider': 'category',
                        'kpi_name': 'category',
                        'cluster': 'category',
                        'nps_location_level2': 'category'
                    }
                )
            )
            
            # Process the chunk
            return await loop.run_in_executor(executor, process_chunk, df)
        
        # Process all files concurrently
        tasks = [process_single_file(file) for file in files]
        processed_dataframes = await asyncio.gather(*tasks)
        
        # Combine all dataframes efficiently
        if processed_dataframes:
            combined_df = pd.concat(processed_dataframes, ignore_index=True)
            data_store.raw_data = combined_df
            
            # Aggregate data in thread pool
            loop = asyncio.get_event_loop()
            data_store.processed_data = await loop.run_in_executor(
                executor, aggregate_data_efficiently, combined_df
            )
            
            # Update filter options
            data_store.filter_options = {
                "kpi_names": sorted(combined_df['kpi_name'].unique().tolist()),
                "clusters": sorted(combined_df['cluster'].unique().tolist()),
                "nps_location_level2s": sorted(combined_df['nps_location_level2'].unique().tolist())
            }
            
            return {
                "success": True,
                "message": f"Successfully processed {len(files)} files with {len(combined_df)} total records",
                "total_records": len(combined_df),
                "aggregated_groups": len(data_store.processed_data),
                "filter_options": data_store.filter_options
            }
        else:
            raise HTTPException(status_code=400, detail="No valid data found in uploaded files")
            
    except Exception as e:
        logger.error(f"Error processing files: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Processing error: {str(e)}")

@app.get("/api/filter-options")
async def get_filter_options():
    """Get available filter options"""
    if data_store.raw_data.empty:
        return {
            "data": {
                "kpi_names": [],
                "clusters": [],
                "nps_location_level2s": []
            },
            "success": True
        }
    
    return {
        "data": data_store.filter_options,
        "success": True
    }

@app.get("/api/dashboard-data")
async def get_dashboard_data(
    kpi_names: Optional[str] = Query(None),
    clusters: Optional[str] = Query(None),
    nps_location_level2s: Optional[str] = Query(None)
):
    """Get filtered and processed dashboard data"""
    
    if data_store.processed_data.empty:
        return {"data": [], "success": True, "message": "No data available. Please upload files first."}
    
    try:
        # Parse query parameters
        selected_kpis = [k.strip() for k in kpi_names.split(',')] if kpi_names else None
        selected_clusters = [c.strip() for c in clusters.split(',')] if clusters else None
        selected_locations = [l.strip() for l in nps_location_level2s.split(',')] if nps_location_level2s else None
        
        # Transform data in thread pool
        loop = asyncio.get_event_loop()
        chart_data = await loop.run_in_executor(
            executor,
            transform_for_visualization,
            data_store.processed_data,
            selected_kpis,
            selected_clusters,
            selected_locations
        )
        
        return {
            "data": chart_data,
            "success": True
        }
        
    except Exception as e:
        logger.error(f"Error retrieving dashboard data: {str(e)}")
        return {
            "data": [],
            "success": False,
            "message": str(e)
        }

@app.get("/api/data-summary")
async def get_data_summary():
    """Get summary statistics of loaded data"""
    if data_store.raw_data.empty:
        return {"data": None, "success": False, "message": "No data loaded"}
    
    raw_df = data_store.raw_data
    processed_df = data_store.processed_data
    
    return {
        "data": {
            "total_raw_records": len(raw_df),
            "total_aggregated_groups": len(processed_df),
            "unique_providers": raw_df['provider'].nunique(),
            "unique_kpis": raw_df['kpi_name'].nunique(),
            "unique_clusters": raw_df['cluster'].nunique(),
            "unique_locations": raw_df['nps_location_level2'].nunique(),
            "memory_usage_mb": raw_df.memory_usage(deep=True).sum() / 1024 / 1024,
            "kpi_value_stats": {
                "min": float(raw_df['kpi_value'].min()),
                "max": float(raw_df['kpi_value'].max()),
                "mean": float(raw_df['kpi_value'].mean()),
                "std": float(raw_df['kpi_value'].std())
            }
        },
        "success": True
    }

@app.delete("/api/clear-data")
async def clear_data():
    """Clear all loaded data"""
    data_store.clear()
    return {"success": True, "message": "All data cleared"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "optimized-python-backend:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        workers=1  # Important: use 1 worker to maintain data state
    )