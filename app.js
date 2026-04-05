// Setup Supabase Client (via CDN Global)
const supabaseUrl = window.ENV.SUPABASE_URL;
const supabaseKey = window.ENV.SUPABASE_ANON_KEY;
const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);

// --- State Variables ---
let currentUser = null;
let currentLearnerData = null;

// Quiz State
let activeQuiz = null;
let quizQuestions = [];
let quizTimerInterval = null;
let quizTimeRemaining = 0; // in seconds

// Admin State
let showAdmin = false;

// --- DOM Elements ---
const appDiv = document.getElementById('app');
const notificationContainer = document.getElementById('notification-container');
const quizOverlay = document.getElementById('quiz-overlay');
const quizContent = document.getElementById('quiz-content');
const quizTimer = document.getElementById('quiz-timer');
const quizProgress = document.getElementById('quiz-progress');

// --- Notification System ---
function showNotification(message, type = 'success') {
    const notif = document.createElement('div');
    notif.className = `notification ${type}`;
    notif.innerText = message;
    notificationContainer.appendChild(notif);
    setTimeout(() => {
        notif.style.animation = 'slideInRight 0.3s ease-in reverse forwards';
        setTimeout(() => notif.remove(), 300);
    }, 4000);
}

// --- Initialize Application ---
async function init() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    handleAuthChange(session);

    supabaseClient.auth.onAuthStateChange((_event, session) => {
        handleAuthChange(session);
    });
    
    document.getElementById('quiz-submit-btn').addEventListener('click', submitQuiz);
}

async function handleAuthChange(session) {
    if (session) {
        currentUser = session.user;
        // Fetch Learner details
        const { data, error } = await supabaseClient
            .from('learner')
            .select('*')
            .eq('learner_id', currentUser.id)
            .single();
            
        if (data) {
            currentLearnerData = data;
        }

        renderDashboard();
    } else {
        currentUser = null;
        currentLearnerData = null;
        renderAuth();
    }
}

