import * as satellite from 'satellite.js';

export const parseCelestrakTles = (tleString) => {
    if (!tleString) return [];
    const lines = tleString.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const tles = [];
    for (let i = 0; i < lines.length; i += 3) {
        if (lines[i] && lines[i+1] && lines[i+2]) {
            tles.push({ name: lines[i], line1: lines[i+1], line2: lines[i+2] });
        }
    }
    return tles;
};

export const getSatellitePositions = (tles, date) => {
    return tles.map(sat => {
        try {
            const satrec = satellite.twoline2satrec(sat.line1, sat.line2);
            const positionAndVelocity = satellite.propagate(satrec, date);
            
            if (!positionAndVelocity.position) return null;
            
            const gmst = satellite.gstime(date);
            const positionGd = satellite.eciToGeodetic(positionAndVelocity.position, gmst);
            
            const longitude = satellite.degreesLong(positionGd.longitude);
            const latitude = satellite.degreesLat(positionGd.latitude);
            const height = positionGd.height * 1000; // convert km to meters
            
            return { name: sat.name, lat: latitude, lon: longitude, alt: height };
        } catch (e) {
            console.error("Satellite prop error:", e);
            return null;
        }
    }).filter(s => s !== null);
};
