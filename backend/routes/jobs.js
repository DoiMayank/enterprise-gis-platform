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

// Auto-Assignment Logic (Triggered manually or when Draft -> Unassigned)
const triggerAutoAssignment = async (jobId, radiusKm = 10, io) => {
    try {
        // Find Job
        const jobRes = await pool.query('SELECT * FROM jobs WHERE id = $1', [jobId]);
        const job = jobRes.rows[0];
        
        if (!job || job.status !== 'Unassigned') return false;

        // PostGIS Spatial Query to find best Agent
        const potentialAgentsQuery = `
            SELECT 
                u.id, 
                u.username,
                u.active_jobs_count,
                ST_Distance(u.current_location::geography, $1::geography) as distance_meters
            FROM users u
            WHERE u.role = 'Field Agent'
            AND (
                $2::text[] IS NULL OR 
                array_length($2::text[], 1) IS NULL OR
                u.skills && $2::text[]
            )
            AND u.current_location IS NOT NULL
            AND ST_DWithin(u.current_location::geography, $1::geography, $3 * 1000)
            ORDER BY u.active_jobs_count ASC, distance_meters ASC
            LIMIT 1;
        `;

        // Wait, if fallback in-memory is used, this query will fail. 
        // We handle fallback gracefully in the route if it throws an error.
        const agentRes = await pool.query(potentialAgentsQuery, [
            job.coordinates,
            job.requirements, 
            radiusKm
        ]);

        const assignedAgent = agentRes.rows[0];

        if (assignedAgent) {
            // Update Job
            await pool.query(
                'UPDATE jobs SET status = $1, assigned_to = $2 WHERE id = $3',
                ['Assigned', assignedAgent.id, jobId]
            );
            
            // Increment Agent Load
            await pool.query(
                'UPDATE users SET active_jobs_count = active_jobs_count + 1 WHERE id = $1',
                [assignedAgent.id]
            );

            // Notify via Socket.io
            if (io) {
                io.to(`user_${assignedAgent.id}`).emit('job_assigned', {
                    jobId: job.id,
                    title: job.title,
                    distance: assignedAgent.distance_meters
                });
                io.emit('map_update', { type: 'job_assigned', jobId: job.id, assignedTo: assignedAgent.id });
            }
            return assignedAgent;
        } else {
            console.log(`No suitable Field Agent found for Job ${jobId}`);
            return null;
        }
    } catch (error) {
        console.error('Auto-assignment query failed:', error.message);
        return null; // Graceful degradation for mock DB
    }
};

// CREATE JOB (Admin, Creator)
router.post('/', auth, async (req, res) => {
    if (req.user.role !== 'Admin' && req.user.role !== 'Creator') {
        return res.status(403).json({ msg: 'Unauthorized to create jobs' });
    }

    try {
        const { title, description, lng, lat, priority_level = 1, requirements = [] } = req.body;
        const geom = `SRID=4326;POINT(${lng} ${lat})`;

        const result = await pool.query(
            `INSERT INTO jobs (title, description, coordinates, priority_level, requirements, status) 
             VALUES ($1, $2, ST_GeomFromEWKT($3), $4, $5, 'Draft') RETURNING *`,
            [title, description, geom, priority_level, requirements]
        );

        res.json(result.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// GET JOBS based on role
router.get('/', auth, async (req, res) => {
    try {
        let query = 'SELECT id, title, description, priority_level, status, assigned_to, requirements, created_at, ST_AsGeoJSON(coordinates) as geom FROM jobs';
        let params = [];

        if (req.user.role === 'Field Agent') {
            query += ' WHERE assigned_to = $1 OR status = $2';
            params = [req.user.id, 'Unassigned'];
        }
        
        const result = await pool.query(query, params);
        
        // Parse the geom string to Object
        const jobs = result.rows.map(row => ({
            ...row,
            coordinates: row.geom ? JSON.parse(row.geom) : null
        }));

        res.json(jobs);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// UPDATE JOB STATUS
router.put('/:id/status', auth, async (req, res) => {
    try {
        const { status } = req.body;
        const jobId = req.params.id;

        const jobRes = await pool.query('SELECT * FROM jobs WHERE id = $1', [jobId]);
        if (jobRes.rows.length === 0) return res.status(404).json({ msg: 'Job not found' });
        const job = jobRes.rows[0];

        // Validations
        if (req.user.role === 'Field Agent') {
            if (job.assigned_to !== req.user.id) return res.status(403).json({ msg: 'Not your assigned job' });
            if (!['In-Progress', 'Validation', 'Completed'].includes(status)) {
                return res.status(400).json({ msg: 'Field Agents can only move to In-Progress, Validation, or Completed' });
            }
        }

        if (req.user.role === 'Creator') {
            if (!['Unassigned', 'Completed', 'Draft'].includes(status)) {
                 return res.status(400).json({ msg: 'Creators manage initial and final states' });
            }
        }

        await pool.query('UPDATE jobs SET status = $1 WHERE id = $2', [status, jobId]);
        
        // If moving to Completed or Validation from In-Progress, decrease agent count
        if (['Completed', 'Validation'].includes(status) && job.assigned_to) {
             await pool.query('UPDATE users SET active_jobs_count = GREATEST(active_jobs_count - 1, 0) WHERE id = $1', [job.assigned_to]);
        }

        // Auto Assignment trigger
        let assignedInfo = null;
        if (status === 'Unassigned') {
            assignedInfo = await triggerAutoAssignment(jobId, 10, req.app.get('io'));
        }

        const io = req.app.get('io');
        if (io) {
            io.emit('map_update', { type: 'job_status_change', jobId, status });
        }

        res.json({ msg: 'Status updated', assigned: assignedInfo });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// UPDATE AGENT LOCATION
router.put('/location', auth, async (req, res) => {
    if (req.user.role !== 'Field Agent') return res.status(403).json({ msg: 'Only agents can update location' });
    
    try {
        const { lng, lat } = req.body;
        const geom = `SRID=4326;POINT(${lng} ${lat})`;
        
        await pool.query('UPDATE users SET current_location = ST_GeomFromEWKT($1) WHERE id = $2', [geom, req.user.id]);
        
        const io = req.app.get('io');
        if (io) {
             io.emit('agent_moved', { agentId: req.user.id, lng, lat });
        }
        res.json({ msg: 'Location updated' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