// --- Auth UI (Login / Register) ---
function renderAuth(isLogin = true) {
    appDiv.innerHTML = `
        <div class="auth-container">
            <div class="auth-header">
                <h1>SkillHub</h1>
                <p>${isLogin ? 'Welcome back! Log in to continue learning.' : 'Create an account to start your journey.'}</p>
            </div>
            
            <form id="auth-form">
                ${!isLogin ? `
                    <div class="input-group">
                        <label>Account Type</label>
                        <select id="role-select" onchange="document.getElementById('passcode-group').style.display = this.value === 'owner' ? 'block' : 'none'">
                            <option value="learner">Learner</option>
                            <option value="owner">Platform Owner (Admin)</option>
                        </select>
                    </div>
                    <div class="input-group" id="passcode-group" style="display: none;">
                        <label>Owner Passcode</label>
                        <input type="password" id="owner-passcode" placeholder="Enter secret passcode">
                    </div>
                    <div class="input-group">
                        <label>Full Name</label>
                        <input type="text" id="name" required placeholder="John Doe" autocomplete="name">
                    </div>
                ` : ''}
                <div class="input-group">
                    <label>Email Address</label>
                    <input type="email" id="email" required placeholder="name@example.com" autocomplete="email">
                </div>
                <div class="input-group">
                    <label>Password</label>
                    <input type="password" id="password" required placeholder="••••••••">
                </div>
                
                <button type="submit" class="btn">${isLogin ? 'Sign In' : 'Create Account'}</button>
            </form>
            
            <div class="toggle-auth">
                ${isLogin 
                    ? `Don't have an account? <span id="toggle-btn">Sign up</span>` 
                    : `Already have an account? <span id="toggle-btn">Log in</span>`}
            </div>
        </div>
    `;

    document.getElementById('toggle-btn').addEventListener('click', () => {
        renderAuth(!isLogin);
    });

    document.getElementById('auth-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const submitBtn = e.target.querySelector('button');
        
        submitBtn.innerText = 'Please wait...';
        submitBtn.disabled = true;

        let res;
        if (isLogin) {
            res = await supabaseClient.auth.signInWithPassword({ email, password });
        } else {
            const name = document.getElementById('name').value;
            const role = document.getElementById('role-select').value;
            const passcode = document.getElementById('owner-passcode').value;
            
            if (role === 'owner') {
                const VALID_OWNERS = [
                    { name: 'Thasni', email: 'thasni@gmail.com', password: 'Thasni@123' },
                    { name: 'Rahana', email: 'rahana@gmail.com', password: 'Rahana@123' },
                    { name: 'Steena', email: 'steena@gmail.com', password: 'Steena@123' }
                ];

                if (passcode !== 'OWNER2026!') {
                    showNotification("Invalid owner passcode!", "error");
                    submitBtn.innerText = 'Create Account';
                    submitBtn.disabled = false;
                    return;
                }

                const isAuthorized = VALID_OWNERS.some(o => 
                    o.email.toLowerCase() === email.toLowerCase() &&
                    o.password === password &&
                    o.name.toLowerCase() === name.toLowerCase()
                );

                if (!isAuthorized) {
                    showNotification("Unrecognized owner credentials! Access denied.", "error");
                    submitBtn.innerText = 'Create Account';
                    submitBtn.disabled = false;
                    return;
                }
            }

            res = await supabaseClient.auth.signUp({
                email, 
                password,
                options: {
                    data: { full_name: name, role: role }
                }
            });
        }

        if (res.error) {
            showNotification(res.error.message, 'error');
        } else {
            showNotification(isLogin ? 'Successfully logged in!' : 'Account created successfully! Please check your email to verify if required.');
        }
        
        submitBtn.innerText = isLogin ? 'Sign In' : 'Create Account';
        submitBtn.disabled = false;
    });
}


// --- Dashboard UI Routing ---
async function renderDashboard() {
    if (currentLearnerData && currentLearnerData.role === 'owner') {
        return renderOwnerDashboard();
    }
    return renderLearnerDashboard();
}

async function renderLearnerDashboard() {
    appDiv.innerHTML = `
        <div class="dashboard-nav">
            <h2>Welcome, ${currentLearnerData ? currentLearnerData.name : 'Student'}! 👋</h2>
            <div class="user-info">
                <span>${currentUser.email}</span>
                <button id="logout-btn" class="btn btn-secondary" style="width: auto; padding: 0.5rem 1rem;">Log Out</button>
            </div>
        </div>
        
        <div id="study-assistant-container"></div>
        
        <div class="dashboard-grid">
            <!-- Left Column: Generator -->
            <div class="card delay-1">
                <div class="card-header">
                    <h3>Design Your Assessment & Path 🚀</h3>
                </div>
                <form id="generator-form">
                    <div class="input-group">
                        <label>Select Skill</label>
                        <select id="gen-skill" required>
                            <option value="">Loading skills...</option>
                        </select>
                    </div>
                    <div class="input-group">
                        <label>Target Difficulty</label>
                        <select id="gen-difficulty" required>
                            <option value="Beginner">Beginner</option>
                            <option value="Intermediate">Intermediate</option>
                            <option value="Advanced">Advanced</option>
                        </select>
                    </div>
                    <hr style="border: 0; border-top: 1px solid var(--border-color); margin: 1.5rem 0;">
                    <h4 style="margin-bottom: 1rem; color: var(--text-secondary);">Assessment & Path Rules</h4>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                        <div class="input-group">
                            <label>Quiz Questions</label>
                            <input type="number" id="gen-questions" min="1" max="50" value="5" required>
                        </div>
                        <div class="input-group">
                            <label>Quiz Time Limit (Mins)</label>
                            <input type="number" id="gen-time" min="1" max="120" value="10" required>
                        </div>
                    </div>
                    
                    <div class="input-group" style="margin-top: 0.5rem;">
                        <label>Target Path Hours (For Path Generation)</label>
                        <input type="number" id="gen-path-time" min="1" max="100" value="20" required>
                    </div>
                    
                    <div style="display: flex; gap: 1rem; margin-top: 1rem; flex-wrap: wrap;">
                        <button type="button" id="btn-gen-quiz" class="btn" style="flex: 1;">Generate Assessment</button>
                        <button type="button" id="btn-gen-path" class="btn" style="flex: 1; background: var(--secondary-color);">Generate Path</button>
                    </div>
                </form>
            </div>

            <!-- Right Column: My Profile -->
            <div class="card delay-2">
                <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                    <h3>My Enrollments (Paths)</h3>
                    <button onclick="loadMyPaths()" class="btn btn-secondary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;">Refresh</button>
                </div>
                <div class="item-list" id="my-paths-list" style="margin-bottom: 2rem;">
                    <p style="color: var(--text-secondary); text-align: center;">Loading...</p>
                </div>

                <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                    <h3>My Pending Assessments</h3>
                    <button onclick="loadMyAssessments()" class="btn btn-secondary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;">Refresh</button>
                </div>
                <div class="item-list" id="my-assessments-list" style="margin-bottom: 2rem;">
                    <p style="color: var(--text-secondary); text-align: center;">Loading...</p>
                </div>
                
                <div class="card-header">
                    <h3>My Completed Assessments</h3>
                </div>
                <div class="item-list" id="my-history-list">
                    <p style="color: var(--text-secondary); text-align: center;">No history yet.</p>
                </div>
            </div>

            </div>
        </div>
    `;

    document.getElementById('logout-btn').addEventListener('click', async () => {
        await supabaseClient.auth.signOut();
    });

    await populateGeneratorDropdown();
    await loadMyAssessments();
    await loadMyPaths();
    // await loadStudyAssistant();
    
    // Attach form listeners to dual buttons
    document.getElementById('btn-gen-quiz').addEventListener('click', async (e) => {
        e.preventDefault();
        const skill_id = document.getElementById('gen-skill').value;
        const questions = parseInt(document.getElementById('gen-questions').value);
        const time_mins = parseInt(document.getElementById('gen-time').value);
        
        if (!skill_id) return showNotification("Please select a skill first", "error");

        const submitBtn = e.target;
        submitBtn.disabled = true;
        submitBtn.innerText = "Generating...";

        const { error: asmError } = await supabaseClient
            .from('user_assessment')
            .insert([{
                learner_id: currentUser.id,
                skill_id: skill_id,
                max_questions: questions,
                time_limit_mins: time_mins
            }]);

        submitBtn.disabled = false;
        submitBtn.innerText = "Generate Assessment";

        if (asmError) showNotification(asmError.message, "error");
        else {
            showNotification("Assessment generated!", "success");
            loadMyAssessments();
        }
    });

    document.getElementById('btn-gen-path').addEventListener('click', async (e) => {
        e.preventDefault();
        const skill_id = document.getElementById('gen-skill').value;
        const difficulty = document.getElementById('gen-difficulty').value;
        const targetHours = parseInt(document.getElementById('gen-path-time').value);
        
        if (!skill_id) return showNotification("Please select a skill", "error");

        const submitBtn = e.target;
        submitBtn.disabled = true;
        submitBtn.innerText = "Generating...";

        await generatePathLogic(skill_id, difficulty, targetHours);

        submitBtn.disabled = false;
        submitBtn.innerText = "Generate Path";
    });

    attachAdminFormListeners();
}

async function populateGeneratorDropdown() {
    const genSkill = document.getElementById('gen-skill');
    if (!genSkill) return;

    const { data: skills } = await supabaseClient.from('skill').select('*').order('category', { ascending: true });
    if (skills) {
        let optionsHtml = '<option value="">Select a Skill...</option>';
        skills.forEach(s => {
            optionsHtml += `<option value="${s.skill_id}">${s.category}: ${s.skill_name}</option>`;
        });
        genSkill.innerHTML = optionsHtml;
    }
}

async function populateAdminDropdowns() {
    const pathSkill = document.getElementById('admin-path-skill');
    const qSkill = document.getElementById('admin-q-skill');
    
    const { data: skills } = await supabaseClient.from('skill').select('*').order('skill_name');
    if (skills) {
        let opts = '<option value="">Select Skill...</option>' + 
            skills.map(s => `<option value="${s.skill_id}">${s.skill_name}</option>`).join('');
        if (pathSkill) pathSkill.innerHTML = opts;
        if (qSkill) qSkill.innerHTML = opts;
    }
}

function attachAdminFormListeners() {
    document.getElementById('form-create-skill')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const skill_name = document.getElementById('admin-skill-name').value;
        const category = document.getElementById('admin-skill-cat').value;
        
        const { error } = await supabaseClient.from('skill').insert([{ skill_name, category }]);
        if(error) return showNotification(error.message, 'error');
        showNotification('Skill created!');
        e.target.reset();
        populateGeneratorDropdown();
        populateAdminDropdowns();
    });

    document.getElementById('form-create-path')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const skill_id = document.getElementById('admin-path-skill').value;
        const title = document.getElementById('admin-path-title').value;
        const diff = document.getElementById('admin-path-diff').value;
        const dur = document.getElementById('admin-path-dur').value;
        
        const { error } = await supabaseClient.from('path_template').insert([{ 
            skill_id, title, difficulty_level: diff, base_duration_hours: dur 
        }]);
        if(error) return showNotification(error.message, 'error');
        showNotification('Template created!');
        e.target.reset();
    });

    document.getElementById('form-create-question')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const insertObj = {
            skill_id: document.getElementById('admin-q-skill').value,
            difficulty_level: document.getElementById('admin-q-diff').value,
            question_text: document.getElementById('admin-q-text').value,
            option_a: document.getElementById('admin-q-a').value,
            option_b: document.getElementById('admin-q-b').value,
            option_c: document.getElementById('admin-q-c').value,
            option_d: document.getElementById('admin-q-d').value,
            correct_option: document.getElementById('admin-q-correct').value
        };
        const { error } = await supabaseClient.from('question_bank').insert([insertObj]);
        if(error) return showNotification(error.message, 'error');
        showNotification('Question added to bank!');
        e.target.reset();
    });
}

window.loadMyAssessments = async () => {
    const listPending = document.getElementById('my-assessments-list');
    const listHistory = document.getElementById('my-history-list');

    const { data: assessments, error } = await supabaseClient
        .from('user_assessment')
        .select('*, skill(*)')
        .eq('learner_id', currentUser.id)
        .order('created_at', { ascending: false });

    if (error) {
        listPending.innerHTML = `<p style="color: var(--error);">Error loading assessments</p>`;
        return;
    }

    const pending = assessments.filter(a => a.score === null);
    const history = assessments.filter(a => a.score !== null);

    // Render Pending
    if (pending.length === 0) {
        listPending.innerHTML = `<p style="color: var(--text-secondary); text-align: center;">No pending assessments.</p>`;
    } else {
        listPending.innerHTML = '';
        pending.forEach(asm => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.innerHTML = `
                <div class="item-info">
                    <h4 style="color: var(--primary-color);">${asm.skill?.skill_name}</h4>
                    <p>${asm.max_questions} Questions • ${asm.time_limit_mins} Mins Limit</p>
                </div>
                <button class="btn" style="width: auto; padding: 0.5rem 1rem;" onclick="startQuiz('${asm.user_assessment_id}', '${asm.skill_id}', ${asm.max_questions}, ${asm.time_limit_mins})">Take Assessment</button>
            `;
            listPending.appendChild(item);
        });
    }

    // Render History
    if (history.length === 0) {
        listHistory.innerHTML = `<p style="color: var(--text-secondary); text-align: center;">No completed assessments.</p>`;
    } else {
        listHistory.innerHTML = '';
        
        // Group by Skill
        const skillGroups = {};
        history.forEach(asm => {
            const sid = asm.skill_id;
            if (!skillGroups[sid]) {
                skillGroups[sid] = {
                    skillName: asm.skill?.skill_name,
                    assessments: [],
                    totalScore: 0,
                    totalQuestions: 0
                };
            }
            skillGroups[sid].assessments.push(asm);
            skillGroups[sid].totalScore += asm.score;
            skillGroups[sid].totalQuestions += asm.max_questions;
        });

        // Helper to format date
        const formatDate = (dateStr) => {
            return new Date(dateStr).toLocaleString(undefined, {
                year: 'numeric', month: 'short', day: 'numeric',
                hour: '2-digit', minute:'2-digit'
            });
        };

        // Render Skill Cards
        Object.values(skillGroups).forEach(group => {
            const perc = (group.totalScore / group.totalQuestions) * 100;
            let grade = 'F';
            let badgeClass = 'fail';

            if (perc >= 90) { grade = 'A'; badgeClass = 'pass'; }
            else if (perc >= 80) { grade = 'B'; badgeClass = 'pass'; }
            else if (perc >= 70) { grade = 'C'; badgeClass = 'warning'; }
            else if (perc >= 60) { grade = 'D'; badgeClass = 'warning'; }

            const card = document.createElement('div');
            card.className = 'card delay-1 card-body';
            card.style.marginBottom = '1.5rem';
            
            let timelineHtml = group.assessments.map(asm => `
                <div style="display: flex; justify-content: space-between; padding: 0.75rem 0; border-bottom: 1px solid var(--border-color); font-size: 0.9rem;">
                    <span>📅 ${formatDate(asm.created_at)}</span>
                    <strong style="color: ${asm.score >= (asm.max_questions / 2) ? 'var(--primary-color)' : 'var(--error)'}">
                        ${asm.score} / ${asm.max_questions} pts
                    </strong>
                </div>
            `).join('');

            card.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem;">
                    <div>
                        <h4 style="margin: 0; color: var(--primary-color);">${group.skillName} Proficiency</h4>
                        <p style="margin: 0.25rem 0 0 0; font-size: 0.85rem; color: var(--text-secondary);">
                            Cumulative Score: ${group.totalScore} out of ${group.totalQuestions}
                        </p>
                    </div>
                    <div style="text-align: center;">
                        <div class="badge ${badgeClass}" style="font-size: 1.2rem; padding: 0.5rem 1rem;">
                            Grade ${grade}
                        </div>
                    </div>
                </div>
                <div style="background: #fdfcfb; border: 1px solid var(--border-color); border-radius: 8px; padding: 0.75rem 1.25rem; margin-top: 1.5rem;">
                    <p style="margin: 0 0 0.5rem 0; font-size: 0.8rem; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 1px;">Assessment History</p>
                    ${timelineHtml}
                </div>
            `;
            listHistory.appendChild(card);
        });
    }
}

