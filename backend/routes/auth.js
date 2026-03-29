const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

router.post('/register', async (req, res) => {
    try {
        const { username, email, password, role = 'Watcher', skills = [] } = req.body;
        
        // 1. Syntax Validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({ msg: 'Invalid email format' });
        }

        // 2. Deep Domain Verification (MX Records)
        try {
            const dns = require('dns').promises;
            const domain = email.split('@')[1];
            const mxRecords = await dns.resolveMx(domain);
            if (!mxRecords || mxRecords.length === 0) {
                return res.status(400).json({ msg: 'Email domain does not exist or cannot receive mail' });
            }
        } catch (dnsErr) {
            return res.status(400).json({ msg: 'Email domain cannot be verified. It may not exist.' });
        }
        
        // 3. Check if user already exists
        const userExists = await pool.query('SELECT * FROM users WHERE email = $1 OR username = $2', [email, username]);
        if (userExists.rows.length > 0) {
            return res.status(400).json({ msg: 'A user with this email or username already exists' });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Save user
        const newUser = await pool.query(
            'INSERT INTO users (username, email, password, role, skills) VALUES ($1, $2, $3, $4, $5) RETURNING id, username, email, role, skills',
            [username, email, hashedPassword, role, skills]
        );

        res.json({ user: newUser.rows[0] });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Verify user email exists
        const user = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (user.rows.length === 0) {
            return res.status(400).json({ msg: 'This email is not registered in our system.' });
        }

        // Verify password
        const isMatch = await bcrypt.compare(password, user.rows[0].password);
        if (!isMatch) {
            return res.status(400).json({ msg: 'Incorrect password for this email.' });
        }

        // Generate token
        const payload = {
            user: {
                id: user.rows[0].id,
                role: user.rows[0].role
            }
        };

        jwt.sign(
            payload,
            process.env.JWT_SECRET || 'your_jwt_secret',
            { expiresIn: '1h' },
            (err, token) => {
                if (err) throw err;
                res.json({ 
                    token, 
                    user: { 
                        id: user.rows[0].id, 
                        username: user.rows[0].username, 
                        email: user.rows[0].email,
                        role: user.rows[0].role,
                        skills: user.rows[0].skills
                    } 
                });
            }
        );
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
