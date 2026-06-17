// =============================================
// server.js — Express + WebSocket server
// =============================================
const express    = require('express');
const http       = require('http');
const WebSocket  = require('ws');
const session    = require('express-session');
const bcrypt     = require('bcryptjs');
const path       = require('path');
const db         = require('./db');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocket.Server({ server });

// ── Middleware ───────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: 'academic_tracker_secret_2024',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8 } // 8 hours
}));

// ── Auth middleware ──────────────────────────
function requireAuth(req, res, next) {
    if (req.session.user) return next();
    res.status(401).json({ error: 'Not authenticated' });
}

// ── Broadcast to all WebSocket clients ──────
function broadcast(data) {
    const msg = JSON.stringify(data);
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(msg);
        }
    });
}

// ── Helper: compute grade letter ────────────
function getGradeLetter(score) {
    if (score >= 80) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    if (score >= 50) return 'D';
    return 'F';
}

// ══════════════════════════════════════════════
//  AUTH ROUTES
// ══════════════════════════════════════════════

// Login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password)
        return res.json({ success: false, error: 'Fill in all fields.' });

    try {
        const [rows] = await db.query(
            'SELECT * FROM users WHERE username = ?', [username]
        );
        const user = rows[0];
        if (!user || !(await bcrypt.compare(password, user.password)))
            return res.json({ success: false, error: 'Invalid username or password.' });

        req.session.user = { id: user.id, username: user.username, role: user.role };
        res.json({ success: true });
    } catch (err) {
        res.json({ success: false, error: 'Server error.' });
    }
});

// Logout
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Check session
app.get('/api/me', (req, res) => {
    if (req.session.user) res.json({ user: req.session.user });
    else res.status(401).json({ error: 'Not logged in' });
});

// ══════════════════════════════════════════════
//  DATA ROUTES
// ══════════════════════════════════════════════

// Get all students
app.get('/api/students', requireAuth, async (req, res) => {
    const [rows] = await db.query(`
        SELECT s.*, 
               ROUND(AVG(g.score), 1) as avg_score,
               COUNT(g.id) as total_grades
        FROM students s
        LEFT JOIN grades g ON g.student_id = s.id
        GROUP BY s.id
        ORDER BY s.full_name
    `);
    res.json(rows);
});

// Get all subjects
app.get('/api/subjects', requireAuth, async (req, res) => {
    const [rows] = await db.query('SELECT * FROM subjects ORDER BY name');
    res.json(rows);
});

// Get grades for a student
app.get('/api/grades/:student_id', requireAuth, async (req, res) => {
    const [rows] = await db.query(`
        SELECT g.*, sub.name as subject_name, sub.code
        FROM grades g
        JOIN subjects sub ON sub.id = g.subject_id
        WHERE g.student_id = ?
        ORDER BY sub.name
    `, [req.params.student_id]);
    res.json(rows);
});

// Get dashboard stats
app.get('/api/stats', requireAuth, async (req, res) => {
    const [[{ total_students }]] = await db.query('SELECT COUNT(*) as total_students FROM students');
    const [[{ total_grades }]]   = await db.query('SELECT COUNT(*) as total_grades FROM grades');
    const [[{ avg_score }]]      = await db.query('SELECT ROUND(AVG(score),1) as avg_score FROM grades');

    // Grade distribution
    const [dist] = await db.query(`
        SELECT grade_letter, COUNT(*) as count
        FROM grades GROUP BY grade_letter ORDER BY grade_letter
    `);

    // Top performers
    const [top] = await db.query(`
        SELECT s.full_name, s.class, ROUND(AVG(g.score),1) as avg
        FROM students s JOIN grades g ON g.student_id = s.id
        GROUP BY s.id ORDER BY avg DESC LIMIT 5
    `);

    // Per-subject averages
    const [subjectAvg] = await db.query(`
        SELECT sub.name, ROUND(AVG(g.score),1) as avg
        FROM grades g JOIN subjects sub ON sub.id = g.subject_id
        GROUP BY sub.id ORDER BY sub.name
    `);

    // Pass/fail
    const [passFailRows] = await db.query(`
        SELECT 
            SUM(score >= 50) as passed,
            SUM(score < 50)  as failed
        FROM grades
    `);

    res.json({
        total_students,
        total_grades,
        avg_score,
        grade_distribution: dist,
        top_performers: top,
        subject_averages: subjectAvg,
        pass_fail: passFailRows[0]
    });
});