// --- Assessment Engine ---
window.startQuiz = async (userAssessmentId, skillId, maxQuestions, timeMins) => {
    // Show Loading
    showNotification("Fetching questions...", "success");

    // Fetch pool of questions from question bank (up to 100 for safety, though seeds have ~30)
    const { data: questionPool, error } = await supabaseClient
        .from('question_bank')
        .select('*')
        .eq('skill_id', skillId)
        .limit(100); 

    if (error || !questionPool || questionPool.length === 0) {
        return showNotification("Not enough questions in bank for this skill yet.", "error");
    }

    // Shuffle the pool using Fisher-Yates and select maxQuestions
    const shuffled = [...questionPool];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const selectedQuestions = shuffled.slice(0, maxQuestions);

    activeQuiz = {
        userAssessmentId,
        skillId,
        maxQuestions,
        timeMins,
        questions: selectedQuestions
    };

    renderQuizUI();
};

function renderQuizUI() {
    quizOverlay.style.display = 'flex';
    quizContent.innerHTML = '';
    
    // Setup timer
    quizTimeRemaining = activeQuiz.timeMins * 60;
    updateTimerDisplay();
    quizProgress.innerText = `0 of ${activeQuiz.questions.length} Answered`;

    // Render questions
    activeQuiz.questions.forEach((q, index) => {
        const div = document.createElement('div');
        div.className = 'question-block delay-1';
        div.innerHTML = `
            <div class="question-text">${index + 1}. ${q.question_text}</div>
            <div class="options-grid">
                <label class="option-label">
                    <input type="radio" name="q_${q.question_id}" value="A">
                    <span>A) ${q.option_a}</span>
                </label>
                <label class="option-label">
                    <input type="radio" name="q_${q.question_id}" value="B">
                    <span>B) ${q.option_b}</span>
                </label>
                <label class="option-label">
                    <input type="radio" name="q_${q.question_id}" value="C">
                    <span>C) ${q.option_c}</span>
                </label>
                <label class="option-label">
                    <input type="radio" name="q_${q.question_id}" value="D">
                    <span>D) ${q.option_d}</span>
                </label>
            </div>
        `;
        quizContent.appendChild(div);
        
        // Listeners for progress
        const inputs = div.querySelectorAll('input');
        inputs.forEach(inp => inp.addEventListener('change', updateProgress));
    });

    // Start timer
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    quizTimerInterval = setInterval(() => {
        quizTimeRemaining--;
        updateTimerDisplay();
        if (quizTimeRemaining <= 0) {
            clearInterval(quizTimerInterval);
            submitQuiz(null, true);
        }
    }, 1000);
}

