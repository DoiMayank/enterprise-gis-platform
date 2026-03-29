import React, { useState, useEffect } from 'react';
import { useMapEvents, Circle, Popup, useMap } from 'react-leaflet';
import * as turf from '@turf/turf';

export default function BufferZoneTool({ isBufferMode, radiusKm, geometries }) {
    const [bufferCenter, setBufferCenter] = useState(null);

    // Reset buffer if tool turned off
    useEffect(() => {
        if (!isBufferMode) setBufferCenter(null);
    }, [isBufferMode]);

    useMapEvents({
        click: (e) => {
            if (isBufferMode) {
                setBufferCenter(e.latlng);
            }
        }
    });

    if (!bufferCenter) return null;

    const centerPt = turf.point([bufferCenter.lng, bufferCenter.lat]);
    const insideAssets = geometries.filter(g => {
        if (g.geojson.geometry.type === 'Point') {
            const dist = turf.distance(centerPt, g.geojson, { units: 'kilometers' });
            return dist <= radiusKm;
        }
        return false;
    });

    return (
        <Circle center={bufferCenter} radius={radiusKm * 1000} pathOptions={{ color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.2 }}>
            <Popup>
                <div className="p-1 min-w-[150px]">
                    <strong className="text-red-700 block border-b border-red-200 mb-1 pb-1">Evacuation Buffer</strong>
                    <p className="text-sm">Radius: {radiusKm} km</p>
                    <p className="text-sm text-red-600 font-bold mt-1">Hazardous Impact: {insideAssets.length} assets</p>
                    {insideAssets.length > 0 && (
                        <ul className="text-xs mt-2 list-disc pl-4 text-slate-700 max-h-32 overflow-y-auto bg-slate-50 p-1 rounded border border-slate-200">
                            {insideAssets.map(a => <li key={a.id}>{a.geojson.properties?.name || a.id}</li>)}
                        </ul>
                    )}
                </div>
            </Popup>
        </Circle>
    );
}
