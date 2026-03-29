const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config();

// In-Memory fallback if PostGIS is not available locally
let useMock = false;
let mockDB = { users: [], geometries: [], jobs: [] };
let idCounter = 1;

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000 // fail fast if db is unavailable
});

// A wrapper that falls back to in-memory JSON storage if Postgres fails
const wrappedPool = {
    query: async (text, params) => {
        if (useMock) {
            console.log(`[MOCK QUERY] ${text.slice(0, 100).replace(/\n/g, '')}...`);
            if (text.includes('SELECT * FROM users WHERE email')) {
                const u = mockDB.users.find(u => u.email === params[0] || (params[1] && u.username === params[1]));
                return { rows: u ? [u] : [] };
            }
            if (text.includes('INSERT INTO users')) {
                const newUser = { id: idCounter++, username: params[0], email: params[1], password: params[2], role: params[3] || 'Watcher', skills: params[4] || [], current_location: null, active_jobs_count: 0 };
                mockDB.users.push(newUser);
                return { rows: [newUser] };
            }
            // Maps / Geometries
            if (text.includes('INSERT INTO geometries')) {
                const newGeo = { id: idCounter++, user_id: params[0], geojson: typeof params[1] === 'string' ? JSON.parse(params[1]) : params[1] };
                mockDB.geometries.push(newGeo);
                return { rows: [newGeo] };
            }
            if (text.includes('SELECT * FROM geometries WHERE user_id')) {
                const geos = mockDB.geometries.filter(g => g.user_id === params[0]);
                return { rows: geos };
            }
            if (text.includes('DELETE FROM geometries')) {
                mockDB.geometries = mockDB.geometries.filter(g => String(g.id) !== String(params[0]));
                return { rows: [] };
            }
            if (text.includes('INSERT INTO jobs')) {
                const newJob = { id: idCounter++, title: params[0], description: params[1], coordinates: { type: 'Point', coordinates: [0, 0] }, priority_level: params[3], reqs: params[4], status: 'Draft' };
                mockDB.jobs.push(newJob);
                return { rows: [newJob] };
            }
            if (text.includes('SELECT id, title, description')) {
                return { rows: mockDB.jobs.map(j => ({ ...j, geom: JSON.stringify(j.coordinates) })) };
            }
            if (text.includes('UPDATE jobs SET status')) {
                const job = mockDB.jobs.find(j => j.id === parseInt(params[2] || params[1]));
                if (job) job.status = params[0];
                return { rows: [] };
            }
            if (text.includes('SELECT * FROM jobs WHERE id')) {
                const job = mockDB.jobs.find(j => j.id === parseInt(params[0]));
                return { rows: job ? [job] : [] };
            }
            if (text.includes('u.active_jobs_count') && text.includes('Field Agent')) {
                const agent = mockDB.users.find(u => u.role === 'Field Agent');
                return { rows: agent ? [{ id: agent.id, username: agent.username, active_jobs_count: agent.active_jobs_count, distance_meters: 0 }] : [] };
            }
            return { rows: [] };
        } else {
            return pool.query(text, params);
        }
    }
};

pool.connect()
    .then(async () => {
        console.log('Connected to PostgreSQL PostGIS Database');
        // Init tables
        await pool.query(`CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username VARCHAR(50) UNIQUE, email VARCHAR(100) UNIQUE, password VARCHAR(255));`);
        
        // Add new columns to users if they don't exist
        try {
            await pool.query(`ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT 'Watcher';`);
            await pool.query(`ALTER TABLE users ADD COLUMN skills TEXT[];`);
            await pool.query(`ALTER TABLE users ADD COLUMN current_location GEOMETRY(Point, 4326);`);
            await pool.query(`ALTER TABLE users ADD COLUMN active_jobs_count INTEGER DEFAULT 0;`);
        } catch(e) { /* Ignore if columns already exist */ }

        await pool.query(`CREATE TABLE IF NOT EXISTS geometries (id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id), geojson JSONB, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);`);
        
        // Create Jobs Table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS jobs (
                id SERIAL PRIMARY KEY,
                title VARCHAR(100) NOT NULL,
                description TEXT,
                coordinates GEOMETRY(Point, 4326) NOT NULL,
                priority_level INTEGER DEFAULT 1,
                status VARCHAR(20) DEFAULT 'Draft',
                assigned_to INTEGER REFERENCES users(id),
                requirements TEXT[],
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
    })
    .catch((err) => {
        console.warn('PostgreSQL connection failed. Falling back to IN-MEMORY mock DB for local testing.', err.message);
        useMock = true; 
    });

module.exports = wrappedPool;
