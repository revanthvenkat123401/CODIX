const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'admin';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Load students data
const studentsDataPath = path.join(__dirname, 'data', 'students.json');
let STUDENTS = [];
const dbFile = path.join(__dirname, 'data', 'students.db');
const db = new sqlite3.Database(dbFile);
db.serialize(() => {
    db.run('CREATE TABLE IF NOT EXISTS students (rollNumber TEXT PRIMARY KEY, name TEXT, github TEXT, leetcode TEXT, hackerrank TEXT, stats TEXT, lastUpdated TEXT)');
});

try {
    const data = fs.readFileSync(studentsDataPath, 'utf8');
    STUDENTS = JSON.parse(data);
    console.log(`Loaded ${STUDENTS.length} students.`);
} catch (err) {
    console.error('Error loading students data:', err);
}

function seedDbIfEmpty() {
    db.get('SELECT COUNT(*) AS cnt FROM students', (err, row) => {
        if (err) return;
        if (row && row.cnt === 0 && STUDENTS.length > 0) {
            const stmt = db.prepare('INSERT OR REPLACE INTO students (rollNumber, name, github, leetcode, hackerrank, stats, lastUpdated) VALUES (?, ?, ?, ?, ?, ?, ?)');
            STUDENTS.forEach(s => {
                const u = s.usernames || {};
                stmt.run(s.rollNumber, s.name, u.github || 'N/A', u.leetcode || 'N/A', u.hackerrank || 'N/A', s.stats ? JSON.stringify(s.stats) : null, s.lastUpdated || null);
            });
            stmt.finalize();
        }
    });
}
seedDbIfEmpty();

function getStudentByRoll(rollNumber) {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM students WHERE rollNumber = ?', [rollNumber], (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function upsertStudent(student) {
    return new Promise((resolve, reject) => {
        const u = student.usernames || {};
        db.run(
            'INSERT OR REPLACE INTO students (rollNumber, name, github, leetcode, hackerrank, stats, lastUpdated) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [student.rollNumber, student.name, u.github || 'N/A', u.leetcode || 'N/A', u.hackerrank || 'N/A', null, null],
            function (err) {
                if (err) return reject(err);
                resolve();
            }
        );
    });
}

function bulkUpsert(students) {
    return new Promise((resolve, reject) => {
        const stmt = db.prepare('INSERT OR REPLACE INTO students (rollNumber, name, github, leetcode, hackerrank, stats, lastUpdated) VALUES (?, ?, ?, ?, ?, ?, ?)');
        students.forEach(s => {
            if (!s.rollNumber || !s.name) return;
            const u = s.usernames || {};
            stmt.run(s.rollNumber, s.name, u.github || 'N/A', u.leetcode || 'N/A', u.hackerrank || 'N/A', null, null);
        });
        stmt.finalize(err => {
            if (err) return reject(err);
            resolve();
        });
    });
}

function updateStudentStats(rollNumber, stats, lastUpdated) {
    return new Promise((resolve, reject) => {
        db.run('UPDATE students SET stats = ?, lastUpdated = ? WHERE rollNumber = ?', [JSON.stringify(stats), lastUpdated, rollNumber], function (err) {
            if (err) return reject(err);
            resolve();
        });
    });
}

