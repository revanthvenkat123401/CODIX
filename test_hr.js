const axios = require('axios');
const cheerio = require('cheerio');

async function testHackerRank(username) {
    try {
        console.log(`Fetching ${username}...`);
        const response = await axios.get(`https://www.hackerrank.com/${username}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
        });

        const $ = cheerio.load(response.data);

        // Try API
        console.log('Trying API...');
        const apiRes = await axios.get(`https://www.hackerrank.com/rest/contests/master/hackers/${username}/profile`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
        });
        console.log('API Response Status:', apiRes.status);
        console.log('API Data Keys:', Object.keys(apiRes.data));
        if (apiRes.data.model) {
            console.log('Model Data:', apiRes.data.model);
        }

    } catch (e) {
        console.log('Error:', e.message);
    }
}

testHackerRank('shashank21j');