function updateProgress() {
    const answeredCount = [...quizContent.querySelectorAll('.question-block')].filter(block => 
        block.querySelector('input:checked')
    ).length;
    quizProgress.innerText = `${answeredCount} of ${activeQuiz.questions.length} Answered`;
}

function updateTimerDisplay() {
    const m = Math.floor(quizTimeRemaining / 60).toString().padStart(2, '0');
    const s = (quizTimeRemaining % 60).toString().padStart(2, '0');
    quizTimer.innerText = `${m}:${s}`;
    
    if (quizTimeRemaining < 60) {
        quizTimer.classList.add('warning');
    } else {
        quizTimer.classList.remove('warning');
    }
}

async function submitQuiz(e = null, autoSubmit = false) {
    if(e) e.preventDefault();
    if(quizTimerInterval) clearInterval(quizTimerInterval);

    // Grade Assessment
    let score = 0;
    activeQuiz.questions.forEach(q => {
        const selected = document.querySelector(`input[name="q_${q.question_id}"]:checked`);
        if (selected && selected.value === q.correct_option) {
            score++;
        }
    });

    // Close Overlay
    quizOverlay.style.display = 'none';

    // Show Results Modal temporarily
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>${autoSubmit ? "Time's Up!" : "Assessment Complete!"}</h2>
            <p>You scored:</p>
            <div class="modal-score">${score} / ${activeQuiz.questions.length}</div>
            <p style="margin-bottom: 2rem;">${score >= (activeQuiz.questions.length/2) ? "Great job! You've passed." : "Keep studying and try again soon!"}</p>
            <button class="btn" id="close-modal-btn">Return to Dashboard</button>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('close-modal-btn').addEventListener('click', () => {
        modal.remove();
        loadMyAssessments();
    });

    // Save to DB
    const { error } = await supabaseClient
        .from('user_assessment')
        .update({ score: score })
        .eq('user_assessment_id', activeQuiz.userAssessmentId);

    if(error) showNotification("Failed to save score to database.", "error");

    activeQuiz = null;
}