function getAllStudents() {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM students', (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}
// Helper to extract username from URL
function cleanUsername(input, platform) {
    if (!input || input === 'N/A') return 'N/A';
    
    // Remove trailing slashes
    let clean = input.replace(/\/+$/, '');
    
    try {
        if (input.startsWith('http')) {
            const url = new URL(clean);
            const pathParts = url.pathname.split('/').filter(p => p);
            
            if (platform === 'leetcode' && pathParts[0] === 'u') {
                return pathParts[1]; // /u/username
            }
            return pathParts[pathParts.length - 1]; // last part of path
        }
    } catch (e) {
        // If URL parsing fails, assume it's just the username
    }
    
    return clean;
}

// Helper function to fetch GitHub stats
async function getGitHubStats(rawUsername) {
    const username = cleanUsername(rawUsername, 'github');
    if (!username || username === 'N/A') return null;
    try {
        const response = await axios.get(`https://api.github.com/users/${username}`);
        return {
            repos: response.data.public_repos,
            followers: response.data.followers,
            contrib: response.data.public_gists + response.data.public_repos // Proxy
        };
    } catch (error) {
        console.error(`Error fetching GitHub stats for ${username}:`, error.message);
        return null;
    }
}

// Helper function to fetch LeetCode stats
async function getLeetCodeStats(rawUsername) {
    const username = cleanUsername(rawUsername, 'leetcode');
    if (!username || username === 'N/A') return null;
    try {
        const query = `
            query getUserProfile($username: String!) {
                matchedUser(username: $username) {
                    profile {
                        ranking
                    }
                    submitStats: submitStatsGlobal {
                        acSubmissionNum {
                            difficulty
                            count
                        }
                    }
                }
            }
        `;

        const response = await axios.post('https://leetcode.com/graphql', {
            query,
            variables: { username }
        }, {
            headers: {
                'Content-Type': 'application/json',
                'Referer': 'https://leetcode.com'
            }
        });

        const data = response.data.data.matchedUser;
        if (!data) return null;

        const solved = data.submitStats.acSubmissionNum.find(s => s.difficulty === 'All').count;
        
        return {
            ranking: data.profile.ranking,
            solved: solved,
            acceptance: 'N/A'
        };
    } catch (error) {
        console.error(`Error fetching LeetCode stats for ${username}:`, error.message);
        return null;
    }
}

// Helper function to fetch HackerRank stats
async function getHackerRankStats(rawUsername) {
    const username = cleanUsername(rawUsername, 'hackerrank');
    if (!username || username === 'N/A') return null;
    
    try {
        // Fetch profile data (internal API)
        const profileUrl = `https://www.hackerrank.com/rest/contests/master/hackers/${username}/profile`;
        const badgesUrl = `https://www.hackerrank.com/rest/hackers/${username}/badges`;
        
        const headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'application/json'
        };

        const [profileRes, badgesRes] = await Promise.allSettled([
            axios.get(profileUrl, { headers }),
            axios.get(badgesUrl, { headers })
        ]);

        let rank = 'N/A';
        let points = 0;
        let badgesStr = 'N/A';

        // Process Profile (Rank/Points often tricky, using level/tier if available)
        // HackerRank structure varies, but let's try to find something useful
        if (profileRes.status === 'fulfilled') {
            const data = profileRes.value.data;
            if (data && data.model) {
                // Not direct global rank, but we can show something else or just keep N/A if not found
                // Often 'leaderboard_rank' might be in specific contest data
            }
        }

        // Process Badges
        if (badgesRes.status === 'fulfilled') {
            const data = badgesRes.value.data;
            if (data && data.models) {
                const badges = data.models.map(b => `${b.badge_name} (${b.stars}★)`);
                badgesStr = badges.slice(0, 3).join(', ');

                // Use total stars across all badges as a numeric "points" value
                points = data.models.reduce(
                    (acc, curr) => acc + (curr.stars || curr.star_level || 0),
                    0
                );
            }
        }

        return {
            rank: 'N/A',
            points: points,
            badges: badgesStr
        };

    } catch (error) {
        console.error(`Error fetching HackerRank stats for ${username}:`, error.message);
        return {
            rank: 'N/A',
            points: 0,
            badges: 'N/A'
        };
    }
}

