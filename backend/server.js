const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Attach io to app to be used in routes
app.set('io', io);

io.on('connection', (socket) => {
    console.log('New client connected: ' + socket.id);
    
    // Join user-specific room for targeted notifications
    socket.on('join', (userId) => {
        socket.join(`user_${userId}`);
        console.log(`User ${userId} joined their room`);
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected: ' + socket.id);
    });
});

// Middleware
app.use(cors());
app.use(express.json());

// Routes
const authRoutes = require('./routes/auth');
const mapRoutes = require('./routes/map');
const proxyRoutes = require('./routes/proxy');
const jobRoutes = require('./routes/jobs');

app.use('/api/auth', authRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/proxy', proxyRoutes);
app.use('/api/jobs', jobRoutes);

app.get('/', (req, res) => {
    res.send('Web GIS API is running!');
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
