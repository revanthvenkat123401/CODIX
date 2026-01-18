const axios = require('axios');

async function trigger() {
    const API_URL = 'http://localhost:3001/api'; // Use 3001 for testing
    const ADMIN_KEY = 'admin';

    const student = {
        rollNumber: 'testUserLog',
        name: 'Test Log User',
        department: 'CSE',
        usernames: {
            github: 'torvalds',
            leetcode: 'neal_wu', // Known active user
            hackerrank: 'shashank21j'
        }
    };

    try {
        console.log('1. Deleting test student if exists...');
        await axios.delete(`${API_URL}/student/${student.rollNumber}`, { headers: { 'x-admin-key': ADMIN_KEY } }).catch(e => { });

        console.log('2. Adding test student...');
        await axios.post(`${API_URL}/students`, student, { headers: { 'x-admin-key': ADMIN_KEY } });

        console.log('3. Fetching student (Triggers stats fetch)...');
        // The first fetch triggers the background update/wait?
        // In server.js: 
        // if (!row.stats) { await Promise.all(...); update...; }
        // So the first request waits for the stats.
        const res = await axios.get(`${API_URL}/student/${student.rollNumber}`);

        console.log('Fetch complete.');
        const stats = res.data.stats;
        console.log('Stats received:', JSON.stringify(stats, null, 2));

    } catch (e) {
        console.error('Error:', e.message);
        if (e.response) console.error('Response data:', e.response.data);
    }
}

trigger();
