// =============================================
// app.js — WebSocket client + Chart.js logic
// =============================================

let subjectChart = null;
let gradeChart   = null;
let ws           = null;

// ── Auth check ───────────────────────────────
async function checkAuth() {
    const res  = await fetch('/api/me');
    const data = await res.json();
    if (!data.user) {
        window.location.href = '/index.html';
        return;
    }
    document.getElementById('sidebarUser').textContent  = data.user.username;
    document.getElementById('sidebarRole').textContent  = data.user.role;
    document.getElementById('avatarLetter').textContent = data.user.username[0].toUpperCase();
}

// ── WebSocket ────────────────────────────────
function connectWS() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);

    ws.onopen = () => {
        document.getElementById('wsDot').classList.add('connected');
        console.log('WebSocket connected');
    };

    ws.onclose = () => {
        document.getElementById('wsDot').classList.remove('connected');
        // Reconnect after 3 seconds
        setTimeout(connectWS, 3000);
    };

    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        if (msg.type === 'STATS_UPDATE') {
            updateCharts(msg.payload);
            updatePassRate(msg.payload.pass_fail);
            updateAvgScore(msg.payload.avg_score);
        }

        if (msg.type === 'GRADE_UPDATED') {
            showToast(`⚡ Grade updated: Score ${msg.payload.score} (${msg.payload.grade_letter}) pushed live`);
            loadStudents(); // refresh table
        }

        if (msg.type === 'STUDENTS_UPDATE') {
            renderStudents(msg.payload);
            showToast('👤 New student added and pushed live');
        }
    };
}

// ── Load initial data ────────────────────────
async function loadAll() {
    await checkAuth();
    await Promise.all([loadStats(), loadStudents(), loadDropdowns()]);
    connectWS();
}

async function loadStats() {
    const res  = await fetch('/api/stats');
    const data = await res.json();

    document.getElementById('statStudents').textContent = data.total_students;
    document.getElementById('statGrades').textContent   = data.total_grades;
    updateAvgScore(data.avg_score);
    updatePassRate(data.pass_fail);
    buildCharts(data);
}

function updateAvgScore(avg) {
    document.getElementById('statAvg').textContent = avg ?? '—';
}

function updatePassRate(pf) {
    if (!pf) return;
    const total = parseInt(pf.passed) + parseInt(pf.failed);
    const rate  = total > 0 ? Math.round((pf.passed / total) * 100) : 0;
    document.getElementById('statPass').textContent = rate + '%';
}

async function loadStudents() {
    const res  = await fetch('/api/students');
    const data = await res.json();
    renderStudents(data);
}

function renderStudents(students) {
    const tbody = document.getElementById('studentsTbody');
    if (!students.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="color:var(--muted);text-align:center;padding:2rem">No students yet.</td></tr>';
        return;
    }

    tbody.innerHTML = students.map(s => {
        const avg    = s.avg_score ?? '—';
        const letter = avg !== '—' ? getGradeLetter(avg) : '—';
        const pill   = letter !== '—' ? `<span class="pill pill-${letter}">${letter}</span>` : '—';
        return `
            <tr>
                <td><strong>${esc(s.full_name)}</strong></td>
                <td style="color:var(--muted)">${esc(s.class)}</td>
                <td>${avg}</td>
                <td>${pill}</td>
            </tr>
        `;
    }).join('');
}

async function loadDropdowns() {
    const [sRes, subRes] = await Promise.all([
        fetch('/api/students'),
        fetch('/api/subjects')
    ]);
    const students = await sRes.json();
    const subjects = await subRes.json();

    const sSel = document.getElementById('fStudent');
    const subSel = document.getElementById('fSubject');

    students.forEach(s => {
        const o = document.createElement('option');
        o.value = s.id;
        o.textContent = `${s.full_name} (${s.class})`;
        sSel.appendChild(o);
    });

    subjects.forEach(s => {
        const o = document.createElement('option');
        o.value = s.id;
        o.textContent = `${s.name} (${s.code})`;
        subSel.appendChild(o);
    });
}

// ── Charts ───────────────────────────────────
const CHART_DEFAULTS = {
    color: '#e4e8f5',
    grid:  'rgba(255,255,255,0.05)',
    font:  'Inter'
};