async function loadMyPaths() {
    const list = document.getElementById('my-paths-list');
    if (!list) return;

    // Fetch paths and their nested modules
    const { data: pathData, error: pathError } = await supabaseClient
        .from('user_path')
        .select(`
            *,
            path_template(title, skill_id),
            user_path_module(
                module_id,
                is_completed,
                path_module(module_title, duration_hours, is_core)
            )
        `)
        .eq('learner_id', currentUser.id)
        .order('enrollment_date', { ascending: false });

    if (pathError) {
        list.innerHTML = `<p style="color: red;">Error: ${pathError.message}</p>`;
        return;
    }

    if (!pathData || pathData.length === 0) {
        list.innerHTML = `<p style="color: var(--text-secondary); text-align: center;">No enrollments yet. Generate a path!</p>`;
        return;
    }

    // Fetch assessments to calculate Mastery Tracker
    const { data: asmData } = await supabaseClient
        .from('user_assessment')
        .select('skill_id, score, max_questions')
        .eq('learner_id', currentUser.id)
        .not('score', 'is', null);

    // Calculate aggregated scores by skill
    const skillScores = {};
    if (asmData) {
        asmData.forEach(a => {
            if (!skillScores[a.skill_id]) skillScores[a.skill_id] = { earned: 0, total: 0 };
            skillScores[a.skill_id].earned += a.score;
            skillScores[a.skill_id].total += a.max_questions;
        });
    }

    list.innerHTML = pathData.map(p => {
        const sid = p.path_template?.skill_id;
        
        // Compute Mastery Level SVG
        let masteryBadgeHtml = `<span class="badge">Mastery: Not Assessed</span>`;
        if (sid && skillScores[sid] && skillScores[sid].total > 0) {
            const perc = (skillScores[sid].earned / skillScores[sid].total) * 100;
            let grade = 'F';
            let bClass = 'fail';
            if (perc >= 90) { grade = 'A'; bClass = 'pass'; }
            else if (perc >= 80) { grade = 'B'; bClass = 'pass'; }
            else if (perc >= 70) { grade = 'C'; bClass = 'warning'; }
            else if (perc >= 60) { grade = 'D'; bClass = 'warning'; }
            
            const circum = 2 * Math.PI * 26;
            const offset = (circum - (perc / 100) * circum) || 0;
            
            masteryBadgeHtml = `
            <div style="display: flex; flex-direction: column; align-items: center;">
                <div class="progress-ring ${grade}">
                    <svg viewBox="0 0 60 60">
                        <circle class="progress-ring-circle-bg" cx="30" cy="30" r="26"></circle>
                        <circle class="progress-ring-circle" cx="30" cy="30" r="26" stroke-dasharray="${circum} ${circum}" stroke-dashoffset="${offset}"></circle>
                    </svg>
                    <div class="progress-text">${Math.round(perc)}%</div>
                </div>
                <span style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 0.25rem;">Grade ${grade}</span>
            </div>
            `;
        }

        // Render checklist of modules
        let checklistHtml = '';
        if (p.user_path_module && p.user_path_module.length > 0) {
            checklistHtml = `<div style="margin-top: 1.5rem; background: var(--surface-hover); padding: 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-color);">
                <p style="font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase;">Module Checklist</p>
            `;
            p.user_path_module.forEach(upm => {
                const isChecked = upm.is_completed ? 'checked' : '';
                const title = upm.path_module?.module_title || 'Module';
                const hrs = upm.path_module?.duration_hours || 0;
                const isCore = upm.path_module?.is_core ? '<span style="color:var(--primary-color);">★</span>' : '';

                checklistHtml += `
                    <label class="checklist-item">
                        <input type="checkbox" ${isChecked} onchange="toggleModule('${p.user_path_id}', ${upm.module_id}, this.checked)">
                        <span style="font-size: 0.9rem; flex: 1; ${isChecked ? 'text-decoration: line-through; opacity: 0.6;' : ''}">
                            ${isCore} ${title} (${hrs}h)
                        </span>
                    </label>
                `;
            });
            checklistHtml += `</div>`;
        }

        return `
            <div class="card delay-1 card-body" style="margin-bottom: 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <h4 style="margin: 0; color: var(--primary-color);">${p.path_template?.title || 'Custom Path'}</h4>
                    ${masteryBadgeHtml}
                </div>
                <div class="item-meta" style="margin-top: 0.5rem;">
                    <span>⏱ Trimmed Target: ${p.total_duration} hrs</span>
                </div>
                ${checklistHtml}
            </div>
        `;
    }).join('');
}

