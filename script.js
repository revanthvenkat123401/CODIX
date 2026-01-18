// Fetch student data from backend
async function fetchStudentStats(rollNumber) {
    try {
        const response = await fetch(`/api/student/${rollNumber}`);
        if (!response.ok) {
            if (response.status === 404) {
                return { error: 'Student not found' };
            }
            throw new Error('Network response was not ok');
        }
        const data = await response.json();
        return data;
    } catch (error) {
        console.error('Error fetching student stats:', error);
        return { error: 'Failed to fetch data' };
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Optional: Load default or clear state
});

async function searchStudent() {
    const rollNumberInput = document.getElementById('roll-number');
    const rollNumber = rollNumberInput.value.trim();
    
    const errorMessage = document.getElementById('error-message');
    const studentInfo = document.getElementById('student-info');
    
    // Reset UI
    errorMessage.style.display = 'none';
    studentInfo.style.display = 'none';
    document.getElementById('main-content').style.display = 'none';
    resetStats();

    if (!rollNumber) {
        showError('Please enter a roll number');
        return;
    }

    // Show loading state (optional, can be improved)
    document.getElementById('student-name').textContent = 'Loading...';
    studentInfo.style.display = 'block';

    const data = await fetchStudentStats(rollNumber);
    
    if (data.error) {
        studentInfo.style.display = 'none';
        showError(data.error);
        return;
    }

    // Update UI with student data
    document.getElementById('student-name').textContent = data.name;
    document.getElementById('student-roll').textContent = data.rollNumber;
    studentInfo.style.display = 'block';
    document.getElementById('main-content').style.display = 'block';

    // HackerRank
    document.getElementById('hr-badges').textContent = data.stats.hackerrank.badges || 'N/A';

    // LeetCode
    document.getElementById('lc-ranking').textContent = data.stats.leetcode.ranking || 'N/A';
    document.getElementById('lc-solved').textContent = data.stats.leetcode.solved || 'N/A';
    document.getElementById('lc-acceptance').textContent = data.stats.leetcode.acceptance || 'N/A';

    // GitHub
    document.getElementById('gh-repos').textContent = data.stats.github.repos || 'N/A';
    document.getElementById('gh-contrib').textContent = data.stats.github.contrib || 'N/A';
    document.getElementById('gh-followers').textContent = data.stats.github.followers || 'N/A';
}

function resetStats() {
    const ids = ['hr-badges', 'lc-ranking', 'lc-solved', 'lc-acceptance', 'gh-repos', 'gh-contrib', 'gh-followers'];
    ids.forEach(id => document.getElementById(id).textContent = '-');
}

function showError(msg) {
    const el = document.getElementById('error-message');
    el.textContent = msg;
    el.style.display = 'block';
}