// Add or update a grade (triggers WebSocket broadcast)
app.post('/api/grades', requireAuth, async (req, res) => {
    const { student_id, subject_id, score, term } = req.body;
    if (!student_id || !subject_id || score === undefined)
        return res.json({ success: false, error: 'Missing fields.' });

    const numScore     = parseFloat(score);
    const grade_letter = getGradeLetter(numScore);
    const recorded_by  = req.session.user.id;
    const useTerm      = term || 'Term 1';

    try {
        // Upsert: update if exists, insert if not
        const [existing] = await db.query(
            'SELECT id FROM grades WHERE student_id=? AND subject_id=? AND term=?',
            [student_id, subject_id, useTerm]
        );

        if (existing.length > 0) {
            await db.query(
                'UPDATE grades SET score=?, grade_letter=?, recorded_by=?, recorded_at=NOW() WHERE id=?',
                [numScore, grade_letter, recorded_by, existing[0].id]
            );
        } else {
            await db.query(
                'INSERT INTO grades (student_id, subject_id, score, grade_letter, term, recorded_by) VALUES (?,?,?,?,?,?)',
                [student_id, subject_id, numScore, grade_letter, useTerm, recorded_by]
            );
        }

        // Fetch updated stats and broadcast to ALL clients
        const statsRes = await fetch(`http://localhost:${PORT}/api/stats`, {
            headers: { Cookie: `connect.sid=dummy` }
        }).catch(() => null);

        // Broadcast grade update event
        broadcast({
            type: 'GRADE_UPDATED',
            payload: { student_id, subject_id, score: numScore, grade_letter, term: useTerm }
        });

        // Also broadcast fresh stats
        const [[{ avg_score }]]     = await db.query('SELECT ROUND(AVG(score),1) as avg_score FROM grades');
        const [dist]                = await db.query('SELECT grade_letter, COUNT(*) as count FROM grades GROUP BY grade_letter ORDER BY grade_letter');
        const [top]                 = await db.query(`SELECT s.full_name, s.class, ROUND(AVG(g.score),1) as avg FROM students s JOIN grades g ON g.student_id=s.id GROUP BY s.id ORDER BY avg DESC LIMIT 5`);
        const [subjectAvg]          = await db.query(`SELECT sub.name, ROUND(AVG(g.score),1) as avg FROM grades g JOIN subjects sub ON sub.id=g.subject_id GROUP BY sub.id ORDER BY sub.name`);
        const [passFailRows]        = await db.query(`SELECT SUM(score>=50) as passed, SUM(score<50) as failed FROM grades`);

        broadcast({
            type: 'STATS_UPDATE',
            payload: {
                avg_score,
                grade_distribution: dist,
                top_performers: top,
                subject_averages: subjectAvg,
                pass_fail: passFailRows[0]
            }
        });

        res.json({ success: true, grade_letter });
    } catch (err) {
        console.error(err);
        res.json({ success: false, error: 'Failed to save grade.' });
    }
});

// Add new student
app.post('/api/students', requireAuth, async (req, res) => {
    const { student_no, full_name, class: cls } = req.body;
    if (!student_no || !full_name || !cls)
        return res.json({ success: false, error: 'All fields required.' });
    try {
        await db.query(
            'INSERT INTO students (student_no, full_name, class) VALUES (?,?,?)',
            [student_no, full_name, cls]
        );
        const [students] = await db.query(`
            SELECT s.*, ROUND(AVG(g.score),1) as avg_score, COUNT(g.id) as total_grades
            FROM students s LEFT JOIN grades g ON g.student_id=s.id
            GROUP BY s.id ORDER BY s.full_name
        `);
        broadcast({ type: 'STUDENTS_UPDATE', payload: students });
        res.json({ success: true });
    } catch (err) {
        res.json({ success: false, error: 'Student number may already exist.' });
    }
});

// ── WebSocket connection ─────────────────────
wss.on('connection', (ws) => {
    console.log('Client connected via WebSocket');
    ws.on('close', () => console.log('Client disconnected'));
});

// ── Start server ─────────────────────────────
const PORT = 3000;
server.listen(PORT, () => {
    console.log(`\n✅ Academic Tracker running at http://localhost:${PORT}`);
    console.log(`   WebSocket ready on ws://localhost:${PORT}\n`);
});
