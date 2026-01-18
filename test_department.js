const axios = require('axios');

async function testDepartmentFeature() {
    const SERVER_URL = 'http://localhost:3000';
    
    // 1. Add student with department
    const student = {
        rollNumber: 'DEPT_TEST_001',
        name: 'Department Test Student',
        department: 'CSE',
        usernames: { github: 'depttest' }
    };

    try {
        console.log('Adding student with department...');
        await axios.post(`${SERVER_URL}/api/students`, student, {
            headers: { 'x-admin-key': 'admin' }
        });

        // 2. Fetch student and check department
        console.log('Fetching student...');
        const res = await axios.get(`${SERVER_URL}/api/students`);
        const savedStudent = res.data.find(s => s.rollNumber === 'DEPT_TEST_001');

        if (savedStudent && savedStudent.department === 'CSE') {
            console.log('✅ Success: Student saved with department CSE');
        } else {
            console.log('❌ Failed: Department not saved or incorrect.', savedStudent);
        }

    } catch (err) {
        console.error('Error:', err.message);
    }
}

testDepartmentFeature();
