const axios = require('axios');

async function testAddStudent() {
    try {
        const payload = {
            rollNumber: "TEST001",
            name: "Test Student",
            department: "CSE A",
            usernames: {
                github: "testgit",
                leetcode: "testlc",
                hackerrank: "testhr"
            }
        };

        console.log("Attempting to add student...");
        const response = await axios.post('http://localhost:3000/api/students', payload, {
            headers: {
                'x-admin-key': 'admin',
                'Content-Type': 'application/json'
            }
        });

        console.log("Response Status:", response.status);
        console.log("Response Data:", response.data);
    } catch (error) {
        if (error.response) {
            console.error("Error Response:", error.response.status, error.response.data);
        } else {
            console.error("Error:", error.message);
        }
    }
}

testAddStudent();