window.toggleModule = async (pathId, moduleId, isCompleted) => {
    const { error } = await supabaseClient
        .from('user_path_module')
        .update({ is_completed: isCompleted })
        .eq('user_path_id', pathId)
        .eq('module_id', moduleId);
        
    if (error) {
        showNotification("Failed to update module.", "error");
        console.error(error);
    } else {
        loadMyPaths(); // Re-render to update strikethrough UI
    }
};

async function generatePathLogic(skill_id, difficulty, targetHours) {
    // 1. Find Path Template
    const { data: templates } = await supabaseClient
        .from('path_template')
        .select('*')
        .eq('skill_id', skill_id)
        .eq('difficulty_level', difficulty);
    
    if (!templates || templates.length === 0) {
        showNotification("No path templates available for this skill/difficulty.", "error");
        return;
    }
    const template = templates[0]; // Pick first matching template

    // 2. Fetch Modules for this template
    const { data: modules } = await supabaseClient
        .from('path_module')
        .select('*')
        .eq('path_id', template.path_id)
        .order('order_num', { ascending: true });

    if (!modules || modules.length === 0) {
        showNotification("Template has no modules yet.", "error");
        return;
    }

    // 3. Trimming Logic (Prioritize Core, then add Non-Core until Target)
    let selectedModules = [];
    let currentDuration = 0;

    // Add Core Modules First
    for (let m of modules) {
        if (m.is_core) {
            selectedModules.push(m);
            currentDuration += m.duration_hours;
        }
    }

    // Add Non-Core Modules if time permits
    for (let m of modules) {
        if (!m.is_core) {
            if (currentDuration + m.duration_hours <= targetHours) {
                selectedModules.push(m);
                currentDuration += m.duration_hours;
            }
        }
    }

    // 4. Save to user_path
    const { data: userPath, error: pathError } = await supabaseClient
        .from('user_path')
        .insert([{
            learner_id: currentUser.id,
            path_id: template.path_id,
            custom_time_limit: targetHours,
            total_duration: currentDuration
        }])
        .select()
        .single();

    if (pathError) {
        showNotification(pathError.message, "error");
        return;
    }

    // 5. Save selected modules
    const upmInserts = selectedModules.map(m => ({
        user_path_id: userPath.user_path_id,
        module_id: m.module_id
    }));

    const { error: upmError } = await supabaseClient.from('user_path_module').insert(upmInserts);
    
    if (upmError) {
        showNotification(upmError.message, "error");
    } else {
        showNotification(`Path enrolled! Trimmed to ${currentDuration} hrs`, "success");
        loadMyPaths();
    }
}

