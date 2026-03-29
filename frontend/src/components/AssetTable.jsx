import React, { useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';

// Register AG Grid modules to prevent Error #272
ModuleRegistry.registerModules([AllCommunityModule]);
export default function AssetTable({ geometries, selectedId, onSelect }) {
    const rowData = useMemo(() => {
        return geometries.map(geo => {
            const data = geo.geojson;
            const props = data.properties || {};
            return {
                id: geo.id,
                type: data.geometry.type,
                name: props.name || `Asset ${geo.id}`,
                riskScore: props.riskScore != null ? props.riskScore : 'Untested',
                date: props.created_at || new Date().toLocaleDateString()
            };
        });
    }, [geometries]);

    const colDefs = [
        { field: 'id', headerName: 'ID', width: 90, sortable: true, filter: true },
        { field: 'name', headerName: 'Asset Name', flex: 1, sortable: true, filter: true },
        { field: 'type', headerName: 'Geometry', width: 120, sortable: true, filter: true },
        { field: 'riskScore', headerName: 'Risk Score', width: 120, sortable: true, filter: true },
        { field: 'date', headerName: 'Date Added', width: 140, sortable: true }
    ];

    const onRowClicked = (e) => {
        if (onSelect) onSelect(e.data.id);
    };

    const getRowStyle = params => {
        if (params.data.id === selectedId) {
            return { background: '#fef3c7' }; // amber-50
        }
    };

    return (
        <div className="ag-theme-alpine w-full h-full shadow-inner border-t border-slate-300">
            <AgGridReact
                rowData={rowData}
                columnDefs={colDefs}
                onRowClicked={onRowClicked}
                getRowStyle={getRowStyle}
                rowSelection="single"
                animateRows={true}
                pagination={true}
                paginationPageSize={10}
                defaultColDef={{ resizable: true }}
            />
        </div>
    );
}
