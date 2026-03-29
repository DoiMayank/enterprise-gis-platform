const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const pool = require('../db');

// Middleware to protect routes
const auth = (req, res, next) => {
    const token = req.header('x-auth-token') || req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ msg: 'No token, authorization denied' });

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkeyshouldbechanged');
        req.user = decoded.user;
        next();
    } catch (err) {
        res.status(401).json({ msg: 'Token is not valid' });
    }
};

// GET all user geometries
router.get('/', auth, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM geometries WHERE user_id = $1', [req.user.id]);
        res.json(result.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// POST new geometry (drawn on map)
router.post('/', auth, async (req, res) => {
    try {
        const { geojson } = req.body;
        const result = await pool.query(
            'INSERT INTO geometries (user_id, geojson) VALUES ($1, $2) RETURNING *',
            [req.user.id, typeof geojson === 'string' ? geojson : JSON.stringify(geojson)]
        );
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// DELETE geometry
router.delete('/:id', auth, async (req, res) => {
    try {
        await pool.query('DELETE FROM geometries WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
        res.json({ msg: 'Geometry deleted' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

const shpwrite = require('shp-write');
router.get('/export', async (req, res) => {
    try {
        const token = req.query.token;
        if (!token) return res.status(401).send('No token');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkeyshouldbechanged');
        const userId = decoded.user.id;
        
        let query = 'SELECT * FROM geometries WHERE user_id = $1';
        let params = [userId];
        
        if (req.query.ids) {
             const ids = req.query.ids.split(',').map(id => parseInt(id, 10)).filter(id => !isNaN(id));
             if (ids.length > 0) {
                 query += ' AND id = ANY($2::int[])';
                 params.push(ids);
             }
        }
        
        const result = await pool.query(query, params);
        if (result.rows.length === 0) return res.status(400).send('No geometries found');

        const features = result.rows.map(g => {
            const feat = typeof g.geojson === 'string' ? JSON.parse(g.geojson) : g.geojson;
            feat.properties = feat.properties || {};
            feat.properties.fid = g.id;
            return feat;
        });

        const options = { folder: 'webgis_export', types: { point: 'points', polygon: 'polygons', line: 'lines' }};
        
        // zip returns an ArrayBuffer in node which we can convert to Buffer
        shpwrite.zip({ type: 'FeatureCollection', features }, options).then(arrayBuffer => {
            res.setHeader('Content-Type', 'application/zip');
            res.setHeader('Content-Disposition', 'attachment; filename=webgis_export.zip');
            res.send(Buffer.from(arrayBuffer));
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Error generating Shapefile');
    }
});

module.exports = router;