// API Endpoint to get specific student stats
app.get('/api/student/:rollNumber', async (req, res) => {
    const { rollNumber } = req.params;
    const row = await getStudentByRoll(rollNumber);
    if (!row) {
        return res.status(404).json({ error: 'Student not found' });
    }
    const student = {
        rollNumber: row.rollNumber,
        name: row.name,
        usernames: { github: row.github, leetcode: row.leetcode, hackerrank: row.hackerrank }
    };

    const [github, leetcode, hackerrank] = await Promise.all([
        getGitHubStats(student.usernames.github),
        getLeetCodeStats(student.usernames.leetcode),
        getHackerRankStats(student.usernames.hackerrank)
    ]);

    student.stats = {
        github: github || { repos: 'Error', contrib: '-', followers: '-' },
        leetcode: leetcode || { ranking: 'Error', solved: '-', acceptance: '-' },
        hackerrank: hackerrank || { rank: 'Error', points: '-', badges: '-' }
    };
    student.lastUpdated = new Date().toISOString();
    
    await updateStudentStats(student.rollNumber, student.stats, student.lastUpdated);

    res.json({
        name: student.name,
        rollNumber: student.rollNumber,
        stats: student.stats,
        lastUpdated: student.lastUpdated
    });
});

// API Endpoint to get all students (for Dashboard/Leaderboard)
app.get('/api/students', (req, res) => {
    getAllStudents()
        .then(rows => {
            const result = rows.map(r => ({
                rollNumber: r.rollNumber,
                name: r.name,
                usernames: { github: r.github, leetcode: r.leetcode, hackerrank: r.hackerrank },
                stats: r.stats ? JSON.parse(r.stats) : null,
                lastUpdated: r.lastUpdated || null
            }));
            res.json(result);
        })
        .catch(() => res.status(500).json({ error: 'Failed to load students' }));
});

// API Endpoint to add a new student
app.post('/api/students', (req, res) => {
    const key = req.headers['x-admin-key'];
    if (!key || key !== ADMIN_KEY) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    const newStudent = req.body;
    
    // Basic validation
    if (!newStudent.rollNumber || !newStudent.name) {
        return res.status(400).json({ error: 'Roll Number and Name are required' });
    }

    upsertStudent(newStudent)
        .then(() => {
            console.log(`Student ${newStudent.name} (${newStudent.rollNumber}) saved.`);
            res.json({ message: 'Student saved successfully' });
        })
        .catch(() => res.status(500).json({ error: 'Failed to save data' }));
});

// API Endpoint for Bulk Import
app.post('/api/students/bulk', (req, res) => {
    const newStudents = req.body;
    
    if (!Array.isArray(newStudents)) {
        return res.status(400).json({ error: 'Input must be an array of students' });
    }

    let addedCount = 0;
    let updatedCount = 0;

    newStudents.forEach(student => {
        if (!student.rollNumber || !student.name) return; // Skip invalid

        const existingIndex = STUDENTS.findIndex(s => s.rollNumber === student.rollNumber);
        if (existingIndex !== -1) {
            // Merge/Update existing
            STUDENTS[existingIndex] = { ...STUDENTS[existingIndex], ...student };
            updatedCount++;
        } else {
            // Add new
            // Ensure usernames object exists
            if (!student.usernames) student.usernames = { github: 'N/A', leetcode: 'N/A', hackerrank: 'N/A' };
            STUDENTS.push(student);
            addedCount++;
        }
    });

    try {
        fs.writeFileSync(studentsDataPath, JSON.stringify(STUDENTS, null, 4));
        console.log(`Bulk import: ${addedCount} added, ${updatedCount} updated.`);
        res.json({ message: `Import successful: ${addedCount} added, ${updatedCount} updated` });
    } catch (err) {
        console.error('Error saving bulk data:', err);
        res.status(500).json({ error: 'Failed to save data' });
    }
});

// Update endpoint (placeholder for specific platform updates if needed)
app.post('/api/update/:platform', async (req, res) => {
    const { platform } = req.params;
    // logic to force update or clear cache could go here
    res.json({ message: `Updated ${platform}` });
});

app.post('/api/students/bulk', (req, res) => {
    const key = req.headers['x-admin-key'];
    if (!key || key !== ADMIN_KEY) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    const newStudents = req.body;
    if (!Array.isArray(newStudents)) {
        return res.status(400).json({ error: 'Input must be an array of students' });
    }
    bulkUpsert(newStudents)
        .then(() => res.json({ message: 'Import successful' }))
        .catch(() => res.status(500).json({ error: 'Failed to save data' }));
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
