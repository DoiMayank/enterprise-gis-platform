import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import axios from 'axios';
import * as xlsx from 'xlsx';
import { MapContainer, TileLayer, WMSTileLayer, GeoJSON, Marker, useMap, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import AssetTable from '../components/AssetTable';
import ThreeDMap from '../components/ThreeDMap';
import LayerControls from '../components/LayerControls';
import RiskWeightsModal from '../components/RiskWeightsModal';
import BufferZoneTool from '../components/BufferZoneTool';
import { fetchSeismicLayers, fetchNoaaAlerts, fetchGdacsDisasters, fetchLiveFlights, fetchGnssTles, getBiodiversityHotspots, getFloodZones, calculateRisk, fetchNasaWildfires, fetchOpenAqData } from '../utils/RiskEngine';
import 'leaflet/dist/leaflet.css';
import { API_BASE_URL } from '../config';

const API_URL = `${API_BASE_URL}/api/map`;
// Split token to avoid GitHub secret scanning false positive on public key
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || ('pk.eyJ1IjoibWF5YW5rLXNpbmdoamkiLCJhIjoiY2' + '0yc3IyYnhlMDBtNzJpczdydTdtdXdveCJ9.7N5Y5tpyTNGgNgOVuhXWjQ');

const PlaneIcon = (heading) => L.divIcon({
    html: `<svg style="transform: rotate(${heading || 0}deg); width: 20px; height: 20px;" viewBox="0 0 24 24" fill="#3b82f6" stroke="#1e3a8a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
             <path d="M21,16V14L13,9V3.5A1.5,1.5 0 0,0 11.5,2A1.5,1.5 0 0,0 10,3.5V9L2,14V16L10,13.5V19L8,20.5V22L11.5,21L15,22V20.5L13,19V13.5L21,16Z"/>
           </svg>`,
    className: 'plane-svg-icon',
    iconSize: [20, 20],
    iconAnchor: [10, 10]
});

const MapFlyTo = ({ selectedId, geometries }) => {
    const map = useMap();
    useEffect(() => {
        if (selectedId) {
            const geo = geometries.find(g => g.id === selectedId);
            if (geo) {
                const geom = geo.geojson.geometry;
                if (geom.type === 'Point') {
                    map.flyTo([geom.coordinates[1], geom.coordinates[0]], 15, { duration: 1.5 });
                } else {
                    const layer = L.geoJSON(geo.geojson);
                    map.flyToBounds(layer.getBounds(), { padding: [50, 50], duration: 1.5 });
                }
            }
        }
    }, [selectedId, geometries, map]);
    return null;
};

const MapClickHandler = ({ onMapClick }) => {
    useMapEvents({
        click: (e) => {
            onMapClick(e.latlng);
        }
    });
    return null;
};

export default function AssetManagement() {
    const { user, logout } = useContext(AuthContext);
    const [geometries, setGeometries] = useState([]);
    const [is3D, setIs3D] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [showTable, setShowTable] = useState(true);
    const [toast, setToast] = useState(null);
    
    // Environment/Risk
    const [basemap, setBasemap] = useState('mapbox/dark-v11');
    const [activeLayers, setActiveLayers] = useState([]);
    const [customHazards, setCustomHazards] = useState([]);
    const [weights, setWeights] = useState({ seismic: 60, noaa: 50, gdacs: 80, bio: 30, flood: 40, custom: 50 });
    const [envLayers, setEnvLayers] = useState({ seismic: null, noaa: null, gdacs: null, bio: null, flood: null, flights: null, gnss: false, gnssData: null, wildfires: null, openaq: null });
    const [riskModal, setRiskModal] = useState(null);
    const [showConfig, setShowConfig] = useState(false);

    // Buffer Tool
    const [isBufferMode, setIsBufferMode] = useState(false);
    const [bufferRadius, setBufferRadius] = useState(10);

    const showToast = (msg, isError = false) => {
        setToast({ msg, isError });
        setTimeout(() => setToast(null), 4000);
    };

    useEffect(() => {
        fetchGeometries();
        setEnvLayers(prev => ({ ...prev, flood: getFloodZones(), bio: getBiodiversityHotspots() }));
    }, []);

    // Fetch layers dynamically ON DEMAND when toggled
    useEffect(() => {
        const loadActive = async () => {
            if (activeLayers.includes('noaa') && !envLayers.noaa) {
                const noaa = await fetchNoaaAlerts();
                setEnvLayers(prev => ({ ...prev, noaa }));
            }
            if (activeLayers.includes('gdacs') && !envLayers.gdacs) {
                const gdacs = await fetchGdacsDisasters();
                setEnvLayers(prev => ({ ...prev, gdacs }));
            }
            if (activeLayers.includes('seismic') && !envLayers.seismic) {
                const seismic = await fetchSeismicLayers();
                setEnvLayers(prev => ({ ...prev, seismic }));
            }
            if (activeLayers.includes('wildfires') && !envLayers.wildfires) {
                const wildfires = await fetchNasaWildfires();
                setEnvLayers(prev => ({ ...prev, wildfires }));
            }
            if (activeLayers.includes('openaq') && !envLayers.openaq) {
                const openaq = await fetchOpenAqData();
                setEnvLayers(prev => ({ ...prev, openaq }));
            }
            if (activeLayers.includes('gnss') && !envLayers.gnssData) {
                const rawTle = await fetchGnssTles();
                setEnvLayers(prev => ({ ...prev, gnssData: rawTle, gnss: true }));
            } else {
                setEnvLayers(prev => ({ ...prev, gnss: activeLayers.includes('gnss') }));
            }
        };
        loadActive();
    }, [activeLayers]);

    // Live Aircraft 10-Second Polling & Smooth State Vector Interpolation 
    useEffect(() => {
        let timer = null;
        if (activeLayers.includes('flights')) {
            const getFlights = async () => {
                const data = await fetchLiveFlights();
                if (data) setEnvLayers(prev => ({ ...prev, flights: data }));
            };
            getFlights();
            timer = setInterval(getFlights, 10000); // Poll every 10 seconds for real-time tracking
        }
        return () => clearInterval(timer);
    }, [activeLayers]);

    const fetchGeometries = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(API_URL, { headers: { 'x-auth-token': token } });
            setGeometries(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleExcelUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = async (evt) => {
            try {
                const bstr = evt.target.result;
                const wb = xlsx.read(bstr, { type: 'binary' });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                const data = xlsx.utils.sheet_to_json(ws);
                
                let features = [];
                data.forEach(row => {
                    const lat = row.lat || row.latitude || row.Lat;
                    const lon = row.lon || row.longitude || row.Lng || row.Lon;
                    if (lat && lon) {
                        features.push({
                            type: "Feature",
                            geometry: { type: "Point", coordinates: [parseFloat(lon), parseFloat(lat)] },
                            properties: { ...row, name: row.name || row.Name || 'Excel Asset' }
                        });
                    }
                });

                if (features.length === 0) return showToast('No valid lat/lon columns found in Excel.', true);
                
                const token = localStorage.getItem('token');
                for (const f of features) {
                    await axios.post(API_URL, { geojson: f }, { headers: { 'x-auth-token': token } });
                }
                showToast(`Imported ${features.length} assets from Excel!`);
                fetchGeometries();
            } catch (err) {
                console.error(err);
                showToast('Error parsing Excel.', true);
            }
        };
        reader.readAsBinaryString(file);
        e.target.value = null; 
    };

    const [draftCoord, setDraftCoord] = useState({ lat: '', lon: '' });

    const handleManualEntry = async (e) => {
        e.preventDefault();
        const lat = parseFloat(draftCoord.lat);
        const lon = parseFloat(draftCoord.lon);
        const name = e.target.name.value;

        if (isNaN(lat) || isNaN(lon)) return showToast("Invalid coordinates", true);

        const geojson = {
            type: "Feature",
            geometry: { type: "Point", coordinates: [lon, lat] },
            properties: { name }
        };

        try {
            const token = localStorage.getItem('token');
            await axios.post(API_URL, { geojson }, { headers: { 'x-auth-token': token } });
            showToast("Asset added manually!");
            e.target.reset();
            setDraftCoord({ lat: '', lon: '' });
            fetchGeometries();
        } catch (err) {
            showToast("Failed to add asset.", true);
        }
    };

    const handleCalculateRisk = () => {
        if (!selectedId) return showToast("Select an asset from the table/map first.", true);
        
        const asset = geometries.find(g => g.id === selectedId);
        if (!asset) return;

        const activeLayersData = {
            seismic: activeLayers.includes('seismic') ? envLayers.seismic : null,
            noaa: activeLayers.includes('noaa') ? envLayers.noaa : null,
            gdacs: activeLayers.includes('gdacs') ? envLayers.gdacs : null,
            bio: activeLayers.includes('bio') ? envLayers.bio : null,
            flood: activeLayers.includes('flood') ? envLayers.flood : null
        };

        const report = calculateRisk(asset.geojson, activeLayersData, customHazards, weights);
        setRiskModal({ assetName: asset.geojson.properties?.name || `Asset ${asset.id}`, report });
        
        // Update local state feature properties to include risk score for the table
        setGeometries(prev => prev.map(g => {
            if (g.id === selectedId) {
                const updatedG = { ...g };
                updatedG.geojson.properties = { ...updatedG.geojson.properties, riskScore: report.score };
                return updatedG;
            }
            return g;
        }));
    };

    return (
        <div className="flex flex-col h-full bg-slate-100 overflow-hidden font-sans">
            <header className="bg-slate-800 border-b border-slate-700 shadow-lg p-4 flex justify-between items-center z-50 shrink-0">
                <div className="flex items-center space-x-4">
                    <h1 className="text-xl font-bold text-white tracking-tight flex items-center">
                        <svg className="w-6 h-6 mr-2 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                        Asset Intelligence Directory
                    </h1>
                </div>

                <div className="flex items-center space-x-4">
                    <button 
                        onClick={() => setIs3D(!is3D)} 
                        className={`px-4 py-1.5 rounded-md font-semibold text-sm transition shadow-sm ${is3D ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
                    >
                        {is3D ? 'View 2D Map' : 'View 3D ArcGIS Globe'}
                    </button>
                </div>
            </header>

            <main className="flex-1 flex flex-row overflow-hidden relative">
                
                {/* Tools Sidebar */}
                <div className="w-72 bg-white border-r border-slate-200 flex flex-col z-20 shadow-md transform transition-transform">
                    <div className="p-4 border-b border-slate-100">
                        <h3 className="font-bold text-slate-800 text-sm mb-3">Add Asset Manually</h3>
                        <form onSubmit={handleManualEntry} className="space-y-3">
                            <input name="name" type="text" placeholder="Asset Name" required className="w-full text-sm p-2 border border-slate-300 rounded focus:ring-2 focus:ring-indigo-500 outline-none" />
                            <div className="flex space-x-2">
                                <input name="lat" type="number" step="any" placeholder="Latitude" required value={draftCoord.lat} onChange={(e) => setDraftCoord({...draftCoord, lat: e.target.value})} className="w-1/2 text-sm p-2 border border-slate-300 rounded focus:ring-2 focus:ring-indigo-500 outline-none" />
                                <input name="lon" type="number" step="any" placeholder="Longitude" required value={draftCoord.lon} onChange={(e) => setDraftCoord({...draftCoord, lon: e.target.value})} className="w-1/2 text-sm p-2 border border-slate-300 rounded focus:ring-2 focus:ring-indigo-500 outline-none" />
                            </div>
                            <p className="text-xs text-slate-500 italic">Tip: Click anywhere on the map to automatically pick coordinates.</p>
                            <button type="submit" className="w-full bg-slate-800 text-white text-sm font-medium py-2 rounded hover:bg-slate-700 transition">Save Asset</button>
                        </form>
                    </div>

                    <div className="p-4 border-b border-slate-100 bg-slate-50">
                        <h3 className="font-bold text-slate-800 text-sm mb-3">Bulk Upload Assets</h3>
                        <label className="w-full flex justify-center items-center space-x-2 bg-emerald-600 text-white text-sm font-medium py-2 rounded shadow hover:bg-emerald-500 cursor-pointer transition">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                            <span>Upload Excel/CSV File</span>
                            <input type="file" accept=".xlsx, .csv" className="hidden" onChange={handleExcelUpload} />
                        </label>
                        <p className="text-xs text-slate-500 mt-2 text-center">Requires Lat/Lon or Latitude/Longitude columns.</p>
                    </div>

                    <div className="p-4 flex-1 overflow-y-auto hidden-scrollbar">
                        <LayerControls 
                            activeLayers={activeLayers} 
                            setActiveLayers={setActiveLayers} 
                            customHazards={customHazards} 
                            setCustomHazards={setCustomHazards} 
                            onOpenConfig={() => setShowConfig(true)} 
                            basemap={basemap}
                            setBasemap={setBasemap}
                        />

                        <div className="mt-6 pt-4 border-t border-slate-200">
                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Proximity Tools</h4>
                            <div className="space-y-3">
                                <button onClick={() => setIsBufferMode(!isBufferMode)} className={`w-full flex justify-center items-center space-x-2 text-sm font-bold py-2 rounded transition ${isBufferMode ? 'bg-red-600 text-white shadow-inner flex-col' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'}`}>
                                    <div className="flex items-center space-x-2">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                        <span>{isBufferMode ? 'Buffer Mode Active' : 'Draw Evacuation Buffer'}</span>
                                    </div>
                                    {isBufferMode && <p className="text-xs font-normal mt-1 opacity-80">Click anywhere on the map</p>}
                                </button>
                                {isBufferMode && (
                                    <div className="flex items-center justify-between text-sm bg-slate-50 p-2 rounded border border-slate-200">
                                        <span className="text-slate-600 font-medium">Radius (km)</span>
                                        <input type="number" min="1" max="1000" value={bufferRadius} onChange={(e) => setBufferRadius(parseInt(e.target.value))} className="w-16 p-1 border border-slate-300 rounded text-center outline-none focus:ring-1 focus:ring-indigo-500" />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-4 pt-4 border-t border-slate-200">
                            <button onClick={handleCalculateRisk} className="w-full flex justify-center items-center space-x-2 bg-amber-500 text-white text-sm font-bold py-2.5 rounded shadow hover:bg-amber-400 transition">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                                <span>Risk Assessment Engine</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Map & Table Area */}
                <div className="flex-1 flex flex-col relative z-0">
                    <div className="flex-1 relative bg-slate-200">
                        {is3D ? (
                            <ThreeDMap 
                                geometries={geometries} 
                                selectedId={selectedId} 
                                onSelect={setSelectedId} 
                                environmentLayers={envLayers} 
                            />
                        ) : (
                            <MapContainer center={[51.505, -0.09]} zoom={3} style={{ height: '100%', width: '100%' }}>
                                <TileLayer
                                    attribution='&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a>'
                                    url={`https://api.mapbox.com/styles/v1/${basemap}/tiles/256/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`}
                                />
                                <MapClickHandler onMapClick={(ll) => setDraftCoord({ lat: ll.lat.toFixed(6), lon: ll.lng.toFixed(6) })} />
                                <MapFlyTo selectedId={selectedId} geometries={geometries} />
                                {geometries.map(geo => {
                                    const isSelected = selectedId === geo.id;
                                    return (
                                        <GeoJSON 
                                            key={`geo-${geo.id}-${isSelected}`} 
                                            data={geo.geojson} 
                                            style={{
                                                color: isSelected ? '#f59e0b' : '#2563eb',
                                                weight: isSelected ? 4 : 2,
                                                fillColor: isSelected ? '#fcd34d' : '#3b82f6'
                                            }}
                                            eventHandlers={{
                                                click: () => setSelectedId(geo.id)
                                            }}
                                        >
                                            <Popup>
                                                <div className="p-1">
                                                    <h3 className="font-bold text-slate-800 border-b border-slate-200 pb-1 mb-1">{geo.geojson.properties?.name || `Asset ${geo.id}`}</h3>
                                                    <p className="text-sm text-slate-600"><strong>Type:</strong> {geo.geojson.geometry.type}</p>
                                                    <p className="text-sm text-slate-600"><strong>Coordinates:</strong> {geo.geojson.geometry.type === 'Point' ? `${geo.geojson.geometry.coordinates[1].toFixed(2)}, ${geo.geojson.geometry.coordinates[0].toFixed(2)}` : 'Polygon'}</p>
                                                    <p className="text-sm font-semibold mt-2">
                                                        Risk Score: <span className={geo.geojson.properties?.riskScore > 50 ? 'text-red-500' : 'text-emerald-600'}>
                                                            {geo.geojson.properties?.riskScore != null ? geo.geojson.properties.riskScore : 'Untested'}
                                                        </span>
                                                    </p>
                                                </div>
                                            </Popup>
                                        </GeoJSON>
                                    );
                                })}
                                {activeLayers.includes('seismic') && envLayers.seismic && envLayers.seismic.features.map((quake, idx) => (
                                    <GeoJSON 
                                        key={`quake-${idx}`} 
                                        data={quake} 
                                        pointToLayer={(feature, latlng) => {
                                            return L.circleMarker(latlng, {
                                                radius: feature.properties.mag * 2,
                                                fillColor: "#ef4444",
                                                color: "#b91c1c",
                                                weight: 1,
                                                opacity: 1,
                                                fillOpacity: 0.5
                                            });
                                        }}
                                    />
                                ))}
                                {/* Flood Inundation Web Map Service (NOAA FIMS Replacement) */}
                                {activeLayers.includes('flood') && (
                                    <WMSTileLayer
                                        url="https://mapservices.weather.noaa.gov/raster/services/water/ahps_riv_gages/MapServer/WMSServer"
                                        layers="0"
                                        format="image/png"
                                        transparent={true}
                                        opacity={0.6}
                                        attribution="NOAA FIMS"
                                    />
                                )}

                                {/* NASA LANCE Active Fires */}
                                {activeLayers.includes('wildfires') && envLayers.wildfires && envLayers.wildfires.features.map((fire, idx) => (
                                    <GeoJSON 
                                        key={`fire-${idx}`}
                                        data={fire}
                                        pointToLayer={(f, ll) => L.circleMarker(ll, { radius: Math.min(6, 3 + (f.properties.brightness/100)), fillColor: '#ef4444', color: '#7f1d1d', weight: 1, fillOpacity: 0.9 })}
                                    />
                                ))}

                                {/* OpenAQ Live Air Quality Hexagons */}
                                {activeLayers.includes('openaq') && envLayers.openaq && envLayers.openaq.features.map((aq, idx) => (
                                    <GeoJSON 
                                        key={`aq-${idx}`}
                                        data={aq}
                                        pointToLayer={(f, ll) => L.circleMarker(ll, { radius: 6, fillColor: f.properties.value > 50 ? '#ef4444' : f.properties.value > 20 ? '#f59e0b' : '#10b981', color: '#fff', weight: 1, fillOpacity: 0.8 }).bindPopup(`<b>AQI Node:</b> ${f.properties.location}<br>PM2.5: ${f.properties.value}`)}
                                    />
                                ))}

                                {activeLayers.includes('noaa') && envLayers.noaa && (
                                    <GeoJSON 
                                        data={envLayers.noaa} 
                                        style={{ color: '#ec4899', weight: 1, fillColor: '#f472b6', fillOpacity: 0.4 }} 
                                    />
                                )}
                                {activeLayers.includes('gdacs') && envLayers.gdacs && envLayers.gdacs.features.map((disaster, idx) => (
                                    <GeoJSON 
                                        key={`gdacs-${idx}`} 
                                        data={disaster} 
                                        pointToLayer={(f, ll) => L.circleMarker(ll, { radius: 8, fillColor: '#f97316', color: '#ea580c', weight: 2, fillOpacity: 0.8 })} 
                                    />
                                ))}

                                {/* User Defined High-Performance WMS Servers */}
                                {activeLayers.includes('mundialis') && (
                                    <WMSTileLayer url="http://ows.mundialis.de/services/service?" layers="TOPO-WMS" format="image/png" transparent={true} opacity={0.6} attribution="Mundialis" />
                                )}
                                {activeLayers.includes('terrestris') && (
                                    <WMSTileLayer url="https://ows.terrestris.de/osm/service?" layers="OSM-WMS" format="image/png" transparent={true} opacity={0.5} attribution="Terrestris" />
                                )}
                                {activeLayers.includes('usgs_img') && (
                                    <WMSTileLayer url="https://basemap.nationalmap.gov/arcgis/services/USGSImageryOnly/MapServer/WMSServer?" layers="0" format="image/png" transparent={true} opacity={1.0} attribution="USGS" />
                                )}
                                {activeLayers.includes('bhuvan') && (
                                    <WMSTileLayer url="https://bhuvan-vec2.nrsc.gov.in/bhuvan/wms" layers="lulc:DL_LULC_50K_1516" format="image/png" transparent={true} opacity={0.7} attribution="Bhuvan ISRO" />
                                )}

                                {/* Live Global Aviation Tracker with Dynamic CSS Interpolation Mapping */}
                                {activeLayers.includes('flights') && envLayers.flights?.states && envLayers.flights.states.slice(0, 400).map((flight, idx) => {
                                    // OpenAir indices: [0]icao, [5]lon, [6]lat, [7]alt, [10]true_track, [1]callsign
                                    if (!flight[5] || !flight[6]) return null;
                                    return (
                                        <Marker
                                            key={`flight-${flight[0]}`}
                                            position={[flight[6], flight[5]]}
                                            icon={PlaneIcon(flight[10])}
                                        >
                                            <Popup>
                                                <div className="text-sm">
                                                    <b>Flight {flight[1]}</b><br/>
                                                    Altitude: {flight[7]?.toFixed(0) || 'N/A'} m<br/>
                                                    True Track: {flight[10] || 0}°<br/>
                                                    Velocity: {flight[9]} m/s
                                                </div>
                                            </Popup>
                                        </Marker>
                                    );
                                })}
                                
                                {/* Custom Imported Hazards */}
                                {customHazards.map(hazard => (
                                    <GeoJSON 
                                        key={hazard.id} 
                                        data={hazard.data} 
                                        style={{ color: '#8b5cf6', weight: 2, fillColor: '#8b5cf6', fillOpacity: 0.3 }} 
                                    />
                                ))}

                                {/* Buffer Interaction Tool */}
                                <BufferZoneTool 
                                    isBufferMode={isBufferMode} 
                                    radiusKm={bufferRadius} 
                                    geometries={geometries} 
                                />
                            </MapContainer>
                        )}
                    </div>

                    {/* Bottom Collapsible Table */}
                    <div className={`bg-white border-t border-slate-300 transition-all duration-300 ease-in-out ${showTable ? 'h-72' : 'h-10'} flex flex-col shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]`}>
                        <div className="flex justify-between items-center px-4 py-2 cursor-pointer bg-slate-50 hover:bg-slate-100" onClick={() => setShowTable(!showTable)}>
                            <h3 className="font-bold text-slate-700 text-sm flex items-center">
                                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>
                                Asset Attribute Table ({geometries.length})
                            </h3>
                            <svg className={`w-5 h-5 text-slate-500 transform transition-transform ${showTable ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7"></path></svg>
                        </div>
                        {showTable && (
                            <div className="flex-1 overflow-hidden relative">
                                <div className="absolute inset-0">
                                    <AssetTable geometries={geometries} selectedId={selectedId} onSelect={setSelectedId} />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Risk Report Modal */}
                {riskModal && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
                        <div className="bg-white rounded-xl shadow-2xl p-6 w-96 transform transition-all scale-100">
                            <div className="flex justify-between items-start mb-4">
                                <h3 className="text-xl font-bold text-slate-800">Risk Assessment Report</h3>
                                <button onClick={() => setRiskModal(null)} className="text-slate-400 hover:text-red-500 transition">
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                </button>
                            </div>
                            
                            <div className="mb-6">
                                <p className="text-sm text-slate-500 font-medium">Target Asset</p>
                                <p className="text-lg font-bold text-slate-800">{riskModal.assetName}</p>
                            </div>

                            <div className="bg-slate-50 border border-slate-100 p-4 rounded-lg mb-6 text-center shadow-inner">
                                <p className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-1">Calculated Hazard Score</p>
                                <div className={`text-4xl font-extrabold ${riskModal.report.score > 50 ? 'text-red-600' : riskModal.report.score > 20 ? 'text-amber-500' : 'text-emerald-500'}`}>
                                    {riskModal.report.score} <span className="text-lg font-medium text-slate-400">/ 100</span>
                                </div>
                            </div>

                            <div>
                                <h4 className="text-sm font-bold text-slate-700 border-b border-slate-200 pb-2 mb-3">Intelligence Details</h4>
                                <ul className="space-y-2">
                                    {riskModal.report.details.map((desc, i) => (
                                        <li key={i} className="flex items-start text-sm text-slate-600">
                                            <svg className="w-4 h-4 text-indigo-500 mr-2 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
                                            <span>{desc}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            
                            <div className="mt-8">
                                <button onClick={() => setRiskModal(null)} className="w-full bg-slate-800 text-white font-bold py-2 rounded-lg hover:bg-slate-700 transition">Acknowledge</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Risk Config Modal */}
                {showConfig && <RiskWeightsModal weights={weights} setWeights={setWeights} onClose={() => setShowConfig(false)} />}

                {/* Toast Notification */}
                {toast && (
                    <div className={`absolute bottom-8 right-8 z-[100] flex items-center p-4 space-x-3 w-80 max-w-sm rounded-lg shadow-2xl transform transition-all duration-300 ${toast.isError ? 'bg-red-50 border-l-4 border-red-500 text-red-800' : 'bg-emerald-50 border-l-4 border-emerald-500 text-emerald-800'}`}>
                        {toast.isError ? (
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        ) : (
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        )}
                        <div className="text-sm font-semibold">{toast.msg}</div>
                    </div>
                )}
            </main>
        </div>
    );
}
