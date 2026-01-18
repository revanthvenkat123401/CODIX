const axios = require('axios');

async function testBulkAdd() {
    try {
        const payload = [
            {
                rollNumber: "TEST002",
                name: "Bulk Student 1",
                department: "CSE B",
                usernames: { github: "bulk1" }
            },
            {
                rollNumber: "TEST003",
                name: "Bulk Student 2",
                department: "ECE A",
                usernames: { github: "bulk2" }
            }
        ];

        console.log("Attempting bulk import...");
        const response = await axios.post('http://localhost:3000/api/students/bulk', payload, {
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

testBulkAdd();
