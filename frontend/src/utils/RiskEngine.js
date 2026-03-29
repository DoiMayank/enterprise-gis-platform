import * as turf from '@turf/turf';
import axios from 'axios';
import { API_BASE_URL } from '../config';

// 1. USGS Earthquakes (Magnitude 4.5+ over past 7 days)
export const fetchSeismicLayers = async () => {
    try {
        const response = await axios.get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
        return response.data; 
    } catch (e) { return null; }
};

// 2. NOAA Severe Weather Alerts (Proxy to avoid CORS)
export const fetchNoaaAlerts = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/api/proxy/noaa`);
        return response.data;
    } catch (e) { return null; }
};

// 3. Global Disaster Alert and Coordination System (GDACS Proxy)
export const fetchGdacsDisasters = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/api/proxy/gdacs`);
        return response.data;
    } catch (e) { return null; }
};

// 3b. OpenSky Network Live Flights (Proxy)
export const fetchLiveFlights = async (bounds) => {
    try {
        let url = `${API_BASE_URL}/api/proxy/flights`;
        if (bounds) url += `?lamin=${bounds.lamin}&lomin=${bounds.lomin}&lamax=${bounds.lamax}&lomax=${bounds.lomax}`;
        const response = await axios.get(url);
        return response.data;
    } catch (e) { return null; }
};

// 4. Live Celestrak GNSS TLE Orbital Vectors (Proxy)
export const fetchGnssTles = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/api/proxy/satellites`);
        return response.data; // Giant string of TLE arrays
    } catch (e) { return null; }
}

// 5. NASA FIRMS Real-Time Global Thermal Hotspots (Wildfires)
export const fetchNasaWildfires = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/api/proxy/firms`);
        return response.data;
    } catch (e) { return null; }
}

// 6. OpenAQ Air Quality (PM2.5)
export const fetchOpenAqData = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/api/proxy/openaq`);
        // Structure map to standard GeoJSON
        const features = response.data.results.map(loc => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [loc.coordinates.longitude, loc.coordinates.latitude] },
            properties: { location: loc.location, parameter: loc.parameters[0]?.parameter, value: loc.parameters[0]?.lastValue }
        }));
        return { type: 'FeatureCollection', features };
    } catch (e) { return null; }
}

// 4. Critical Biodiversity Hotspots (Simulated Global Polygons)
export const getBiodiversityHotspots = () => {
    return {
        type: 'FeatureCollection',
        features: [
            { type: 'Feature', properties: { name: 'Amazon Rainforest Core', type: 'biodiversity' }, geometry: { type: 'Polygon', coordinates: [[[-70, 0], [-50, 0], [-50, -15], [-70, -15], [-70, 0]]] } },
            { type: 'Feature', properties: { name: 'Congo Basin', type: 'biodiversity' }, geometry: { type: 'Polygon', coordinates: [[[10, 5], [30, 5], [30, -10], [10, -10], [10, 5]]] } },
            { type: 'Feature', properties: { name: 'Coral Triangle', type: 'biodiversity' }, geometry: { type: 'Polygon', coordinates: [[[110, 15], [140, 15], [140, -10], [110, -10], [110, 15]]] } }
        ]
    };
};

// 5. Simulated Flood Zones
export const getFloodZones = () => {
    return {
        type: 'FeatureCollection',
        features: [
            { type: 'Feature', properties: { name: 'Thames Floodplain', type: 'flood' }, geometry: { type: 'Polygon', coordinates: [[[-0.2, 51.4], [0.1, 51.4], [0.1, 51.6], [-0.2, 51.6], [-0.2, 51.4]]] } },
            { type: 'Feature', properties: { name: 'LA River Overflow', type: 'flood' }, geometry: { type: 'Polygon', coordinates: [[[-118.5, 33.8], [-118.0, 33.8], [-118.0, 34.2], [-118.5, 34.2], [-118.5, 33.8]]] } }
        ]
    };
};

// Core Risk Engine Matrix
export const calculateRisk = (assetGeoJson, activeLayersData, customHazards, weights) => {
    let score = 0;
    let details = [];
    
    if (!assetGeoJson || !assetGeoJson.geometry) return { score: 0, details: ["Invalid asset geometry"] };

    // Function to handle standard intersection looping
    const checkIntersection = (layerData, weight, message, radiusForPoints = 10) => {
        if (!layerData || !layerData.features || weight <= 0) return false;
        let atRisk = false;
        for (const feature of layerData.features) {
            if (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') {
                if (turf.booleanPointInPolygon(assetGeoJson, feature)) atRisk = true;
            } else if (feature.geometry.type === 'Point') {
                if (turf.distance(assetGeoJson, feature, { units: 'miles' }) < radiusForPoints) atRisk = true; 
            }
        }
        if (atRisk) {
            score += weight;
            details.push(`${message} (+${weight} pts).`);
        }
        return atRisk;
    };

    // Evaluate built-in layers dynamically
    if (activeLayersData?.seismic) checkIntersection(activeLayersData.seismic, weights.seismic, 'High Seismic Risk: Located within 100 miles of a recent high-magnitude earthquake', 100);
    if (activeLayersData?.flood) checkIntersection(activeLayersData.flood, weights.flood, 'High Flood Risk: Inside identified geographical flood zone', 0);
    if (activeLayersData?.noaa) checkIntersection(activeLayersData.noaa, weights.noaa, 'Severe Weather Alert: Asset located inside live NOAA active warning zone', 0);
    if (activeLayersData?.gdacs) checkIntersection(activeLayersData.gdacs, weights.gdacs, 'Extreme Natural Disaster: GDACS has identified a live disaster event nearby', 50);
    if (activeLayersData?.bio) checkIntersection(activeLayersData.bio, weights.bio, 'Environmental Policy Risk: Asset intersects with a global endangered species habitat', 0);

    // Evaluate Custom Hazards Uploaded by User
    if (customHazards && customHazards.length > 0 && weights.custom > 0) {
        customHazards.forEach(hazard => {
            const atRisk = checkIntersection(hazard.data, weights.custom, `User Hazard Override: Asset falls within user-defined hazard zone "${hazard.name}"`, 10);
        });
    }

    if (score === 0) details.push("No significant environmental hazards detected nearby.");
    
    return { score: Math.min(score, 100), details };
};
