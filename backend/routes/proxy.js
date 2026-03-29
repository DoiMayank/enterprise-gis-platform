const express = require('express');
const axios = require('axios');
const router = express.Router();

router.get('/noaa', async (req, res) => {
    try {
        const response = await axios.get('https://api.weather.gov/alerts/active?status=Actual&message_type=Alert&limit=100', { headers: { 'User-Agent': 'WebGIS-Demo' } });
        res.json(response.data);
    } catch(e) { res.status(500).json({ error: e.message }); }
});

router.get('/gdacs', async (req, res) => {
    try {
        const response = await axios.get('https://www.gdacs.org/geojson/events.geojson');
        res.json(response.data);
    } catch(e) { res.status(500).json({ error: e.message }); }
});

router.get('/flights', async (req, res) => {
    try {
        const { lamin, lomin, lamax, lomax } = req.query;
        let url = 'https://opensky-network.org/api/states/all';
        if (lamin && lomin && lamax && lomax) {
            url += `?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`;
        }
        // Timeout to prevent hanging if open sky is down
        const response = await axios.get(url, { timeout: 8000 });
        res.json(response.data);
    } catch(e) { res.status(500).json({ error: e.message }); }
});

router.get('/satellites', async (req, res) => {
    try {
        // Fetch LIVE GNSS Constellation Telemetry (GPS, GLONASS, Galileo) from Celestrak
        const response = await axios.get('https://celestrak.org/NORAD/elements/gp.php?GROUP=gnss&FORMAT=tle');
        res.send(response.data); 
    } catch(e) { res.status(500).json({ error: e.message }); }
});

router.get('/firms', async (req, res) => {
    try {
        // Bypass API Keys by fetching the public 24hr CSV directly!
        const response = await axios.get('https://firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/MODIS_C6_1_Global_24h.csv');
        const lines = response.data.split('\n');
        const features = [];
        const headers = lines[0].split(',');
        const latIdx = headers.indexOf('latitude');
        const lonIdx = headers.indexOf('longitude');
        const brightIdx = headers.indexOf('brightness');

        for (let i = 1; i < lines.length; i++) {
            if (!lines[i]) continue;
            const row = lines[i].split(',');
            if (row[latIdx] && row[lonIdx]) {
                features.push({
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: [parseFloat(row[lonIdx]), parseFloat(row[latIdx])] },
                    properties: { brightness: parseFloat(row[brightIdx]) || 0 }
                });
            }
        }
        res.json({ type: 'FeatureCollection', features });
    } catch(e) { res.status(500).json({ error: e.message }); }
});

router.get('/usgs', async (req, res) => {
    try {
        const response = await axios.get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson');
        res.json(response.data);
    } catch(e) { res.status(500).json({ error: e.message }); }
});

router.get('/openaq', async (req, res) => {
    try {
        // Public tier OpenAQ endpoint. No key required for <10k req/day
        const response = await axios.get('https://api.openaq.org/v2/latest?limit=1000&has_geo=true', { timeout: 8000 });
        res.json(response.data);
    } catch(e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
