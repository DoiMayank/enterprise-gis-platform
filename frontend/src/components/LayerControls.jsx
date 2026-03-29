import React from 'react';

export default function LayerControls({ activeLayers, setActiveLayers, customHazards, setCustomHazards, onOpenConfig, basemap, setBasemap }) {
    const toggleLayer = (id) => {
        if (activeLayers.includes(id)) {
            setActiveLayers(activeLayers.filter(l => l !== id));
        } else {
            setActiveLayers([...activeLayers, id]);
        }
    };

    const handleCustomUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const geojson = JSON.parse(evt.target.result);
                // Validate it looks like GeoJSON
                if (geojson.type !== 'FeatureCollection' && geojson.type !== 'Feature') {
                    throw new Error('Not valid GeoJSON feature or collection');
                }
                setCustomHazards(prev => [...prev, { id: `custom-${Date.now()}`, name: file.name, data: geojson }]);
            } catch (err) {
                alert("Invalid GeoJSON file. Please upload a valid .geojson or .json containing Feature or FeatureCollection.");
            }
        };
        reader.readAsText(file);
        e.target.value = null;
    };

    return (
        <div className="space-y-4">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Base Map Style</h4>
            <select 
                value={basemap} 
                onChange={(e) => setBasemap(e.target.value)} 
                className="w-full text-sm p-2 mb-4 border border-slate-200 rounded text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 transition"
            >
                <option value="mapbox/dark-v11">Mapbox GL Dark</option>
                <option value="mapbox/satellite-v9">Mapbox Satellite</option>
                <option value="mapbox/satellite-streets-v12">Mapbox Hybrid</option>
                <option value="mapbox/light-v11">Mapbox Light</option>
                <option value="mapbox/streets-v12">Mapbox Streets</option>
            </select>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider pt-2 border-t border-slate-100">Live Global Feeds</h4>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('seismic')} onChange={() => toggleLayer('seismic')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">USGS Earthquakes (24hr)</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('wildfires')} onChange={() => toggleLayer('wildfires')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">NASA FIRMS Wildfires</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('openaq')} onChange={() => toggleLayer('openaq')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">OpenAQ Global PM2.5</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('noaa')} onChange={() => toggleLayer('noaa')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">NOAA Weather Alerts</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('gdacs')} onChange={() => toggleLayer('gdacs')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">GDACS Active Disasters</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-indigo-50 border border-transparent hover:border-indigo-200 cursor-pointer transition bg-indigo-50/50">
                <input type="checkbox" checked={activeLayers.includes('flights')} onChange={() => toggleLayer('flights')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-bold text-indigo-800">OpenSky Live Aviation</span>
            </label>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-4 border-t border-slate-100 pt-4">Global WMS Topography</h4>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('mundialis')} onChange={() => toggleLayer('mundialis')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">Mundialis Topography</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('terrestris')} onChange={() => toggleLayer('terrestris')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">Terrestris OSM Overlay</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('usgs_img')} onChange={() => toggleLayer('usgs_img')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">USGS Imagery Overlay</span>
            </label>
            <label className="flex items-center space-x-3 p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-200 cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('bhuvan')} onChange={() => toggleLayer('bhuvan')} className="h-4 w-4 text-indigo-600 rounded" />
                <span className="text-sm font-medium text-slate-700">ISRO Bhuvan Base</span>
            </label>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-4 border-t border-slate-100 pt-4">3D Orbit Mechanics</h4>
            <label className="flex items-center space-x-3 p-2 rounded bg-slate-800 text-white shadow-inner cursor-pointer transition">
                <input type="checkbox" checked={activeLayers.includes('gnss')} onChange={() => toggleLayer('gnss')} className="h-4 w-4 bg-slate-600 border-none rounded focus:ring-slate-500" />
                <span className="text-sm font-bold">Track GNSS Constellation (3D)</span>
            </label>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-6 pt-4 border-t border-slate-100">Custom Hazards</h4>
            {customHazards.length === 0 && <p className="text-xs text-slate-400 italic">No custom layers uploaded.</p>}
            <div className="space-y-2">
                {customHazards.map(ch => (
                    <div key={ch.id} className="flex justify-between items-center text-sm text-slate-700 bg-slate-50 px-2 py-1.5 rounded border border-slate-200">
                        <span className="truncate w-3/4 font-mono text-xs" title={ch.name}>{ch.name}</span>
                        <button onClick={() => setCustomHazards(customHazards.filter(h => h.id !== ch.id))} className="text-red-500 hover:text-red-700 text-xs font-bold">Del</button>
                    </div>
                ))}
            </div>
            
            <label className="flex items-center justify-center space-x-2 w-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-bold py-2 rounded cursor-pointer transition mt-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                <span>Upload GeoJSON Boundary</span>
                <input type="file" accept=".geojson,.json" className="hidden" onChange={handleCustomUpload} />
            </label>

            <div className="pt-4 border-t border-slate-200 mt-6">
                <button onClick={onOpenConfig} className="w-full flex justify-center items-center space-x-2 bg-slate-800 text-white text-sm font-bold py-2.5 rounded shadow hover:bg-slate-700 transition">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                    <span>Configure Risk Weights</span>
                </button>
            </div>
        </div>
    );
}