// --- Owner Global Dashboard ---
async function renderOwnerDashboard() {
    appDiv.innerHTML = `
        <div class="dashboard-nav">
            <h2>Admin Control Center ⚡</h2>
            <div class="user-info">
                <span>Owner: ${currentUser.email}</span>
                <button id="logout-btn" class="btn btn-secondary" style="width: auto; padding: 0.5rem 1rem;">Log Out</button>
            </div>
        </div>
        <div class="dashboard-grid">
            <!-- Left Column: Master Data Forms -->
            <div class="card delay-1" id="admin-section">
                <div class="card-header" style="border-color: var(--secondary-color);">
                    <h3 style="color: var(--secondary-color);">Manage Master Data</h3>
                    <p style="font-size: 0.85rem; color: var(--text-secondary);">Add standard skills, paths, and questions.</p>
                </div>
                <div style="display: flex; flex-direction: column; gap: 1.5rem; margin-top: 1rem;">
                    
                    <!-- Form: Create Skill -->
                    <div style="background: #fdfcfb; padding: 1.5rem; border-radius: 12px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);">
                        <h4 style="margin-bottom: 1rem;">1. Create Skill</h4>
                        <form id="form-create-skill">
                            <div class="input-group">
                                <label>Skill Name</label>
                                <input type="text" id="admin-skill-name" required placeholder="e.g. Next.js">
                            </div>
                            <div class="input-group">
                                <label>Category</label>
                                <input type="text" id="admin-skill-cat" required placeholder="e.g. Web Development">
                            </div>
                            <button type="submit" class="btn">Save Skill</button>
                        </form>
                    </div>

                    <!-- Form: Create Path Template -->
                    <div style="background: #fdfcfb; padding: 1.5rem; border-radius: 12px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);">
                        <h4 style="margin-bottom: 1rem;">2. Create Path Template</h4>
                        <form id="form-create-path">
                            <div class="input-group">
                                <label>Link to Skill</label>
                                <select id="admin-path-skill" required></select>
                            </div>
                            <div class="input-group">
                                <label>Title</label>
                                <input type="text" id="admin-path-title" required placeholder="e.g. Next.js Masterclass">
                            </div>
                            <div class="input-group">
                                <label>Difficulty Level</label>
                                <select id="admin-path-diff" required>
                                    <option value="Beginner">Beginner</option>
                                    <option value="Intermediate">Intermediate</option>
                                    <option value="Advanced">Advanced</option>
                                </select>
                            </div>
                            <div class="input-group">
                                <label>Base Duration (Hours)</label>
                                <input type="number" id="admin-path-dur" required value="40">
                            </div>
                            <button type="submit" class="btn">Save Template</button>
                        </form>
                    </div>

                    <!-- Form: Add Question -->
                    <div style="background: #fdfcfb; padding: 1.5rem; border-radius: 12px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);">
                        <h4 style="margin-bottom: 1rem;">3. Add Question to Bank</h4>
                        <form id="form-create-question">
                            <div class="input-group">
                                <label>Link to Skill</label>
                                <select id="admin-q-skill" required></select>
                            </div>
                            <div class="input-group">
                                <label>Difficulty Level</label>
                                <select id="admin-q-diff" required>
                                    <option value="Beginner">Beginner</option>
                                    <option value="Intermediate">Intermediate</option>
                                    <option value="Advanced">Advanced</option>
                                </select>
                            </div>
                            <div class="input-group">
                                <label>Question Text</label>
                                <textarea id="admin-q-text" rows="3" required style="width: 100%; border-radius: 8px; background: #fafaf9; border: 1px solid var(--border-color); color: var(--text-primary); padding: 0.75rem; font-family: var(--font-body);"></textarea>
                            </div>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-bottom: 1rem;">
                                <input type="text" id="admin-q-a" placeholder="Option A" required style="padding: 0.75rem 1rem; border-radius: 6px; border: 1px solid var(--border-color); background: #fafaf9; color: var(--text-primary); margin-bottom: 0.5rem; font-family: var(--font-body);">
                                <input type="text" id="admin-q-b" placeholder="Option B" required style="padding: 0.75rem 1rem; border-radius: 6px; border: 1px solid var(--border-color); background: #fafaf9; color: var(--text-primary); margin-bottom: 0.5rem; font-family: var(--font-body);">
                                <input type="text" id="admin-q-c" placeholder="Option C" required style="padding: 0.75rem 1rem; border-radius: 6px; border: 1px solid var(--border-color); background: #fafaf9; color: var(--text-primary); margin-bottom: 0.5rem; font-family: var(--font-body);">
                                <input type="text" id="admin-q-d" placeholder="Option D" required style="padding: 0.75rem 1rem; border-radius: 6px; border: 1px solid var(--border-color); background: #fafaf9; color: var(--text-primary); margin-bottom: 0.5rem; font-family: var(--font-body);">
                            </div>
                            <div class="input-group">
                                <label>Correct Option (Letter)</label>
                                <select id="admin-q-correct" required>
                                    <option value="A">A</option>
                                    <option value="B">B</option>
                                    <option value="C">C</option>
                                    <option value="D">D</option>
                                </select>
                            </div>
                            <button type="submit" class="btn">Add Question</button>
                        </form>
                    </div>

                </div>
            </div>

            <!-- Right Column: Global Stats -->
            <div class="card delay-2">
                <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                    <h3>Platform Activity</h3>
                    <button onclick="loadGlobalStats()" class="btn btn-secondary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;">Refresh</button>
                </div>
                
                <h4 style="margin-top: 1rem;">High-Level Metrics</h4>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 2rem;" id="global-metrics-container">
                    <p style="color: var(--text-secondary);">Loading metrics...</p>
                </div>

                <h4>Recent Student Assessments</h4>
                <div class="item-list" id="global-assessments-list" style="margin-bottom: 2rem;">
                    <p style="color: var(--text-secondary); text-align: center;">Loading...</p>
                </div>
                
                <h4>Recent Student Paths</h4>
                <div class="item-list" id="global-paths-list">
                    <p style="color: var(--text-secondary); text-align: center;">Loading...</p>
                </div>
            </div>
        </div>
    `;

    document.getElementById('logout-btn').addEventListener('click', async () => {
        await supabaseClient.auth.signOut();
    });

    populateAdminDropdowns();
    attachAdminFormListeners();
    loadGlobalStats();
}