function buildCharts(data) {
    // Subject averages — bar chart
    const subCtx = document.getElementById('subjectChart').getContext('2d');
    subjectChart = new Chart(subCtx, {
        type: 'bar',
        data: {
            labels:   data.subject_averages.map(s => s.name),
            datasets: [{
                label: 'Average Score',
                data:  data.subject_averages.map(s => s.avg),
                backgroundColor: [
                    'rgba(79,142,247,0.7)', 'rgba(74,222,128,0.7)',
                    'rgba(251,191,36,0.7)', 'rgba(167,139,250,0.7)',
                    'rgba(248,113,113,0.7)','rgba(34,211,238,0.7)'
                ],
                borderRadius: 6,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                x: { ticks: { color: CHART_DEFAULTS.color, font: { size: 11 } }, grid: { color: CHART_DEFAULTS.grid } },
                y: { min: 0, max: 100, ticks: { color: CHART_DEFAULTS.color }, grid: { color: CHART_DEFAULTS.grid } }
            }
        }
    });

    // Grade distribution — doughnut
    const gradeCtx = document.getElementById('gradeChart').getContext('2d');
    gradeChart = new Chart(gradeCtx, {
        type: 'doughnut',
        data: {
            labels:   data.grade_distribution.map(g => `Grade ${g.grade_letter}`),
            datasets: [{
                data: data.grade_distribution.map(g => g.count),
                backgroundColor: ['#4ade80','#4f8ef7','#fbbf24','#a78bfa','#f87171'],
                borderWidth: 0,
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'bottom', labels: { color: CHART_DEFAULTS.color, padding: 14, font: { size: 11 } } }
            },
            cutout: '65%'
        }
    });
}

function updateCharts(payload) {
    if (subjectChart && payload.subject_averages) {
        subjectChart.data.labels = payload.subject_averages.map(s => s.name);
        subjectChart.data.datasets[0].data = payload.subject_averages.map(s => s.avg);
        subjectChart.update('active');
    }

    if (gradeChart && payload.grade_distribution) {
        gradeChart.data.labels = payload.grade_distribution.map(g => `Grade ${g.grade_letter}`);
        gradeChart.data.datasets[0].data = payload.grade_distribution.map(g => g.count);
        gradeChart.update('active');
    }
}

// ── Grade form ───────────────────────────────
function previewGrade() {
    const score   = parseFloat(document.getElementById('fScore').value);
    const preview = document.getElementById('gradePreview');
    if (isNaN(score) || score < 0 || score > 100) { preview.innerHTML = ''; return; }
    const letter = getGradeLetter(score);
    const colors = { A:'#4ade80', B:'#4f8ef7', C:'#fbbf24', D:'#a78bfa', F:'#f87171' };
    preview.innerHTML = `<span class="grade-preview" style="background:${colors[letter]}22;color:${colors[letter]}">Grade: ${letter}</span>`;
}

async function submitGrade() {
    const student_id = document.getElementById('fStudent').value;
    const subject_id = document.getElementById('fSubject').value;
    const score      = document.getElementById('fScore').value;
    const term       = document.getElementById('fTerm').value;

    if (!student_id || !subject_id || score === '') {
        showToast('⚠ Please fill in all fields.', true);
        return;
    }

    const res  = await fetch('/api/grades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id, subject_id, score, term })
    });
    const data = await res.json();

    if (data.success) {
        document.getElementById('fScore').value = '';
        document.getElementById('gradePreview').innerHTML = '';
        showToast(`✅ Grade saved — ${data.grade_letter} — broadcasting live!`);
    } else {
        showToast('⚠ ' + (data.error || 'Failed to save.'), true);
    }
}

// ── Helpers ──────────────────────────────────
function getGradeLetter(score) {
    if (score >= 80) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    if (score >= 50) return 'D';
    return 'F';
}

function esc(str) {
    return String(str)
        .replace(/&/g,'&amp;').replace(/</g,'&lt;')
        .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function showToast(msg, isError = false) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.style.borderLeftColor = isError ? 'var(--danger)' : 'var(--success)';
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3500);
}

function scrollToSection(id) {
    document.getElementById(id).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function doLogout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/index.html';
}

// ── Boot ─────────────────────────────────────
loadAll();
