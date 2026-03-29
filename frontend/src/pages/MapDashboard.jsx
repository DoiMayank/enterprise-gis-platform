import React, { useState, useEffect, useContext, useRef } from 'react';
import { MapContainer, TileLayer, FeatureGroup, GeoJSON, useMap, LayersControl } from 'react-leaflet';
import { EditControl } from 'react-leaflet-draw';
import { AuthContext } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import axios from 'axios';
import shp from 'shpjs';
import * as turf from '@turf/turf';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';

import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
import { API_BASE_URL } from '../config';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

const API_URL = `${API_BASE_URL}/api/map`;

const ChangeView = ({ center, zoom }) => {
    const map = useMap();
    if (center) map.flyTo(center, zoom);
    return null;
};

export default function MapDashboard() {
    const { user, logout } = useContext(AuthContext);
    const [geometries, setGeometries] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [mapCenter, setMapCenter] = useState([51.505, -0.09]);
    const [toast, setToast] = useState(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [showProfile, setShowProfile] = useState(false);
    const [exportMode, setExportMode] = useState(false);
    const [layerStyles, setLayerStyles] = useState({});
    const featureGroupRef = useRef();

    const showToast = (msg, isError = false) => {
        setToast({ msg, isError });
        setTimeout(() => setToast(null), 4000);
    };

    useEffect(() => {
        fetchGeometries();
    }, []);

    const updateLayerStyle = (id, key, value) => {
        setLayerStyles(prev => ({
            ...prev,
            [id]: {
                ...prev[id],
                [key]: value
            }
        }));
    };

    const fetchGeometries = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(API_URL, {
                headers: { 'x-auth-token': token }
            });
            setGeometries(res.data);
        } catch (err) {
            console.error('Error fetching geometries:', err);
        }
    };

    const handleCreated = async (e) => {
        const { layer } = e;
        const geojson = layer.toGeoJSON();
        
        // Fix UI Duplication: Always remove local draw layer immediately
        if (featureGroupRef.current) featureGroupRef.current.removeLayer(layer);

        // Area Export Intercept Logic
        if (exportMode) {
            setExportMode(false);
            showToast('Calculating spatial intersection...');
            try {
                const intersectingIds = geometries.map(g => {
                    const feat = typeof g.geojson === 'string' ? JSON.parse(g.geojson) : g.geojson;
                    if (turf.booleanIntersects(geojson, feat)) return g.id;
                    return null;
                }).filter(id => id !== null);

                if (intersectingIds.length === 0) return showToast('No shapes found inside selection area.', true);
                
                const token = localStorage.getItem('token');
                window.open(`${API_URL}/export?token=${token}&ids=${intersectingIds.join(',')}`, '_blank');
                showToast(`Exported ${intersectingIds.length} intersected shapes!`);
            } catch (err) {
                console.error(err);
                showToast('Turf spatial calculation failed.', true);
            }
            return;
        }

        // Normal Database Sync
        try {
            const token = localStorage.getItem('token');
            await axios.post(API_URL, { geojson }, {
                headers: { 'x-auth-token': token }
            });
            fetchGeometries();
            showToast('Geometry synchronized with database.');
        } catch (err) {
            console.error('Error saving geometry:', err);
            showToast('Failed to save geometry on backend.', true);
        }
    };

    const handleDelete = async (id) => {
        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${API_URL}/${id}`, {
                headers: { 'x-auth-token': token }
            });
            showToast(`Deleted Feature ${id}`);
            fetchGeometries();
        } catch (err) {
            console.error(err);
            showToast('Error deleting feature', true);
        }
    };

    const handleSearchInput = async (e) => {
        const q = e.target.value;
        setSearchQuery(q);
        if (q.length > 2) {
            try {
                const res = await axios.get(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=5`);
                setSearchResults(res.data);
            } catch (err) {}
        } else {
            setSearchResults([]);
        }
    };

    const selectLocation = (lat, lon) => {
        setMapCenter([parseFloat(lat), parseFloat(lon)]);
        setSearchResults([]);
        setSearchQuery('');
    };

    const handleExportAll = () => {
        if (geometries.length === 0) return showToast('No geometries available for export.', true);
        showToast('Initializing Full Shapefile export from server...');
        const token = localStorage.getItem('token');
        window.open(`${API_URL}/export?token=${token}`, '_blank');
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            const buffer = await file.arrayBuffer();
            const geojsonFromZip = await shp(buffer);
            
            // Robust parsing for ZIPs containing multiple sub-shapefiles or complex collections
            const featureCollections = Array.isArray(geojsonFromZip) ? geojsonFromZip : [geojsonFromZip];
            let features = [];
            featureCollections.forEach(fc => {
                if (fc.type === 'FeatureCollection') features.push(...fc.features);
                else features.push(fc);
            });
            
            if (features.length === 0) throw new Error("No features extracted");
            
            const token = localStorage.getItem('token');
            for (const f of features) {
                await axios.post(API_URL, { geojson: f }, {
                    headers: { 'x-auth-token': token }
                });
            }
            showToast(`Shapefile imported: Processing ${features.length} features.`);
            fetchGeometries();
        } catch (err) {
            console.error('Error parsing shapefile:', err);
            showToast('Upload Error: Archive must contain uncorrupted .shp/.dbf/.shx components.', true);
        }
        // Reset file input
        e.target.value = null;
    };

    return (
        <div className="flex flex-col h-screen bg-slate-900 overflow-hidden font-sans">
            {/* Enterprise Header */}
            <header className="bg-slate-800 border-b border-slate-700 shadow-xl p-4 flex justify-between items-center z-50 w-full shrink-0">
                <div className="flex items-center space-x-3">
                    <svg className="h-8 w-8 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <h1 className="text-xl font-bold tracking-tight text-slate-100">Enterprise GIS</h1>
                </div>

                <div className="flex flex-1 justify-center px-6 relative">
                    <div className="w-full max-w-lg relative">
                        <input 
                            type="text" 
                            placeholder="Type to search geospatial index..." 
                            className="w-full px-4 py-2 bg-slate-700 border border-slate-600 text-slate-200 placeholder-slate-400 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition shadow-sm"
                            value={searchQuery}
                            onChange={handleSearchInput}
                        />
                        {searchResults.length > 0 && (
                            <ul className="absolute top-full left-0 w-full bg-slate-800 mt-1 rounded-md shadow-2xl border border-slate-700 max-h-60 overflow-y-auto z-50">
                                {searchResults.map((result, idx) => (
                                    <li 
                                        key={idx} 
                                        className="px-4 py-3 hover:bg-slate-700 cursor-pointer border-b border-slate-700 text-sm text-slate-200 transition last:border-0"
                                        onClick={() => selectLocation(result.lat, result.lon)}
                                    >
                                        {result.display_name}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <div className="flex items-center space-x-3">
                    <Link to="/asset-management" className="flex items-center space-x-2 bg-blue-600 border border-blue-600 text-white px-3 py-1.5 rounded-md hover:bg-blue-500 shadow-sm transition-colors text-sm font-medium mr-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                        <span>Manage Assets</span>
                    </Link>

                    {/* Selective Area Export Toggle Hook */}
                    <button 
                        onClick={() => setExportMode(!exportMode)} 
                        className={`flex items-center space-x-2 px-3 py-1.5 rounded-md shadow-sm transition-colors text-sm font-medium border ${exportMode ? 'bg-amber-600 border-amber-600 text-white animate-pulse' : 'bg-slate-700 border-slate-600 text-slate-200 hover:bg-slate-600'}`}
                        title="Draw a polygon bounds to selectively export underlying shapes"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5"></path></svg>
                        <span>{exportMode ? 'Draw Export Area' : 'Area Export Tool'}</span>
                    </button>

                    <label className="flex items-center space-x-2 bg-slate-700 border border-slate-600 text-slate-200 px-3 py-1.5 rounded-md hover:bg-slate-600 cursor-pointer shadow-sm transition-colors text-sm font-medium">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                        <span>Load ZIP</span>
                        <input type="file" accept=".zip" className="hidden" onChange={handleFileUpload} />
                    </label>

                    <button onClick={handleExportAll} className="flex items-center space-x-2 bg-emerald-600 border border-emerald-600 text-white px-3 py-1.5 rounded-md hover:bg-emerald-500 shadow-sm transition-colors text-sm font-medium">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                        <span>Export All</span>
                    </button>

                    <div className="h-6 w-px bg-slate-600 mx-1"></div>

                    {/* Pop-up Profile Menu */}
                    <div className="relative">
                        <button 
                            onClick={() => setShowProfile(!showProfile)}
                            className="flex bg-slate-700 h-9 w-9 rounded-full items-center justify-center text-slate-300 font-bold text-sm shadow-inner hover:bg-slate-600 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                            {user?.username ? user.username.charAt(0).toUpperCase() : 'U'}
                        </button>
                        
                        {showProfile && (
                            <div className="absolute right-0 mt-3 w-56 rounded-md shadow-2xl bg-white ring-1 ring-black ring-opacity-5 z-50 overflow-hidden transform transition-all">
                                <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                                    <p className="text-sm font-semibold text-slate-800">{user?.username || 'Executive Analyst'}</p>
                                    <p className="text-xs text-slate-500 truncate">{user?.email || 'analyst@enterprise.gis'}</p>
                                </div>
                                <div className="py-1">
                                    <a href="#" className="flex px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 transition">Account Settings</a>
                                    <a href="#" className="flex px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 transition">License Management</a>
                                </div>
                                <div className="border-t border-slate-100 py-1">
                                    <button onClick={logout} className="flex w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 font-medium transition">
                                        Sign Out Securely
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Application Layout */}
            <main className="flex-1 w-full flex flex-row relative z-0 overflow-hidden">
                
                {/* Collapsible Layer Manager Sidebar */}
                <div className={`transition-all duration-300 ease-in-out ${isSidebarOpen ? 'w-80' : 'w-0'} bg-white border-r border-slate-200 overflow-hidden flex flex-col z-20 shadow-[4px_0_24px_rgba(0,0,0,0.1)] relative`}>
                    <div className="p-5 bg-slate-50 border-b border-slate-200 shrink-0 w-80">
                        <h2 className="text-lg font-bold text-slate-800 flex items-center space-x-2">
                            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>
                            <span>Layer Manager</span>
                        </h2>
                        <p className="text-xs text-slate-500 mt-1">Manage Workspace Features</p>
                    </div>
                    <div className="flex-1 p-4 overflow-y-auto w-80">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Active Features</h3>
                        <ul className="space-y-3">
                            {geometries.map(g => (
                                <li key={g.id} className="flex flex-col bg-white p-3 rounded-lg border border-slate-200 shadow-sm hover:shadow-md transition">
                                    <div className="flex justify-between items-center overflow-hidden w-full mb-3">
                                        <div className="flex items-center space-x-3 overflow-hidden">
                                            <div className="w-3 h-3 rounded-full flex-shrink-0 shadow-inner" style={{ backgroundColor: layerStyles[g.id]?.color || '#2563eb' }}></div>
                                            <span className="text-sm font-medium text-slate-700 truncate">Spatial Feature #{g.id}</span>
                                        </div>
                                        <button 
                                            onClick={() => handleDelete(g.id)} 
                                            className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-md transition ml-2 flex-shrink-0"
                                            title="Delete Feature"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                        </button>
                                    </div>
                                    
                                    <div className="flex items-center justify-between space-x-3 bg-slate-50 px-3 py-2 rounded border border-slate-100">
                                        <input 
                                            type="color" 
                                            value={layerStyles[g.id]?.color || '#2563eb'} 
                                            onChange={(e) => updateLayerStyle(g.id, 'color', e.target.value)} 
                                            className="w-6 h-6 rounded cursor-pointer border-0 shadow-sm bg-transparent !p-0 outline-none"
                                            title="Layer Color"
                                        />
                                        <input 
                                            type="range" 
                                            min="0.1" 
                                            max="1" 
                                            step="0.05" 
                                            value={layerStyles[g.id]?.opacity ?? 0.7} 
                                            onChange={(e) => updateLayerStyle(g.id, 'opacity', parseFloat(e.target.value))} 
                                            className="flex-1 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                            title="Opacity"
                                        />
                                        <span className="text-xs text-slate-500 font-bold w-9 text-right tabular-nums">
                                            {Math.round((layerStyles[g.id]?.opacity ?? 0.7) * 100)}%
                                        </span>
                                    </div>
                                </li>
                            ))}
                            {geometries.length === 0 && (
                                <div className="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-lg">
                                    <svg className="mx-auto h-12 w-12 text-slate-300 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"></path></svg>
                                    <p className="text-sm text-slate-500">No active layers. Draw on the map or import a Shapefile.</p>
                                </div>
                            )}
                        </ul>
                    </div>
                </div>

                {/* Sidebar Toggle Button */}
                <button 
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    className="absolute top-[50%] left-0 transform -translate-y-1/2 z-30 bg-white border border-slate-300 shadow-md rounded-r-md p-1.5 hover:bg-slate-50 transition-colors opacity-90 hover:opacity-100"
                    style={{ marginLeft: isSidebarOpen ? '320px' : '0' }}
                    title={isSidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
                >
                    <svg className={`w-5 h-5 text-slate-600 transform transition-transform ${!isSidebarOpen && 'rotate-180'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path></svg>
                </button>

                {/* Map Area */}
                <div className="flex-1 relative z-0">
                    <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
                        <ChangeView center={mapCenter} zoom={13} />
                        
                        <LayersControl position="bottomleft">
                            <LayersControl.BaseLayer checked name="Carto Voyager (Sleek)">
                                <TileLayer
                                    attribution='&copy; <a href="https://carto.com/">Carto</a>'
                                    url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                                />
                            </LayersControl.BaseLayer>
                            <LayersControl.BaseLayer name="OpenStreetMap (Classic)">
                                <TileLayer
                                    attribution='&copy; <a href="https://osm.org/copyright">OpenStreetMap</a>'
                                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                />
                            </LayersControl.BaseLayer>
                            <LayersControl.BaseLayer name="ESRI Satellite">
                                <TileLayer
                                    attribution='&copy; ESRI'
                                    url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                                />
                            </LayersControl.BaseLayer>
                        </LayersControl>
                        
                        {geometries.map((geo, idx) => {
                            const lOpac = layerStyles[geo.id]?.opacity ?? 0.7;
                            const lCol = layerStyles[geo.id]?.color || '#2563eb';
                            return (
                                <GeoJSON 
                                    key={`geo-${geo.id || idx}-${lCol}-${lOpac}`} 
                                    data={geo.geojson} 
                                    style={{ color: lCol, weight: 3, opacity: lOpac, fillColor: lCol, fillOpacity: lOpac * 0.5 }} 
                                    eventHandlers={{
                                        click: (e) => {
                                            const map = e.target._map;
                                            if (map) {
                                                if (e.target.getBounds) {
                                                    map.fitBounds(e.target.getBounds());
                                                } else if (e.target.getLatLng) {
                                                    map.setView(e.target.getLatLng(), 15);
                                                }
                                            }
                                        }
                                    }}
                                />
                            );
                        })}

                        <FeatureGroup ref={featureGroupRef}>
                            <EditControl
                                position="topleft"
                                onCreated={handleCreated}
                                draw={{
                                    rectangle: true,
                                    polygon: true,
                                    circle: false,
                                    circlemarker: false,
                                    marker: true,
                                    polyline: true
                                }}
                                edit={{
                                    edit: false,
                                    remove: false
                                }}
                            />
                        </FeatureGroup>
                    </MapContainer>
                </div>
                
                {/* Toast Notification */}
                {toast && (
                    <div className={`absolute bottom-6 right-6 z-50 flex items-center p-4 space-x-3 w-80 max-w-sm rounded-lg shadow-2xl transform transition-all duration-300 ${toast.isError ? 'bg-red-50 text-red-800 border-l-4 border-red-500' : 'bg-emerald-50 text-emerald-800 border-l-4 border-emerald-500'}`}>
                        {toast.isError ? (
                            <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        ) : (
                            <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        )}
                        <div className="text-sm font-semibold">{toast.msg}</div>
                    </div>
                )}
            </main>
        </div>
    );
}