async function loadGlobalStats() {
    // 1. Load Metric Numbers
    const metricsDiv = document.getElementById('global-metrics-container');
    const { count: studentCount } = await supabaseClient.from('learner').select('*', { count: 'exact', head: true }).eq('role', 'learner');
    const { count: asmCount } = await supabaseClient.from('user_assessment').select('*', { count: 'exact', head: true });
    
    if (metricsDiv) {
        metricsDiv.innerHTML = `
            <div style="background: #fdfcfb; border: 1px solid var(--border-color); padding: 1.5rem 1rem; border-radius: 8px; text-align: center; box-shadow: var(--shadow-sm);">
                <h2 style="color: var(--primary-color); margin-bottom: 0;">${studentCount || 0}</h2>
                <span style="font-size: 0.8rem; color: var(--text-secondary);">Learners</span>
            </div>
            <div style="background: #fdfcfb; border: 1px solid var(--border-color); padding: 1.5rem 1rem; border-radius: 8px; text-align: center; box-shadow: var(--shadow-sm);">
                <h2 style="color: var(--primary-color); margin-bottom: 0;">${asmCount || 0}</h2>
                <span style="font-size: 0.8rem; color: var(--text-secondary);">Assessments</span>
            </div>
        `;
    }

    // 2. Load Assessments Feed
    const asmList = document.getElementById('global-assessments-list');
    const { data: asmData, error: asmErr } = await supabaseClient
        .from('user_assessment')
        .select('*, learner(name), skill(skill_name)')
        .order('created_at', { ascending: false })
        .limit(10);
    
    if (asmList) {
        if (asmData && asmData.length > 0) {
            asmList.innerHTML = asmData.map(a => `
                <div class="list-item">
                    <div class="item-info">
                        <strong>${a.learner?.name}</strong> taken <em>${a.skill?.skill_name}</em>
                        <p style="font-size: 0.8rem;">Score: ${a.score !== null ? a.score + '/' + a.max_questions : 'Pending'}</p>
                    </div>
                </div>
            `).join('');
        } else {
            asmList.innerHTML = '<p>No assessments recorded yet.</p>';
        }
    }

    // 3. Load Paths Feed
    const pathList = document.getElementById('global-paths-list');
    const { data: pathData } = await supabaseClient
        .from('user_path')
        .select('*, learner(name), path_template(title)')
        .order('enrollment_date', { ascending: false })
        .limit(10);

    if (pathList) {
        if (pathData && pathData.length > 0) {
            pathList.innerHTML = pathData.map(p => `
                <div class="list-item">
                    <div class="item-info">
                        <strong>${p.learner?.name}</strong> enrolled in <em>${p.path_template?.title || 'Custom'}</em>
                        <p style="font-size: 0.8rem;">Target Duration: ${p.total_duration} hrs</p>
                    </div>
                </div>
            `).join('');
        } else {
            pathList.innerHTML = '<p>No paths recorded yet.</p>';
        }
    }
}

// Start the app
init();
