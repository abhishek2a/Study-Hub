// ==========================================================================
// ACCA Study Hub — Unified AA, FR & CSEB Application Engine
// Integrates acca-mock-portal (Firebase v8 + Firestore + Tools + FR Assets)
// with the Study Hub Chapters/Tabs UI for (AA) Audit and Assurance.
// ==========================================================================

(function () {
    'use strict';

    const CATALOG = window.COURSES_CATALOG || {};
    const GLOSSARY = window.AA_GLOSSARY || [];

    // ----------------------------------------------------------------------
    // Security & Utility Helpers
    // ----------------------------------------------------------------------
    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Minimal safe HTML sanitizer for Quill rich text notes stored in Firestore
    function sanitizeHtml(html) {
        const raw = String(html ?? '');
        if (!raw.trim()) return '';
        const tpl = document.createElement('template');
        tpl.innerHTML = raw;
        const allowedTags = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'SPAN', 'SUB', 'SUP', 'A']);
        const walk = (node) => {
            [...node.childNodes].forEach((child) => {
                if (child.nodeType === 1) {
                    if (!allowedTags.has(child.tagName)) {
                        const text = document.createTextNode(child.textContent || '');
                        child.replaceWith(text);
                        return;
                    }
                    [...child.attributes].forEach((attr) => {
                        const name = attr.name.toLowerCase();
                        if (name.startsWith('on')) {
                            child.removeAttribute(attr.name);
                        } else if (child.tagName === 'A' && name === 'href') {
                            const href = safeUrl(attr.value);
                            if (href) {
                                child.setAttribute('href', href);
                                child.setAttribute('target', '_blank');
                                child.setAttribute('rel', 'noopener noreferrer');
                            } else {
                                child.removeAttribute('href');
                            }
                        } else if (name !== 'style' && name !== 'class') {
                            child.removeAttribute(attr.name);
                        }
                    });
                    walk(child);
                } else if (child.nodeType === 8) {
                    child.remove();
                }
            });
        };
        walk(tpl.content);
        return tpl.innerHTML;
    }

    function safeUrl(raw) {
        const s = String(raw ?? '').trim();
        if (!s) return null;
        try {
            const parsed = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
        } catch {
            return null;
        }
    }

    // Safe recursive-descent arithmetic evaluator (no eval / Function)
    function evaluateExpression(expr) {
        const tokens = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d*\.?\d+|[()+\-*/]/g);
        if (!tokens || tokens.length === 0) return '';
        let pos = 0;
        const peek = () => tokens[pos];
        const next = () => tokens[pos++];

        function parseExpr() {
            let val = parseTerm();
            while (peek() === '+' || peek() === '-') {
                const op = next();
                const rhs = parseTerm();
                val = op === '+' ? val + rhs : val - rhs;
            }
            return val;
        }
        function parseTerm() {
            let val = parseFactor();
            while (peek() === '*' || peek() === '/') {
                const op = next();
                const rhs = parseFactor();
                val = op === '*' ? val * rhs : val / rhs;
            }
            return val;
        }
        function parseFactor() {
            const tok = peek();
            if (tok === '+') { next(); return parseFactor(); }
            if (tok === '-') { next(); return -parseFactor(); }
            if (tok === '(') {
                next();
                const val = parseExpr();
                if (peek() !== ')') throw new Error('Unbalanced parentheses');
                next();
                return val;
            }
            if (tok === undefined || !/^\d*\.?\d+$/.test(tok)) throw new Error('Invalid token');
            next();
            return Number(tok);
        }
        const result = parseExpr();
        if (pos !== tokens.length || !Number.isFinite(result)) throw new Error('Invalid');
        return Number(result.toPrecision(12));
    }

    function uid(prefix = 'id') {
        return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    // Map confidence between acca-mock-portal Firestore values ('red'|'yellow'|'green') and UI labels
    function normalizeConf(val) {
        if (val === 'green' || val === 'high') return 'high';
        if (val === 'yellow' || val === 'medium') return 'medium';
        if (val === 'red' || val === 'low') return 'low';
        return '';
    }
    function toFirestoreConf(val) {
        if (val === 'high') return 'green';
        if (val === 'medium') return 'yellow';
        if (val === 'low') return 'red';
        return '';
    }

    // ----------------------------------------------------------------------
    // State & Backends
    // ----------------------------------------------------------------------
    const fb = window.FirebaseBackend.init();
    const auth = fb.auth;
    const db = fb.db;
    let fbUser = null;
    let currentSessionId = null;
    let studyTimerInterval = null;
    let totalStudyMinutes = 0;

    function createDefaultState() {
        const presetAA = localStorage.getItem('acca_aa_exam_date_preset');
        return {
            examDates: {
                aa: presetAA || CATALOG.aa?.defaultExamDate || '2027-03-01',
                fr: CATALOG.fr?.defaultExamDate || '2026-12-10',
                cseb: CATALOG.cseb?.defaultExamDate || '2027-04-15'
            },
            // Keyed by docId (e.g. aa_ch_01, chapter_1, cseb_chapter_1)
            chapters: {},
            highlights: [],
            customFlashcards: [],
            flashcardStatus: {},
            customQuiz: [],
            practiceLinks: { aa: [], fr: [], cseb: [] },
            mockExams: [],
            checklist: {},
            localTracker: [],
            sessions: []
        };
    }

    function loadMergedState() {
        const saved = window.AppStore.loadState();
        const def = createDefaultState();
        if (!saved) return def;

        // Migrate any old unprefixed AA keys ('ch-01', 'before', 'glossary')
        const migratedChapters = { ...(saved.chapters || {}) };
        Object.keys(saved.chapters || {}).forEach((k) => {
            if (k === 'before' && !migratedChapters.aa_before) migratedChapters.aa_before = saved.chapters[k];
            else if (k === 'glossary' && !migratedChapters.aa_glossary) migratedChapters.aa_glossary = saved.chapters[k];
            else if (/^ch-\d+$/.test(k)) {
                const nk = 'aa_' + k.replace('-', '_');
                if (!migratedChapters[nk]) migratedChapters[nk] = saved.chapters[k];
            }
        });

        const mergedExamDates = { ...def.examDates, ...(saved.examDates || {}), ...(saved.examDate ? { aa: saved.examDate } : {}) };
        // Migrate passed legacy Dec 10, 2026 FR default to upcoming sitting
        if (!mergedExamDates.fr || mergedExamDates.fr === '2026-12-10') {
            mergedExamDates.fr = CATALOG.fr?.defaultExamDate || '2027-03-01';
        }

        return {
            ...def,
            ...saved,
            examDates: mergedExamDates,
            chapters: migratedChapters,
            highlights: Array.isArray(saved.highlights) ? saved.highlights : [],
            customFlashcards: Array.isArray(saved.customFlashcards) ? saved.customFlashcards : [],
            flashcardStatus: saved.flashcardStatus || {},
            customQuiz: Array.isArray(saved.customQuiz) ? saved.customQuiz : [],
            practiceLinks: typeof saved.practiceLinks === 'object' && !Array.isArray(saved.practiceLinks)
                ? { aa: [], fr: [], cseb: [], ...saved.practiceLinks }
                : { aa: Array.isArray(saved.practiceLinks) ? saved.practiceLinks : [], fr: [], cseb: [] },
            mockExams: Array.isArray(saved.mockExams) ? saved.mockExams : [],
            checklist: saved.checklist || {},
            localTracker: Array.isArray(saved.localTracker) ? saved.localTracker : [],
            activeCourses: saved.activeCourses && typeof saved.activeCourses === 'object'
                ? { aa: true, fr: false, cseb: false, ...saved.activeCourses }
                : { aa: true, fr: false, cseb: false }
        };
    }

    // Performance: tiny in-memory caches & debounce helpers
    const localNotesCache = Object.create(null);
    let persistTimer = null;

    function debounce(fn, ms) {
        let t = null;
        return (...args) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...args), ms);
        };
    }

    function flushPersist() {
        if (persistTimer) {
            clearTimeout(persistTimer);
            persistTimer = null;
        }
        window.AppStore.saveState(state);
    }

    let state = loadMergedState();

    function isCourseActive(courseId) {
        if (!CATALOG[courseId]) return false;
        if (state.activeCourses && typeof state.activeCourses[courseId] === 'boolean') {
            return state.activeCourses[courseId];
        }
        return Boolean(CATALOG[courseId].active);
    }

    function firstActiveCourseId() {
        return Object.keys(CATALOG).find((id) => isCourseActive(id)) || 'aa';
    }

    const storedCourse = window.AppStore.getActiveCourse();
    let currentCourse = isCourseActive(storedCourse) ? storedCourse : firstActiveCourseId();
    let expandedSet = new Set();
    let openLinkFormSet = new Set();
    let selectedHlColor = {};
    let hlColorFilter = 'all';

    // Cloud content cache (from Firestore course_content + local_notes_*)
    let cloudContentCache = {};

    // Flashcards / Quiz / Planner / Chart / Tracker UI states
    let fcFilter = 'all', fcIndex = 0, fcFlipped = false, fcDeckOrder = null;
    let quizFilter = 'all', quizIndex = 0, quizAnswers = {}, quizShowSummary = false;
    let plannerActiveDay = 1;
    let chartActiveTab = 1;
    let trackerEntries = [];
    let trackerSortCol = 'dateStr', trackerSortAsc = false;

    // Quill modal state
    let quill = null;
    let editingDocId = null;
    let editingLinks = [];
    let editingLinkIdx = -1;

    // ----------------------------------------------------------------------
    // Course Helpers
    // ----------------------------------------------------------------------
    function course() {
        return CATALOG[currentCourse] || CATALOG.aa;
    }

    function chapterById(docId) {
        for (const key of Object.keys(CATALOG)) {
            const hit = CATALOG[key].chapters.find((c) => c.docId === docId || c.id === docId);
            if (hit) return { ...hit, courseId: key };
        }
        return null;
    }

    function getChapterState(docId) {
        if (!state.chapters[docId]) {
            state.chapters[docId] = { completed: false, bookmarked: false, confidence: '', note: '', links: [] };
        }
        return state.chapters[docId];
    }

    function getChapterContent(docId) {
        const cloud = cloudContentCache[docId] || {};
        if (!(docId in localNotesCache)) {
            try {
                const raw = localStorage.getItem('local_notes_' + docId);
                localNotesCache[docId] = raw ? JSON.parse(raw) : null;
            } catch {
                localNotesCache[docId] = null;
            }
        }
        const localLegacy = localNotesCache[docId];
        return {
            notesHtml: (localLegacy && localLegacy.notesHtml) || cloud.notesHtml || (cloud.notes ? `<p>${esc(cloud.notes)}</p>` : ''),
            notesTitle: (localLegacy && localLegacy.notesTitle) || cloud.notesTitle || '',
            links: (localLegacy && Array.isArray(localLegacy.links) ? localLegacy.links : null)
                || (Array.isArray(cloud.links) ? cloud.links : [])
        };
    }

    function getCombinedLinks(docId) {
        const preloaded = (currentCourse === 'aa' && window.AA_PRELOADED_LINKS)
            ? (window.AA_PRELOADED_LINKS[docId.replace(/^aa_ch_/, 'ch-').replace(/^aa_/, '')] || [])
            : [];
        const cloudLinks = getChapterContent(docId).links || [];
        const localLinks = (state.chapters[docId] && state.chapters[docId].links) || [];
        // Merge without duplicating exact URL+title pairs
        const seen = new Set();
        const out = [];
        [
            ...preloaded.map((l, i) => ({ ...l, id: `pre-${docId}-${i}`, preloaded: true, source: 'pre' })),
            ...cloudLinks.map((l, i) => ({ ...l, id: `cld-${docId}-${i}`, type: l.type || 'Resource', source: 'cloud' })),
            ...localLinks.map((l) => ({ ...l, source: 'local' }))
        ].forEach((l) => {
            const key = `${(l.title || '').trim()}|${(l.url || '').trim()}`;
            if (!seen.has(key)) {
                seen.add(key);
                out.push(l);
            }
        });
        return out;
    }

    function getAllFlashcards() {
        return [...(window.AA_STARTER_FLASHCARDS || []), ...state.customFlashcards];
    }

    function getAllQuizQuestions() {
        return [...(window.AA_STARTER_QUIZ || []), ...state.customQuiz];
    }

    function persist(immediate = true) {
        if (immediate) {
            flushPersist();
            updateCountsAndProgress();
            return;
        }
        clearTimeout(persistTimer);
        persistTimer = setTimeout(() => {
            persistTimer = null;
            window.AppStore.saveState(state);
            updateCountsAndProgress();
        }, 180);
    }

    let toastTimer = null;
    function showToast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    }

    function setSyncStatus(mode) {
        const lbl = document.getElementById('syncLabel');
        const txt = document.getElementById('syncStatusText');
        const mlHint = document.getElementById('mlSyncHint');
        const trHint = document.getElementById('trackerSyncHint');
        if (mode === 'syncing') {
            if (lbl) lbl.textContent = 'Syncing...';
        } else if (fbUser) {
            if (lbl) lbl.textContent = 'Synced';
            if (txt) txt.textContent = `Signed in and syncing as ${fbUser.email}.`;
            if (mlHint) mlHint.textContent = 'Cloud sync active';
            if (trHint) trHint.textContent = 'Synced with your account';
        } else {
            if (lbl) lbl.textContent = 'Local';
            if (txt) txt.textContent = 'Offline mode — sign in to sync your notes and progress across devices.';
            if (mlHint) mlHint.textContent = 'Offline Local Mode';
            if (trHint) trHint.textContent = 'Saved locally (sign in to sync)';
        }
    }

    // ----------------------------------------------------------------------
    // Firestore Integration (preserves acca-mock-portal schema verbatim!)
    // ----------------------------------------------------------------------
    async function loadCloudCourseContent() {
        if (!db) return;
        try {
            const snap = await db.collection('course_content').get();
            snap.forEach((doc) => {
                cloudContentCache[doc.id] = doc.data();
            });
            renderToc();
            updateCountsAndProgress();
        } catch (err) {
            console.warn('Could not load course_content:', err.message);
        }
    }

    async function loadCloudProgress() {
        if (!db || !fbUser) return;
        try {
            const snap = await db.collection('users').doc(fbUser.uid).collection('progress').get();
            snap.forEach((doc) => {
                const docId = doc.id;
                const d = doc.data() || {};
                const cs = getChapterState(docId);
                if (typeof d.bookmarked === 'boolean') cs.bookmarked = d.bookmarked;
                if (d.confidence) cs.confidence = normalizeConf(d.confidence);
                if (typeof d.completed === 'boolean') cs.completed = d.completed;
            });
            persist();
            renderToc();
            if (document.getElementById('view-mylearning').classList.contains('active')) renderMyLearning();
        } catch (err) {
            console.warn('Could not load user progress:', err.message);
        }
    }

    function saveChapterProgressCloud(docId, patch) {
        if (!db || !fbUser) return;
        setSyncStatus('syncing');
        const cloudPatch = {};
        if (patch.bookmarked !== undefined) cloudPatch.bookmarked = patch.bookmarked;
        if (patch.completed !== undefined) cloudPatch.completed = patch.completed;
        if (patch.confidence !== undefined) cloudPatch.confidence = toFirestoreConf(patch.confidence);
        db.collection('users').doc(fbUser.uid).collection('progress').doc(docId)
            .set(cloudPatch, { merge: true })
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('synced'));
    }

    function startStudyTimer() {
        if (studyTimerInterval) clearInterval(studyTimerInterval);
        if (!db || !fbUser) return;

        // Track AA study time separately from legacy FR analytics/time data
        totalStudyMinutes = 0;
        updateProfileStats();

        db.collection('users').doc(fbUser.uid).collection('analytics').doc('time_aa').get()
            .then((doc) => {
                totalStudyMinutes = doc.exists ? (doc.data().totalMinutes || 0) : 0;
                updateProfileStats();
            })
            .catch(() => {});

        studyTimerInterval = setInterval(() => {
            if (!fbUser || !db || currentCourse !== 'aa') return;
            totalStudyMinutes++;
            updateProfileStats();
            db.collection('users').doc(fbUser.uid).collection('analytics').doc('time_aa').set({
                totalMinutes: totalStudyMinutes,
                course: 'aa',
                lastActive: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true }).catch(() => {});
            if (currentSessionId) {
                db.collection('users').doc(fbUser.uid).collection('sessions').doc(currentSessionId).update({
                    durationMinutes: firebase.firestore.FieldValue.increment(1)
                }).catch(() => {});
            }
        }, 60000);
    }

    function stopStudyTimer() {
        if (studyTimerInterval) {
            clearInterval(studyTimerInterval);
            studyTimerInterval = null;
        }
    }

    // ----------------------------------------------------------------------
    // Theme, Account, Course Switcher & Countdown
    // ----------------------------------------------------------------------
    function applyAccountUI() {
        const stored = window.AppStore.getCurrentUser();
        const name = fbUser
            ? (fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'ACCA Student'))
            : (stored?.name || 'ACCA Student');
        const email = fbUser ? (fbUser.email || '') : (stored?.email || 'guest@local.studyhub');
        document.getElementById('accountName').textContent = name;
        document.getElementById('accountEmail').textContent = email;
        document.getElementById('accountUserHeader').textContent = fbUser ? 'Signed In Account' : 'Offline Profile';
        setSyncStatus('synced');
    }

    function updateCourseHeader() {
        const c = course();
        document.getElementById('courseTitleFull').textContent = c.sessionLabel;
        document.getElementById('courseTitleShort').textContent = c.shortLabel;
        document.getElementById('chaptersPageTitle').textContent = `Chapters — ${c.code}`;
        document.getElementById('railChCount').textContent = String(c.chapters.length);

        ['aa', 'fr', 'cseb'].forEach((id) => {
            const tag = document.getElementById(`tag-course-${id}`);
            if (!tag) return;
            const active = isCourseActive(id);
            if (id === currentCourse && active) {
                tag.className = 'active-tag';
                tag.textContent = 'Current';
                tag.style.display = 'inline-block';
            } else if (active) {
                tag.className = 'active-tag';
                tag.textContent = 'Active';
                tag.style.display = 'inline-block';
            } else {
                tag.className = 'inactive-tag';
                tag.textContent = 'Inactive';
                tag.style.display = 'inline-block';
            }
        });

        // Show/hide course-specific rail items nicely
        const isAA = currentCourse === 'aa';
        const isFR = currentCourse === 'fr';
        document.getElementById('rail-flashcards').style.display = isAA ? 'flex' : 'none';
        document.getElementById('rail-quizzes').style.display = isAA ? 'flex' : 'none';
        document.getElementById('rail-planner').style.display = isFR ? 'flex' : 'none';
        document.getElementById('rail-examchart').style.display = (isAA || isFR) ? 'flex' : 'none';

        populateFilterDropdown();
        renderBanner();
        updateCountdown();
        updateCountsAndProgress();
    }

    function populateFilterDropdown() {
        const sel = document.getElementById('tocFilter');
        if (!sel) return;
        const c = course();
        const areaOpts = Object.entries(c.areas || {})
            .filter(([k]) => k !== 'Intro')
            .map(([k, lbl]) => `<option value="area-${esc(k)}">${esc(lbl)}</option>`)
            .join('');
        sel.innerHTML = `
            <option value="all">Filter: All (${c.chapters.length})</option>
            <option value="incomplete">Not Completed</option>
            <option value="completed">Completed</option>
            <option value="bookmarked">Bookmarked</option>
            <option value="with-links">Has Study Links</option>
            <option value="conf-low">Confidence: Low</option>
            <option value="conf-medium">Confidence: Medium</option>
            <option value="conf-high">Confidence: High</option>
            ${areaOpts}
        `;
    }

    function renderBanner() {
        const slot = document.getElementById('courseBannerSlot');
        if (!slot) return;
        if (currentCourse === 'fr') {
            const days = getDaysRemaining(state.examDates.fr || '2026-12-10');
            slot.innerHTML = `
                <div class="strategy-banner">
                    <div>
                        <div class="mb-12" style="margin-bottom:6px">
                            <span class="strategy-banner-pill">FR EXAM PREP</span>
                            <span class="strategy-banner-cd">${days > 0 ? `${days} days remaining` : 'Sitting passed / today'}</span>
                        </div>
                        <strong style="font-size:16px; display:block; margin-bottom:2px">Financial Reporting — Strategy &amp; 19-Standard Formula Chart</strong>
                        <span style="font-size:12.5px; color:rgba(255,255,255,0.8)">Includes Kaplan &amp; BPP kits, 30-Day Study Plan, and downloadable Formula Book PDF.</span>
                    </div>
                    <button type="button" class="btn-primary" id="bannerOpenChartBtn">Open Chart &amp; Strategy →</button>
                </div>`;
            document.getElementById('bannerOpenChartBtn')?.addEventListener('click', () => switchView('examchart'));
        } else {
            slot.innerHTML = '';
        }
    }

    function getDaysRemaining(dateStr) {
        const t = new Date(`${dateStr}T09:00:00`);
        if (isNaN(t.getTime())) return 0;
        return Math.ceil((t.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    }

    function updateCountdown() {
        const dateStr = state.examDates[currentCourse] || course().defaultExamDate;
        const days = getDaysRemaining(dateStr);
        const target = new Date(`${dateStr}T09:00:00`);
        const textEl = document.getElementById('countdownText');
        const lblEl = document.getElementById('examDateLabel');
        if (textEl) {
            textEl.textContent = days > 0 ? `${days}d left` : days === 0 ? 'Exam today!' : 'Sitting passed';
        }
        if (lblEl && !isNaN(target.getTime())) {
            lblEl.textContent = `(${target.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })})`;
        }
    }

    function switchCourse(courseId) {
        if (!CATALOG[courseId]) return;
        if (!isCourseActive(courseId)) {
            showToast(`${CATALOG[courseId].code} is inactive — activate it from Home.`);
            return;
        }
        currentCourse = courseId;
        window.AppStore.setActiveCourse(courseId);
        expandedSet.clear();
        openLinkFormSet.clear();
        updateCourseHeader();

        // If on a view hidden for this course, jump to Chapters
        const activePanel = document.querySelector('.view-panel.active')?.id;
        if ((courseId !== 'aa' && (activePanel === 'view-flashcards' || activePanel === 'view-quizzes')) ||
            (courseId !== 'fr' && activePanel === 'view-planner') ||
            (courseId === 'cseb' && activePanel === 'view-examchart')) {
            switchView('chapters');
        } else {
            renderActiveView();
        }
        showToast(`Switched to ${CATALOG[courseId].code}`);
    }

    function updateCountsAndProgress() {
        const list = course().chapters;
        const total = list.length;
        const done = list.filter((c) => state.chapters[c.docId]?.completed).length;
        const pct = total ? Math.round((done / total) * 100) : 0;

        document.getElementById('progressSummaryText').textContent = `${done} / ${total} completed (${pct}%)`;
        document.getElementById('progressSummaryBar').style.width = `${pct}%`;

        const notesCount = list.filter((c) => {
            const localNote = (state.chapters[c.docId]?.note || '').trim();
            const richNote = getChapterContent(c.docId).notesHtml.replace(/<[^>]*>/g, '').trim();
            return localNote.length > 0 || richNote.length > 0;
        }).length;
        const bmCount = list.filter((c) => state.chapters[c.docId]?.bookmarked).length;
        const hlCount = state.highlights.filter((h) => !h.courseId || h.courseId === currentCourse).length;

        document.getElementById('notesTabCount').textContent = notesCount ? ` (${notesCount})` : '';
        document.getElementById('bookmarksTabCount').textContent = bmCount ? ` (${bmCount})` : '';
        document.getElementById('highlightsTabCount').textContent = hlCount ? ` (${hlCount})` : '';
        document.getElementById('railFcCount').textContent = String(getAllFlashcards().length);
        document.getElementById('railQuizCount').textContent = String(getAllQuizQuestions().length);

        // Lazy update: only re-render notifications if dropdown is open
        if (document.getElementById('notifPanel')?.classList.contains('open')) {
            renderNotifications();
        }
    }

    function renderNotifications() {
        const list = document.getElementById('notifList');
        if (!list) return;
        const c = course();
        const days = Math.max(0, getDaysRemaining(state.examDates[currentCourse] || c.defaultExamDate));
        const lowCount = c.chapters.filter((ch) => state.chapters[ch.docId]?.confidence === 'low').length;
        const linkCount = c.chapters.reduce((s, ch) => s + getCombinedLinks(ch.docId).length, 0);

        const items = [
            { title: `${days} days until ${c.code} exam`, meta: 'Click the exam date pill to update your sitting.' },
            { title: fbUser ? 'Account Synced' : 'Offline Local Mode', meta: fbUser ? `Signed in as ${fbUser.email}` : 'Sign in to sync notes & tracker across devices.' },
            { title: `${lowCount} Low-confidence • ${linkCount} study link(s)`, meta: `Active course: ${c.code}` }
        ];
        list.innerHTML = items.map((n) => `<div class="dropdown-item" style="display:block; cursor:default">
            <strong style="font-size:12.5px">${esc(n.title)}</strong>
            <span class="dropdown-item-meta">${esc(n.meta)}</span>
        </div>`).join('');
    }

    // ----------------------------------------------------------------------
    // My Learning / Homepage View (shows Active vs Inactive courses clearly)
    // ----------------------------------------------------------------------
    function renderMyLearning() {
        const container = document.getElementById('myLearningContent');
        if (!container) return;

        const stored = window.AppStore.getCurrentUser();
        const userName = fbUser
            ? (fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'ACCA Student'))
            : (stored?.name || 'ACCA Student');

        const activeList = Object.values(CATALOG).filter((c) => isCourseActive(c.id));
        const inactiveList = Object.values(CATALOG).filter((c) => !isCourseActive(c.id));
        const activeCh = activeList.flatMap((c) => c.chapters);
        const totalBm = activeCh.filter((c) => state.chapters[c.docId]?.bookmarked).length;
        const totalDone = activeCh.filter((c) => state.chapters[c.docId]?.completed || state.chapters[c.docId]?.confidence === 'high').length;
        const hrs = Math.floor(totalStudyMinutes / 60);
        const mins = totalStudyMinutes % 60;

        const renderCard = (c, active) => {
            const total = c.chapters.length || 1;
            const done = c.chapters.filter((ch) => state.chapters[ch.docId]?.completed || state.chapters[ch.docId]?.confidence === 'high').length;
            const pct = Math.round((done / total) * 100);
            return `<article class="course-card ${active ? '' : 'inactive'}">
                <div class="course-cover" style="background-image:url('${esc(c.coverImage)}')">
                    <div class="course-cover-overlay">
                        <span class="course-code-chip">${esc(c.code)}</span>
                        <span class="course-status-chip ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                    </div>
                </div>
                <div class="course-card-body">
                    <div class="muted-text" style="font-size:11.5px; text-transform:uppercase; font-weight:700; letter-spacing:0.04em">${active ? 'Active Exam Course' : 'Inactive Course'}</div>
                    <div class="course-card-title">${esc(c.sessionLabel)}</div>
                    <div class="flex-row" style="justify-content:space-between; font-size:12px">
                        <span class="muted-text">${c.chapters.length} modules</span>
                        <strong>${active ? `${pct}% ready` : 'Inactive'}</strong>
                    </div>
                    <div class="progress-track" style="width:100%"><div class="progress-fill" style="width:${active ? pct : 0}%;${active ? '' : 'background:var(--border-strong)'}"></div></div>
                    <div class="course-card-actions">
                        <button type="button" class="btn-outline btn-full" data-ml-details="${esc(c.id)}">View Course Details</button>
                        ${active
                            ? `<button type="button" class="btn-primary btn-full" data-ml-study="${esc(c.id)}">Study ${esc(c.code)}</button>`
                            : `<button type="button" class="btn-outline btn-full btn-disabled" disabled aria-disabled="true">Inactive</button>`}
                        <button type="button" class="btn-ghost" style="font-size:11.5px;align-self:center;padding:3px 8px" data-ml-toggle="${esc(c.id)}">${active ? 'Mark as Inactive' : 'Activate Course'}</button>
                    </div>
                </div>
            </article>`;
        };

        container.innerHTML = `
            <div class="home-hero">
                <div>
                    <h2>Welcome back, ${esc(userName)}</h2>
                    <p>Focus on your active course${activeList.length === 1 ? '' : 's'} below, or jump straight to your tools and study tracker.</p>
                </div>
                <div class="home-hero-actions">
                    ${activeList.map((c, idx) => `<button type="button" class="${idx === 0 ? 'btn-primary' : 'home-hero-btn-ghost'}" data-ml-study="${esc(c.id)}">Study ${esc(c.code)}</button>`).join('')}
                    <button type="button" class="home-hero-btn-ghost" id="homeQuickTools">Open Tools</button>
                    <button type="button" class="home-hero-btn-ghost" id="homeQuickTracker">Study Tracker</button>
                </div>
            </div>

            <div class="stats-grid">
                <div class="stat-card"><div class="stat-label">Active Courses</div><div class="stat-value">${activeList.length}</div></div>
                <div class="stat-card"><div class="stat-label">Mastered / Completed</div><div class="stat-value high">${totalDone}</div></div>
                <div class="stat-card"><div class="stat-label">Bookmarked Chapters</div><div class="stat-value">${totalBm}</div></div>
                <div class="stat-card"><div class="stat-label">Total Study Time (AA)</div><div class="stat-value" id="homeStatTime">${hrs}h ${mins}m</div></div>
            </div>

            <h3 class="course-section-heading first">Active Courses <span class="course-status-chip active" style="font-size:10.5px">${activeList.length}</span></h3>
            ${activeList.length
                ? `<div class="courses-grid">${activeList.map((c) => renderCard(c, true)).join('')}</div>`
                : `<div class="empty-placeholder">No active courses. Click <strong>Activate Course</strong> on any inactive course below.</div>`}

            ${inactiveList.length
                ? `<h3 class="course-section-heading">Inactive Courses <span class="inactive-tag">${inactiveList.length}</span></h3>
                   <div class="courses-grid">${inactiveList.map((c) => renderCard(c, false)).join('')}</div>`
                : ''}`;

        document.getElementById('homeQuickTracker')?.addEventListener('click', () => switchView('tracker'));
        document.getElementById('homeQuickTools')?.addEventListener('click', (e) => {
            e.stopPropagation();
            const panel = document.getElementById('toolsPanel');
            const btn = document.getElementById('toolsBtn');
            closeAllDropdowns();
            panel?.classList.add('open');
            btn?.setAttribute('aria-expanded', 'true');
            updateToolsStatus();
        });

        container.querySelectorAll('[data-ml-study]').forEach((btn) => {
            btn.addEventListener('click', () => {
                switchCourse(btn.getAttribute('data-ml-study'));
                switchView('chapters');
            });
        });
        container.querySelectorAll('[data-ml-details]').forEach((btn) => {
            btn.addEventListener('click', () => openCourseDetailsModal(btn.getAttribute('data-ml-details')));
        });
        container.querySelectorAll('[data-ml-toggle]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cid = btn.getAttribute('data-ml-toggle');
                const nextActive = !isCourseActive(cid);
                state.activeCourses = state.activeCourses || {};
                state.activeCourses[cid] = nextActive;
                if (!nextActive && currentCourse === cid) {
                    currentCourse = firstActiveCourseId();
                    window.AppStore.setActiveCourse(currentCourse);
                }
                persist();
                updateCourseHeader();
                renderMyLearning();
                showToast(`${CATALOG[cid].code} marked as ${nextActive ? 'Active' : 'Inactive'}`);
            });
        });
    }

    function openCourseDetailsModal(courseId) {
        const c = CATALOG[courseId];
        if (!c) return;
        document.getElementById('cdModalTitle').textContent = `${c.code} — ${c.name}`;
        document.getElementById('cdModalBody').innerHTML = `
            <p class="muted-text mb-16">${esc(c.overview)}</p>
            <div class="stack-list">
                <div class="item-card"><strong>Duration &amp; Pass Mark</strong><div class="muted-text mt-10">${esc(c.examFormat.duration)} • ${esc(c.examFormat.passMark)}</div></div>
                <div class="item-card"><strong>Section A</strong><div class="muted-text mt-10">${esc(c.examFormat.sectionA)}</div></div>
                ${c.examFormat.sectionB ? `<div class="item-card"><strong>Section B</strong><div class="muted-text mt-10">${esc(c.examFormat.sectionB)}</div></div>` : ''}
                ${c.examFormat.sectionC ? `<div class="item-card"><strong>Section C</strong><div class="muted-text mt-10">${esc(c.examFormat.sectionC)}</div></div>` : ''}
            </div>`;
        const active = isCourseActive(courseId);
        const startBtn = document.getElementById('cdStartBtn');
        startBtn.textContent = active ? `Study ${c.code}` : 'Activate & Study';
        startBtn.onclick = () => {
            if (!active) {
                state.activeCourses = state.activeCourses || {};
                state.activeCourses[courseId] = true;
                persist();
            }
            closeModal('courseDetailsModal');
            switchCourse(courseId);
            switchView('chapters');
        };
        openModal('courseDetailsModal');
    }

    // ----------------------------------------------------------------------
    // Table of Contents Accordion View
    // ----------------------------------------------------------------------
    function getFilteredChapters() {
        const f = document.getElementById('tocFilter')?.value || 'all';
        return course().chapters.filter((ch) => {
            const cs = state.chapters[ch.docId] || {};
            if (f.startsWith('area-')) return ch.area === f.slice(5);
            switch (f) {
                case 'incomplete': return !cs.completed;
                case 'completed': return Boolean(cs.completed);
                case 'bookmarked': return Boolean(cs.bookmarked);
                case 'with-links': return getCombinedLinks(ch.docId).length > 0;
                case 'conf-low': return cs.confidence === 'low';
                case 'conf-medium': return cs.confidence === 'medium';
                case 'conf-high': return cs.confidence === 'high';
                default: return true;
            }
        });
    }

    function renderToc() {
        const container = document.getElementById('tocList');
        if (!container) return;
        const list = getFilteredChapters();
        if (list.length === 0) {
            container.innerHTML = `<div style="padding:28px; text-align:center" class="muted-text">No chapters match this filter. Switch back to <strong>All</strong>.</div>`;
            return;
        }
        container.innerHTML = list.map((ch) => renderChapterRow(ch)).join('');
        attachTocListeners(container);
    }

    function renderChapterRow(ch) {
        const docId = ch.docId;
        const cs = state.chapters[docId] || {};
        const isOpen = expandedSet.has(docId);
        const isFormOpen = openLinkFormSet.has(docId);
        const links = getCombinedLinks(docId);
        const rich = getChapterContent(docId);
        const hasRichHtml = rich.notesHtml && rich.notesHtml.replace(/<[^>]*>/g, '').trim().length > 0;
        const hlColor = selectedHlColor[docId] || 'yellow';

        const areaTag = ch.area && ch.area !== 'Intro' ? `<span class="area-pill">${esc(currentCourse === 'aa' ? `Part ${ch.area}` : ch.area)}</span>` : '';
        const confBadge = cs.confidence ? `<span class="conf-pill ${esc(cs.confidence)}">${esc(cs.confidence)}</span>` : '';
        const linkBadge = links.length ? `<span class="meta-pill-info">${links.length} link${links.length > 1 ? 's' : ''}</span>` : '';
        const bmIcon = cs.bookmarked ? `<span class="bookmark-flag" title="Bookmarked"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 2h12a1 1 0 0 1 1 1v19l-7-4-7 4V3a1 1 0 0 1 1-1z"/></svg></span>` : '';

        const linksHtml = links.length
            ? `<div class="material-list">${links.map((l) => `<div class="material-item">
                <a class="material-link" href="${esc(safeUrl(l.url) || '#')}" target="_blank" rel="noopener noreferrer">
                    <span class="material-type">${esc(l.type || 'Link')}</span>
                    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap">${esc(l.title)}</span>
                </a>
                ${l.source === 'local'
                    ? `<button type="button" class="btn-ghost btn-danger-ghost" data-del-link="${esc(l.id)}" data-ch="${esc(docId)}">Remove</button>`
                    : `<span class="muted-text" style="font-size:10.5px">${l.source === 'cloud' ? 'Synced' : 'Kit'}</span>`}
            </div>`).join('')}</div>`
            : `<div class="empty-placeholder">No study links attached yet. Click <strong>+ Quick Link</strong> or <strong>Edit Rich Notes &amp; Links</strong>.</div>`;

        const richPreviewHtml = hasRichHtml
            ? `<div class="rich-notes-preview">${rich.notesTitle ? `<div style="font-weight:700; margin-bottom:6px">${esc(rich.notesTitle)}</div>` : ''}${sanitizeHtml(rich.notesHtml)}</div>`
            : '';

        const extraFormatBlock = docId === 'aa_before'
            ? `<div class="stats-grid mt-12" style="margin-bottom:4px">
                <div class="stat-card"><div class="stat-label">Duration</div><div style="font-weight:700;font-size:13.5px">${esc(CATALOG.aa.examFormat.duration)}</div></div>
                <div class="stat-card"><div class="stat-label">Section A</div><div style="font-weight:600;font-size:12.5px">${esc(CATALOG.aa.examFormat.sectionA)}</div></div>
                <div class="stat-card"><div class="stat-label">Section B</div><div style="font-weight:600;font-size:12.5px">${esc(CATALOG.aa.examFormat.sectionB)}</div></div>
                <div class="stat-card"><div class="stat-label">Pass &amp; ISAs</div><div style="font-weight:600;font-size:12.5px">50% • ${esc(CATALOG.aa.examFormat.isasCutOff)}</div></div>
            </div>`
            : '';

        const glossaryBlock = docId === 'aa_glossary'
            ? `<div class="glossary-list">${GLOSSARY.map((g) => `<div class="glossary-card"><div class="glossary-term">${esc(g.term)}</div><div class="glossary-def">${esc(g.def)}</div></div>`).join('')}</div>`
            : '';

        const fcCount = currentCourse === 'aa' ? getAllFlashcards().filter((f) => f.chapterId === ch.id).length : 0;
        const qzCount = currentCourse === 'aa' ? getAllQuizQuestions().filter((q) => q.chapterId === ch.id).length : 0;

        return `<article class="chapter-row ${isOpen ? 'open' : ''} ${cs.completed ? 'completed' : ''}" id="row-${esc(docId)}">
            <button type="button" class="chapter-trigger" data-toggle-ch="${esc(docId)}" aria-expanded="${isOpen}">
                <span class="chapter-title-group">
                    <span class="chapter-check-dot" aria-hidden="true"></span>
                    <span class="chapter-title">${esc(ch.title)}</span>
                </span>
                <span class="chapter-meta-right">
                    ${linkBadge}
                    ${confBadge}
                    ${bmIcon}
                    ${areaTag}
                    <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </span>
            </button>
            <div class="chapter-body">
                <div class="chapter-top-grid">
                    <div>
                        <p class="chapter-summary">${esc(ch.summary)}</p>
                        <div class="isa-chip-row">
                            ${(ch.isas || []).map((i) => `<span class="isa-chip">${esc(i)}</span>`).join('')}
                        </div>
                    </div>
                    <div class="chapter-controls">
                        <label class="checkbox-label btn-outline" style="padding:5px 10px">
                            <input type="checkbox" data-complete-ch="${esc(docId)}" ${cs.completed ? 'checked' : ''}>
                            <span>Completed</span>
                        </label>
                        <button type="button" class="btn-outline" data-bookmark-ch="${esc(docId)}">${cs.bookmarked ? '★ Bookmarked' : '☆ Bookmark'}</button>
                        <div class="conf-segmented">
                            ${['low', 'medium', 'high'].map((lvl) => `<button type="button" class="conf-seg-btn ${cs.confidence === lvl ? `active-${lvl}` : ''}" data-conf-ch="${esc(docId)}" data-conf-val="${lvl}">${lvl[0].toUpperCase() + lvl.slice(1)}</button>`).join('')}
                        </div>
                    </div>
                </div>

                ${extraFormatBlock}

                <div class="chapter-sections-grid">
                    <div class="sub-card">
                        <div class="sub-card-header">
                            <span class="sub-card-title">Resources &amp; Links (${links.length})</span>
                            <div class="flex-row" style="gap:6px">
                                <button type="button" class="btn-outline" style="padding:4px 9px;font-size:11.5px" data-open-quill="${esc(docId)}">Edit Rich Notes &amp; Links</button>
                                <button type="button" class="btn-outline" style="padding:4px 9px;font-size:11.5px" data-toggle-link-form="${esc(docId)}">${isFormOpen ? 'Cancel' : '+ Quick Link'}</button>
                            </div>
                        </div>
                        ${linksHtml}
                        <form class="inline-add-form ${isFormOpen ? 'open' : ''}" data-add-link-form="${esc(docId)}">
                            <div class="inline-form-row">
                                <input type="text" class="field-input" name="title" placeholder="Resource title" required>
                                <select class="field-select" name="type">
                                    <option value="Study Hub">Study Hub</option>
                                    <option value="PDF">PDF</option>
                                    <option value="Video">Video</option>
                                    <option value="Notes">Notes</option>
                                    <option value="Link">Link</option>
                                </select>
                            </div>
                            <input type="text" class="field-input" name="url" placeholder="https://..." required>
                            <div class="flex-row" style="justify-content:flex-end">
                                <button type="submit" class="btn-primary" style="padding:6px 14px;font-size:12.5px">Save Link</button>
                            </div>
                        </form>
                    </div>

                    <div class="sub-card">
                        <div class="sub-card-header">
                            <span class="sub-card-title">Notes &amp; Highlights</span>
                            <span class="muted-text" style="font-size:11px">Auto-saved</span>
                        </div>
                        ${richPreviewHtml}
                        <textarea class="field-textarea" rows="3" placeholder="Quick scratch note for this chapter..." data-note-ch="${esc(docId)}">${esc(cs.note || '')}</textarea>
                        <div class="highlight-add-row">
                            <input type="text" class="field-input" style="flex:1;min-width:150px;padding:6px 10px;font-size:12.5px" placeholder="Save a key rule/quote as highlight..." id="hl-input-${esc(docId)}">
                            <div class="color-dot-select" data-hl-colors="${esc(docId)}">
                                ${['yellow', 'green', 'pink', 'blue'].map((col) => `<button type="button" class="color-dot-btn ${col} ${hlColor === col ? 'active' : ''}" data-hl-color="${col}" data-ch="${esc(docId)}" title="${col}"></button>`).join('')}
                            </div>
                            <button type="button" class="btn-outline" style="padding:5px 10px;font-size:12px" data-save-hl="${esc(docId)}">Highlight</button>
                        </div>
                    </div>
                </div>

                ${glossaryBlock}

                ${(fcCount || qzCount) ? `<div class="flex-row mt-12">
                    ${fcCount ? `<button type="button" class="btn-ghost" style="color:var(--acca-red)" data-jump-fc="${esc(ch.id)}">Practice ${fcCount} Flashcard${fcCount > 1 ? 's' : ''} →</button>` : ''}
                    ${qzCount ? `<button type="button" class="btn-ghost" style="color:var(--acca-red)" data-jump-quiz="${esc(ch.id)}">Take ${qzCount} Quiz Question${qzCount > 1 ? 's' : ''} →</button>` : ''}
                </div>` : ''}
            </div>
        </article>`;
    }

    function updateSingleRow(docId) {
        const ch = course().chapters.find((c) => c.docId === docId);
        const existing = document.getElementById(`row-${docId}`);
        if (!ch || !existing) return;
        const tpl = document.createElement('template');
        tpl.innerHTML = renderChapterRow(ch);
        const next = tpl.content.firstElementChild;
        if (next) {
            existing.replaceWith(next);
            attachTocListeners(next);
        }
    }

    function toggleRowInPlace(docId) {
        const row = document.getElementById(`row-${docId}`);
        if (!row) { renderToc(); return; }
        const willOpen = !expandedSet.has(docId);
        if (willOpen) expandedSet.add(docId);
        else expandedSet.delete(docId);
        row.classList.toggle('open', willOpen);
        row.querySelector('[data-toggle-ch]')?.setAttribute('aria-expanded', String(willOpen));
    }

    function attachTocListeners(root) {
        root.querySelectorAll('[data-toggle-ch]').forEach((btn) => {
            btn.addEventListener('click', () => toggleRowInPlace(btn.getAttribute('data-toggle-ch')));
        });
        root.querySelectorAll('[data-complete-ch]').forEach((chk) => {
            chk.addEventListener('change', () => {
                const id = chk.getAttribute('data-complete-ch');
                getChapterState(id).completed = chk.checked;
                persist();
                saveChapterProgressCloud(id, { completed: chk.checked });
                updateSingleRow(id);
            });
        });
        root.querySelectorAll('[data-bookmark-ch]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-bookmark-ch');
                const cs = getChapterState(id);
                cs.bookmarked = !cs.bookmarked;
                persist();
                saveChapterProgressCloud(id, { bookmarked: cs.bookmarked });
                showToast(cs.bookmarked ? 'Chapter bookmarked' : 'Bookmark removed');
                updateSingleRow(id);
            });
        });
        root.querySelectorAll('[data-conf-ch]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-conf-ch');
                const val = btn.getAttribute('data-conf-val');
                const cs = getChapterState(id);
                cs.confidence = cs.confidence === val ? '' : val;
                persist();
                saveChapterProgressCloud(id, { confidence: cs.confidence });
                updateSingleRow(id);
            });
        });
        root.querySelectorAll('[data-open-quill]').forEach((btn) => {
            btn.addEventListener('click', () => openNotesModal(btn.getAttribute('data-open-quill')));
        });
        root.querySelectorAll('[data-toggle-link-form]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-toggle-link-form');
                if (openLinkFormSet.has(id)) openLinkFormSet.delete(id);
                else openLinkFormSet.add(id);
                updateSingleRow(id);
            });
        });
        root.querySelectorAll('[data-add-link-form]').forEach((form) => {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const id = form.getAttribute('data-add-link-form');
                const title = form.title.value.trim();
                const type = form.type.value;
                const url = safeUrl(form.url.value);
                if (!title || !url) { showToast('Please enter a valid title and URL.'); return; }
                getChapterState(id).links.push({ id: uid('lnk'), title, type, url });
                openLinkFormSet.delete(id);
                persist();
                showToast('Study link saved');
                updateSingleRow(id);
            });
        });
        root.querySelectorAll('[data-del-link]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const chId = btn.getAttribute('data-ch');
                const cs = getChapterState(chId);
                cs.links = cs.links.filter((l) => l.id !== btn.getAttribute('data-del-link'));
                persist();
                updateSingleRow(chId);
            });
        });
        root.querySelectorAll('[data-note-ch]').forEach((ta) => {
            ta.addEventListener('input', () => {
                const id = ta.getAttribute('data-note-ch');
                getChapterState(id).note = ta.value;
                persist(false); // debounced write & count refresh
            });
        });
        root.querySelectorAll('[data-hl-color]').forEach((dot) => {
            dot.addEventListener('click', () => {
                const chId = dot.getAttribute('data-ch');
                const col = dot.getAttribute('data-hl-color');
                selectedHlColor[chId] = col;
                root.querySelectorAll(`[data-hl-colors="${chId}"] .color-dot-btn`).forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-hl-color') === col);
                });
            });
        });
        root.querySelectorAll('[data-save-hl]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const docId = btn.getAttribute('data-save-hl');
                const input = document.getElementById(`hl-input-${docId}`);
                const text = input ? input.value.trim() : '';
                if (!text) { showToast('Type a key sentence or rule first.'); return; }
                state.highlights.unshift({
                    id: uid('hl'),
                    chapterId: docId,
                    courseId: currentCourse,
                    text,
                    color: selectedHlColor[docId] || 'yellow',
                    createdAt: new Date().toISOString()
                });
                input.value = '';
                persist();
                showToast('Saved to Highlights tab');
            });
        });
        root.querySelectorAll('[data-jump-fc]').forEach((btn) => {
            btn.addEventListener('click', () => { fcFilter = btn.getAttribute('data-jump-fc'); fcIndex = 0; fcFlipped = false; fcDeckOrder = null; switchView('flashcards'); });
        });
        root.querySelectorAll('[data-jump-quiz]').forEach((btn) => {
            btn.addEventListener('click', () => { quizFilter = btn.getAttribute('data-jump-quiz'); quizIndex = 0; quizShowSummary = false; switchView('quizzes'); });
        });
    }

    // ----------------------------------------------------------------------
    // Quill Rich Text Notes & Links Modal (synced to Firestore course_content)
    // ----------------------------------------------------------------------
    function ensureQuill() {
        if (!quill && window.Quill && document.getElementById('quillEditor')) {
            quill = new Quill('#quillEditor', {
                theme: 'snow',
                placeholder: 'Write formatted study notes here...',
                modules: {
                    toolbar: [
                        [{ header: [1, 2, 3, false] }],
                        ['bold', 'italic', 'underline', 'strike'],
                        [{ color: [] }, { background: [] }],
                        [{ list: 'ordered' }, { list: 'bullet' }],
                        ['clean']
                    ]
                }
            });
        }
    }

    function openNotesModal(docId) {
        const ch = chapterById(docId);
        editingDocId = docId;
        editingLinkIdx = -1;
        const content = getChapterContent(docId);
        editingLinks = content.links.map((l) => ({ ...l }));

        document.getElementById('notesModalTitle').textContent = `Edit Notes — ${ch ? ch.title : docId}`;
        document.getElementById('notesModalCustomTitle').value = content.notesTitle || '';
        ensureQuill();
        if (quill && quill.root) {
            quill.root.innerHTML = sanitizeHtml(content.notesHtml || '');
        }
        document.getElementById('modalLinkTitle').value = '';
        document.getElementById('modalLinkUrl').value = '';
        document.getElementById('addModalLinkBtn').textContent = 'Add Link';
        renderModalLinksList();
        openModal('notesModal');
    }

    function renderModalLinksList() {
        const box = document.getElementById('modalLinksList');
        if (!box) return;
        if (!editingLinks.length) {
            box.innerHTML = `<div class="empty-placeholder">No resource links added yet.</div>`;
            return;
        }
        box.innerHTML = editingLinks.map((l, idx) => `<div class="material-item">
            <a class="material-link" href="${esc(safeUrl(l.url) || '#')}" target="_blank" rel="noopener noreferrer">
                <span class="material-type">Link</span>
                <span>${esc(l.title)}</span>
            </a>
            <div class="flex-row" style="gap:4px">
                ${idx > 0 ? `<button type="button" class="btn-ghost" data-ml-up="${idx}" title="Move up">↑</button>` : ''}
                ${idx < editingLinks.length - 1 ? `<button type="button" class="btn-ghost" data-ml-dn="${idx}" title="Move down">↓</button>` : ''}
                <button type="button" class="btn-ghost" data-ml-edit="${idx}">Edit</button>
                <button type="button" class="btn-ghost btn-danger-ghost" data-ml-del="${idx}">Del</button>
            </div>
        </div>`).join('');

        box.querySelectorAll('[data-ml-up]').forEach((b) => b.addEventListener('click', () => {
            const i = Number(b.getAttribute('data-ml-up'));
            [editingLinks[i - 1], editingLinks[i]] = [editingLinks[i], editingLinks[i - 1]];
            renderModalLinksList();
        }));
        box.querySelectorAll('[data-ml-dn]').forEach((b) => b.addEventListener('click', () => {
            const i = Number(b.getAttribute('data-ml-dn'));
            [editingLinks[i + 1], editingLinks[i]] = [editingLinks[i], editingLinks[i + 1]];
            renderModalLinksList();
        }));
        box.querySelectorAll('[data-ml-edit]').forEach((b) => b.addEventListener('click', () => {
            const i = Number(b.getAttribute('data-ml-edit'));
            editingLinkIdx = i;
            document.getElementById('modalLinkTitle').value = editingLinks[i].title;
            document.getElementById('modalLinkUrl').value = editingLinks[i].url;
            document.getElementById('addModalLinkBtn').textContent = 'Update Link';
        }));
        box.querySelectorAll('[data-ml-del]').forEach((b) => b.addEventListener('click', () => {
            const i = Number(b.getAttribute('data-ml-del'));
            editingLinks.splice(i, 1);
            if (editingLinkIdx === i) { editingLinkIdx = -1; document.getElementById('addModalLinkBtn').textContent = 'Add Link'; }
            renderModalLinksList();
        }));
    }

    async function saveNotesModal() {
        if (!editingDocId) return;
        const btn = document.getElementById('saveNotesModalBtn');
        const notesHtml = quill && quill.root ? sanitizeHtml(quill.root.innerHTML) : '';
        const notesTitle = document.getElementById('notesModalCustomTitle').value.trim();
        const links = [...editingLinks];

        btn.disabled = true;
        btn.textContent = 'Saving...';
        setSyncStatus('syncing');

        cloudContentCache[editingDocId] = { notesHtml, notesTitle, links };
        localNotesCache[editingDocId] = { notesHtml, notesTitle, links, updatedAt: Date.now() };
        try {
            localStorage.setItem('local_notes_' + editingDocId, JSON.stringify(localNotesCache[editingDocId]));
        } catch {}

        if (db && fbUser) {
            try {
                await Promise.race([
                    db.collection('course_content').doc(editingDocId).set({
                        notesHtml, notesTitle, links,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    }, { merge: true }),
                    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))
                ]);
                showToast('Notes & links saved');
            } catch {
                showToast('Saved locally (will sync when online)');
            }
        } else {
            showToast('Notes & links saved locally');
        }

        setSyncStatus('synced');
        btn.disabled = false;
        btn.textContent = 'Save Changes';
        closeModal('notesModal');
        updateCountsAndProgress();
        if (document.getElementById(`row-${editingDocId}`)) updateSingleRow(editingDocId);
        else renderToc();
    }

    // ----------------------------------------------------------------------
    // Confidence, Notes, Bookmarks, Highlights Tabs
    // ----------------------------------------------------------------------
    function renderConfidenceTab() {
        const box = document.getElementById('confidenceContent');
        if (!box) return;
        const list = course().chapters;
        const counts = { high: 0, medium: 0, low: 0, unset: 0 };
        list.forEach((c) => {
            const cf = state.chapters[c.docId]?.confidence;
            if (cf === 'high' || cf === 'medium' || cf === 'low') counts[cf]++;
            else counts.unset++;
        });
        const total = list.length || 1;
        box.innerHTML = `
            <div class="stats-grid">
                <div class="stat-card"><div class="stat-label">High Confidence</div><div class="stat-value high">${counts.high}</div></div>
                <div class="stat-card"><div class="stat-label">Medium Confidence</div><div class="stat-value med">${counts.medium}</div></div>
                <div class="stat-card"><div class="stat-label">Low Confidence</div><div class="stat-value low">${counts.low}</div></div>
                <div class="stat-card"><div class="stat-label">Not Yet Rated</div><div class="stat-value">${counts.unset}</div></div>
            </div>
            <div class="dist-bar">
                <div class="dist-seg high" style="width:${(counts.high / total) * 100}%"></div>
                <div class="dist-seg med" style="width:${(counts.medium / total) * 100}%"></div>
                <div class="dist-seg low" style="width:${(counts.low / total) * 100}%"></div>
            </div>
            <div style="overflow-x:auto"><table class="data-table">
                <thead><tr><th>Chapter</th><th>Status</th><th>Confidence Level</th></tr></thead>
                <tbody>${list.map((c) => {
                    const cs = state.chapters[c.docId] || {};
                    return `<tr>
                        <td><button type="button" class="text-link-btn" style="font-weight:600;color:var(--text-primary);text-align:left" data-open-ch="${esc(c.docId)}">${esc(c.title)}</button></td>
                        <td>${cs.completed ? '<span class="conf-pill high">Completed</span>' : '<span class="muted-text">In progress</span>'}</td>
                        <td><div class="conf-segmented">${['low', 'medium', 'high'].map((lvl) => `<button type="button" class="conf-seg-btn ${cs.confidence === lvl ? `active-${lvl}` : ''}" data-tc="${esc(c.docId)}" data-val="${lvl}">${lvl[0].toUpperCase() + lvl.slice(1)}</button>`).join('')}</div></td>
                    </tr>`;
                }).join('')}</tbody>
            </table></div>`;

        box.querySelectorAll('[data-open-ch]').forEach((b) => b.addEventListener('click', () => jumpToChapter(b.getAttribute('data-open-ch'))));
        box.querySelectorAll('[data-tc]').forEach((b) => b.addEventListener('click', () => {
            const id = b.getAttribute('data-tc');
            const val = b.getAttribute('data-val');
            const cs = getChapterState(id);
            cs.confidence = cs.confidence === val ? '' : val;
            persist();
            saveChapterProgressCloud(id, { confidence: cs.confidence });
            renderConfidenceTab();
        }));
    }

    function renderNotesTab() {
        const box = document.getElementById('notesContent');
        if (!box) return;
        const list = course().chapters.filter((c) => {
            const q = (state.chapters[c.docId]?.note || '').trim();
            const r = getChapterContent(c.docId).notesHtml.replace(/<[^>]*>/g, '').trim();
            return q.length > 0 || r.length > 0;
        });
        if (!list.length) {
            box.innerHTML = `<div class="empty-placeholder" style="padding:36px">No notes saved yet for <strong>${esc(course().code)}</strong>. Expand any chapter to add quick or rich Quill notes.</div>`;
            return;
        }
        box.innerHTML = `<div class="stack-list">${list.map((c) => {
            const rich = getChapterContent(c.docId);
            const hasRich = rich.notesHtml.replace(/<[^>]*>/g, '').trim().length > 0;
            const hasQuick = (state.chapters[c.docId]?.note || '').trim().length > 0;
            return `<div class="item-card">
                <div class="item-card-header">
                    <button type="button" class="item-card-title" style="color:var(--acca-red);text-align:left" data-open-ch="${esc(c.docId)}">${esc(c.title)}</button>
                    <div class="flex-row" style="gap:6px">
                        <button type="button" class="btn-outline" data-quill-from-tab="${esc(c.docId)}">Edit Rich Notes</button>
                        ${hasQuick ? `<button type="button" class="btn-ghost btn-danger-ghost" data-clear-qnote="${esc(c.docId)}">Clear Quick Note</button>` : ''}
                    </div>
                </div>
                ${hasRich ? `<div class="rich-notes-preview">${sanitizeHtml(rich.notesHtml)}</div>` : ''}
                ${hasQuick ? `<p style="font-size:13px">${esc(state.chapters[c.docId].note)}</p>` : ''}
            </div>`;
        }).join('')}</div>`;
        box.querySelectorAll('[data-open-ch]').forEach((b) => b.addEventListener('click', () => jumpToChapter(b.getAttribute('data-open-ch'))));
        box.querySelectorAll('[data-quill-from-tab]').forEach((b) => b.addEventListener('click', () => openNotesModal(b.getAttribute('data-quill-from-tab'))));
        box.querySelectorAll('[data-clear-qnote]').forEach((b) => b.addEventListener('click', () => {
            getChapterState(b.getAttribute('data-clear-qnote')).note = '';
            persist();
            renderNotesTab();
            showToast('Quick note cleared');
        }));
    }

    function renderBookmarksTab() {
        const box = document.getElementById('bookmarksContent');
        if (!box) return;
        const list = course().chapters.filter((c) => state.chapters[c.docId]?.bookmarked);
        if (!list.length) {
            box.innerHTML = `<div class="empty-placeholder" style="padding:36px">No bookmarked chapters yet for <strong>${esc(course().code)}</strong>.</div>`;
            return;
        }
        box.innerHTML = `<div class="stack-list">${list.map((c) => `<div class="item-card">
            <div class="item-card-header">
                <button type="button" class="item-card-title" style="color:var(--acca-red);text-align:left" data-open-ch="${esc(c.docId)}">${esc(c.title)}</button>
                <button type="button" class="btn-outline" data-unbm="${esc(c.docId)}">Remove</button>
            </div>
            <div class="muted-text">${esc(c.summary)}</div>
        </div>`).join('')}</div>`;
        box.querySelectorAll('[data-open-ch]').forEach((b) => b.addEventListener('click', () => jumpToChapter(b.getAttribute('data-open-ch'))));
        box.querySelectorAll('[data-unbm]').forEach((b) => b.addEventListener('click', () => {
            const id = b.getAttribute('data-unbm');
            getChapterState(id).bookmarked = false;
            persist();
            saveChapterProgressCloud(id, { bookmarked: false });
            renderBookmarksTab();
        }));
    }

    function renderHighlightsTab() {
        const box = document.getElementById('highlightsContent');
        if (!box) return;
        const scoped = state.highlights.filter((h) => !h.courseId || h.courseId === currentCourse);
        const filtered = scoped.filter((h) => hlColorFilter === 'all' || h.color === hlColorFilter);
        box.innerHTML = `
            <div class="contents-toolbar">
                <div class="toolbar-left">
                    <span class="contents-label">Saved Highlights (${scoped.length})</span>
                    <select id="hlFilterSelect" class="filter-select">
                        <option value="all" ${hlColorFilter === 'all' ? 'selected' : ''}>All Colors</option>
                        <option value="yellow" ${hlColorFilter === 'yellow' ? 'selected' : ''}>Yellow</option>
                        <option value="green" ${hlColorFilter === 'green' ? 'selected' : ''}>Green</option>
                        <option value="pink" ${hlColorFilter === 'pink' ? 'selected' : ''}>Pink</option>
                        <option value="blue" ${hlColorFilter === 'blue' ? 'selected' : ''}>Blue</option>
                    </select>
                </div>
            </div>
            ${filtered.length === 0
                ? `<div class="empty-placeholder" style="padding:36px">No highlights yet. Save quotes or rules from any expanded chapter.</div>`
                : `<div class="stack-list">${filtered.map((h) => {
                    const ch = chapterById(h.chapterId);
                    return `<div class="item-card hl-${esc(h.color)}">
                        <div class="item-card-header">
                            <button type="button" class="item-card-title" style="text-align:left" data-open-ch="${esc(h.chapterId)}">${esc(ch ? ch.title : h.chapterId)}</button>
                            <button type="button" class="btn-ghost btn-danger-ghost" data-del-hl="${esc(h.id)}">Delete</button>
                        </div>
                        <p style="font-size:13.5px">${esc(h.text)}</p>
                    </div>`;
                }).join('')}</div>`}`;
        document.getElementById('hlFilterSelect')?.addEventListener('change', (e) => { hlColorFilter = e.target.value; renderHighlightsTab(); });
        box.querySelectorAll('[data-open-ch]').forEach((b) => b.addEventListener('click', () => jumpToChapter(b.getAttribute('data-open-ch'))));
        box.querySelectorAll('[data-del-hl]').forEach((b) => b.addEventListener('click', () => {
            state.highlights = state.highlights.filter((h) => h.id !== b.getAttribute('data-del-hl'));
            persist();
            renderHighlightsTab();
        }));
    }

    // ----------------------------------------------------------------------
    // Flashcards & Quizzes (AA)
    // ----------------------------------------------------------------------
    function getFilteredFlashcards() {
        const all = getAllFlashcards();
        const filtered = fcFilter === 'all' ? all : all.filter((f) => f.chapterId === fcFilter);
        if (!fcDeckOrder) return filtered;
        const map = new Map(filtered.map((c) => [c.id, c]));
        return fcDeckOrder.map((id) => map.get(id)).filter(Boolean);
    }

    function renderFlashcardsView() {
        const container = document.getElementById('flashcardsContent');
        if (!container) return;
        const allCards = getAllFlashcards();
        const deck = getFilteredFlashcards();
        if (fcIndex >= deck.length) fcIndex = 0;
        const knownCount = allCards.filter((c) => state.flashcardStatus[c.id] === 'known').length;
        const chIds = [...new Set(allCards.map((c) => c.chapterId))];

        let stageHtml = `<div class="empty-placeholder" style="padding:40px">No flashcards in this filter yet.</div>`;
        if (deck.length) {
            const card = deck[fcIndex];
            const ch = CATALOG.aa.chapters.find((c) => c.id === card.chapterId);
            const status = state.flashcardStatus[card.id] || '';
            const isCustom = state.customFlashcards.some((c) => c.id === card.id);
            stageHtml = `<div class="fc-stage">
                <div class="flashcard-box" id="flashcardFlipBox" role="button" tabindex="0">
                    <div class="fc-meta">
                        <span>${esc(ch ? ch.title : 'General AA')}</span>
                        <span>Card ${fcIndex + 1} / ${deck.length} ${status === 'known' ? '• <strong style="color:var(--conf-high)">Known</strong>' : status === 'learning' ? '• <strong style="color:var(--conf-med)">Still Learning</strong>' : ''}</span>
                    </div>
                    <div class="fc-body ${fcFlipped ? 'answer' : ''}" style="white-space:pre-line">${esc(fcFlipped ? card.back : card.front)}</div>
                    <div class="fc-hint">${fcFlipped ? 'Click card to flip back' : 'Click card to reveal answer'}</div>
                </div>
                <div class="fc-actions">
                    <div class="flex-row">
                        <button type="button" class="btn-outline" id="fcPrevBtn">← Prev</button>
                        <button type="button" class="btn-outline" id="fcNextBtn">Next →</button>
                    </div>
                    <div class="flex-row">
                        <button type="button" class="btn-outline" style="color:var(--conf-med);border-color:var(--conf-med)" id="fcLearningBtn">Still Learning</button>
                        <button type="button" class="btn-primary" style="background:var(--conf-high);border-color:var(--conf-high)" id="fcKnownBtn">✓ Know This</button>
                        ${isCustom ? `<button type="button" class="btn-ghost btn-danger-ghost" id="fcDeleteBtn">Delete</button>` : ''}
                    </div>
                </div>
            </div>`;
        }

        container.innerHTML = `<div class="fc-toolbar">
            <div class="flex-row">
                <select id="fcFilterSelect" class="filter-select">
                    <option value="all" ${fcFilter === 'all' ? 'selected' : ''}>All Chapters (${allCards.length})</option>
                    ${chIds.map((cid) => {
                        const ch = CATALOG.aa.chapters.find((c) => c.id === cid);
                        return `<option value="${esc(cid)}" ${fcFilter === cid ? 'selected' : ''}>${esc(ch ? ch.title : cid)}</option>`;
                    }).join('')}
                </select>
                <button type="button" class="btn-outline" id="fcShuffleBtn">Shuffle</button>
            </div>
            <div class="muted-text">Mastered: <strong>${knownCount} / ${allCards.length}</strong></div>
        </div>${stageHtml}`;

        document.getElementById('fcFilterSelect').addEventListener('change', (e) => { fcFilter = e.target.value; fcIndex = 0; fcFlipped = false; fcDeckOrder = null; renderFlashcardsView(); });
        document.getElementById('fcShuffleBtn').addEventListener('click', () => {
            const ids = getFilteredFlashcards().map((c) => c.id);
            for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
            fcDeckOrder = ids; fcIndex = 0; fcFlipped = false; renderFlashcardsView();
        });
        const box = document.getElementById('flashcardFlipBox');
        if (box) {
            const card = deck[fcIndex];
            const toggleFlip = () => { fcFlipped = !fcFlipped; renderFlashcardsView(); };
            box.addEventListener('click', toggleFlip);
            box.addEventListener('keydown', (e) => {
                if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleFlip(); }
            });
            document.getElementById('fcPrevBtn').addEventListener('click', () => { fcIndex = (fcIndex - 1 + deck.length) % deck.length; fcFlipped = false; renderFlashcardsView(); });
            document.getElementById('fcNextBtn').addEventListener('click', () => { fcIndex = (fcIndex + 1) % deck.length; fcFlipped = false; renderFlashcardsView(); });
            document.getElementById('fcLearningBtn').addEventListener('click', () => { state.flashcardStatus[card.id] = 'learning'; persist(); fcIndex = (fcIndex + 1) % deck.length; fcFlipped = false; renderFlashcardsView(); });
            document.getElementById('fcKnownBtn').addEventListener('click', () => { state.flashcardStatus[card.id] = 'known'; persist(); fcIndex = (fcIndex + 1) % deck.length; fcFlipped = false; renderFlashcardsView(); });
            document.getElementById('fcDeleteBtn')?.addEventListener('click', () => {
                state.customFlashcards = state.customFlashcards.filter((c) => c.id !== card.id);
                delete state.flashcardStatus[card.id];
                if (fcFilter !== 'all' && !getAllFlashcards().some((c) => c.chapterId === fcFilter)) {
                    fcFilter = 'all';
                }
                fcDeckOrder = null; fcFlipped = false; fcIndex = 0; persist(); renderFlashcardsView();
                showToast('Flashcard deleted');
            });
        }
    }

    function renderQuizzesView() {
        const container = document.getElementById('quizzesContent');
        if (!container) return;
        const all = getAllQuizQuestions();
        const list = quizFilter === 'all' ? all : all.filter((q) => q.chapterId === quizFilter);
        const chIds = [...new Set(all.map((q) => q.chapterId))];
        const toolbar = `<div class="fc-toolbar">
            <div class="flex-row">
                <select id="qzFilterSelect" class="filter-select">
                    <option value="all" ${quizFilter === 'all' ? 'selected' : ''}>All Questions (${all.length})</option>
                    ${chIds.map((cid) => {
                        const ch = CATALOG.aa.chapters.find((c) => c.id === cid);
                        return `<option value="${esc(cid)}" ${quizFilter === cid ? 'selected' : ''}>${esc(ch ? ch.title : cid)}</option>`;
                    }).join('')}
                </select>
                <button type="button" class="btn-outline" id="qzResetBtn">Reset</button>
            </div>
            <div class="muted-text">Answered: <strong>${list.filter((q) => quizAnswers[q.id] !== undefined).length} / ${list.length}</strong></div>
        </div>`;

        if (!list.length) {
            container.innerHTML = toolbar + `<div class="empty-placeholder" style="padding:36px">No questions yet.</div>`;
        } else if (quizShowSummary) {
            const correct = list.filter((q) => quizAnswers[q.id] === q.correct).length;
            const pct = Math.round((correct / list.length) * 100);
            container.innerHTML = toolbar + `<div class="quiz-card">
                <h2 class="mb-12">Quiz Summary</h2>
                <div class="stat-value ${pct >= 50 ? 'high' : 'low'} mb-12">${correct} / ${list.length} (${pct}%)</div>
                <div class="flex-row"><button type="button" class="btn-primary" id="qzRetakeBtn">Retake Quiz</button><button type="button" class="btn-outline" id="qzReviewBtn">Review</button></div>
            </div>`;
        } else {
            if (quizIndex >= list.length) quizIndex = 0;
            const q = list[quizIndex];
            const ch = CATALOG.aa.chapters.find((c) => c.id === q.chapterId);
            const chosen = quizAnswers[q.id];
            const answered = chosen !== undefined;
            const isCustom = state.customQuiz.some((cq) => cq.id === q.id);
            container.innerHTML = toolbar + `<div class="quiz-card">
                <div class="fc-meta mb-12"><span>${esc(ch ? ch.title : 'General AA')}</span><span>Question ${quizIndex + 1} / ${list.length}</span></div>
                <h3 style="font-size:16px;margin-bottom:16px">${esc(q.question)}</h3>
                ${q.options.map((opt, idx) => `<button type="button" class="quiz-option ${answered ? (idx === q.correct ? 'correct' : idx === chosen ? 'wrong' : '') : ''}" data-qz-opt="${idx}" ${answered ? 'disabled' : ''}><strong>${String.fromCharCode(65 + idx)}.</strong><span>${esc(opt)}</span></button>`).join('')}
                ${answered && q.explanation ? `<div class="quiz-explanation"><strong>Explanation:</strong> ${esc(q.explanation)}</div>` : ''}
                <div class="fc-actions mt-12">
                    <div class="flex-row">
                        <button type="button" class="btn-outline" id="qzPrevBtn" ${quizIndex === 0 ? 'disabled style="opacity:.5"' : ''}>← Prev</button>
                        ${quizIndex === list.length - 1 ? `<button type="button" class="btn-primary" id="qzFinishBtn">View Score</button>` : `<button type="button" class="btn-primary" id="qzNextBtn">Next →</button>`}
                    </div>
                    ${isCustom ? `<button type="button" class="btn-ghost btn-danger-ghost" id="qzDeleteBtn">Delete Question</button>` : ''}
                </div>
            </div>`;
            container.querySelectorAll('[data-qz-opt]').forEach((b) => b.addEventListener('click', () => { quizAnswers[q.id] = Number(b.getAttribute('data-qz-opt')); renderQuizzesView(); }));
            document.getElementById('qzPrevBtn')?.addEventListener('click', () => { quizIndex = Math.max(0, quizIndex - 1); renderQuizzesView(); });
            document.getElementById('qzNextBtn')?.addEventListener('click', () => { quizIndex = Math.min(list.length - 1, quizIndex + 1); renderQuizzesView(); });
            document.getElementById('qzFinishBtn')?.addEventListener('click', () => { quizShowSummary = true; renderQuizzesView(); });
            document.getElementById('qzDeleteBtn')?.addEventListener('click', () => {
                state.customQuiz = state.customQuiz.filter((cq) => cq.id !== q.id);
                delete quizAnswers[q.id];
                if (quizFilter !== 'all' && !getAllQuizQuestions().some((cq) => cq.chapterId === quizFilter)) {
                    quizFilter = 'all';
                }
                quizIndex = 0; persist(); renderQuizzesView(); showToast('Question deleted');
            });
        }
        document.getElementById('qzFilterSelect')?.addEventListener('change', (e) => { quizFilter = e.target.value; quizIndex = 0; quizShowSummary = false; renderQuizzesView(); });
        document.getElementById('qzResetBtn')?.addEventListener('click', () => { list.forEach((q) => delete quizAnswers[q.id]); quizIndex = 0; quizShowSummary = false; renderQuizzesView(); });
        document.getElementById('qzRetakeBtn')?.addEventListener('click', () => { list.forEach((q) => delete quizAnswers[q.id]); quizIndex = 0; quizShowSummary = false; renderQuizzesView(); });
        document.getElementById('qzReviewBtn')?.addEventListener('click', () => { quizIndex = 0; quizShowSummary = false; renderQuizzesView(); });
    }

    // ----------------------------------------------------------------------
    // Question Banks & Practice View (Kaplan/BPP imported for FR + AA Links)
    // ----------------------------------------------------------------------
    function renderPracticeView() {
        const container = document.getElementById('practiceContent');
        if (!container) return;
        const c = course();
        const tabLbl = document.getElementById('practiceTabLabel');
        if (tabLbl) {
            tabLbl.textContent = currentCourse === 'fr'
                ? 'Kaplan & BPP Kits, Links & Mock Tracker'
                : currentCourse === 'aa'
                    ? 'CBE Links, Section B Checklist & Mock Tracker'
                    : 'Practice Links & Mock Tracker';
        }
        const kits = c.questionBanks || [];
        const customLinks = state.practiceLinks[currentCourse] || [];
        const checklist = currentCourse === 'aa' ? (window.AA_SECTION_B_CHECKLIST || []) : [];

        const kitsHtml = kits.length
            ? `<div class="qb-grid mb-20">${kits.map((k) => `<div class="item-card" style="display:flex;flex-direction:column;gap:10px">
                <div class="flex-row" style="justify-content:space-between">
                    <strong style="font-size:16px">${esc(k.title)}</strong>
                    ${k.badge ? `<span class="new-pill">${esc(k.badge)}</span>` : ''}
                </div>
                <p class="muted-text" style="flex:1">${esc(k.description)}</p>
                <a href="${esc(safeUrl(k.url) || '#')}" target="_blank" rel="noopener noreferrer" class="btn-primary btn-full">${esc(k.buttonLabel)} ↗</a>
            </div>`).join('')}</div>`
            : '';

        container.innerHTML = `${kitsHtml}
            <div class="practice-grid">
                <div class="item-card">
                    <div class="sub-card-header"><span class="sub-card-title">${esc(c.code)} Practice &amp; Past Paper Links</span></div>
                    ${customLinks.length
                        ? `<div class="material-list mb-12">${customLinks.map((l) => `<div class="material-item">
                            <a class="material-link" href="${esc(safeUrl(l.url) || '#')}" target="_blank" rel="noopener noreferrer">
                                <span class="material-type">${esc(l.type)}</span><span>${esc(l.title)}</span>
                            </a>
                            <button type="button" class="btn-ghost btn-danger-ghost" data-del-pl="${esc(l.id)}">Remove</button>
                        </div>`).join('')}</div>`
                        : `<div class="empty-placeholder mb-12">Paste your ACCA CBE Practice Platform, Kaplan/BPP kit, or past paper links here.</div>`}
                    <form id="addPracticeLinkForm" class="stack-list" style="gap:8px">
                        <div class="inline-form-row">
                            <input type="text" class="field-input" name="title" placeholder="Title (e.g. ACCA CBE Practice Platform)" required>
                            <select class="field-select" name="type"><option>Platform</option><option>Kaplan</option><option>BPP</option><option>Past Paper</option><option>Mock</option></select>
                        </div>
                        <input type="text" class="field-input" name="url" placeholder="https://..." required>
                        <button type="submit" class="btn-outline" style="align-self:flex-start">+ Add Practice Link</button>
                    </form>
                </div>

                ${checklist.length ? `<div class="item-card">
                    <div class="sub-card-header"><span class="sub-card-title">AA Section B Technique Checklist</span></div>
                    <div class="stack-list" style="gap:10px">${checklist.map((item) => `<label class="checkbox-label" style="align-items:flex-start;gap:10px">
                        <input type="checkbox" style="margin-top:3px" data-sb-chk="${esc(item.id)}" ${state.checklist[item.id] ? 'checked' : ''}>
                        <span><strong style="font-size:13px;display:block">${esc(item.topic)}</strong><span class="muted-text" style="font-size:12px">${esc(item.tip)}</span></span>
                    </label>`).join('')}</div>
                </div>` : `<div class="item-card">
                    <div class="sub-card-header"><span class="sub-card-title">${esc(c.code)} Exam Format Reminder</span></div>
                    <p class="muted-text mb-12">${esc(c.overview)}</p>
                    <div class="stack-list" style="gap:8px">
                        <div class="area-pill" style="padding:8px 10px">${esc(c.examFormat.sectionA)}</div>
                        ${c.examFormat.sectionB ? `<div class="area-pill" style="padding:8px 10px">${esc(c.examFormat.sectionB)}</div>` : ''}
                        ${c.examFormat.sectionC ? `<div class="area-pill" style="padding:8px 10px">${esc(c.examFormat.sectionC)}</div>` : ''}
                    </div>
                </div>`}
            </div>

            <div class="item-card">
                <div class="sub-card-header"><span class="sub-card-title">Mock Exam Score Tracker (Pass Mark: 50%)</span></div>
                <form id="addMockForm" class="flex-row mb-16">
                    <input type="text" class="field-input" name="name" placeholder="Mock name (e.g. ${esc(c.code)} CBE Mock 1)" style="flex:2;min-width:170px" required>
                    <input type="date" class="field-input" name="date" style="flex:1;min-width:140px" required>
                    <input type="number" class="field-input" name="score" min="0" max="100" placeholder="/ 100" style="width:100px" required>
                    <input type="text" class="field-input" name="notes" placeholder="Weak area / notes" style="flex:2;min-width:160px">
                    <button type="submit" class="btn-primary">Log Score</button>
                </form>
                ${state.mockExams.length === 0
                    ? `<div class="empty-placeholder">No mock exams logged yet.</div>`
                    : `<div style="overflow-x:auto"><table class="data-table"><thead><tr><th>Mock</th><th>Date</th><th>Score</th><th>Status</th><th>Notes</th><th></th></tr></thead><tbody>
                        ${state.mockExams.map((m) => `<tr><td><strong>${esc(m.name)}</strong></td><td class="muted-text">${esc(m.date)}</td><td><strong>${esc(m.score)}%</strong></td><td>${Number(m.score) >= 50 ? '<span class="conf-pill high">Pass</span>' : '<span class="conf-pill low">Review</span>'}</td><td class="muted-text">${esc(m.notes || '—')}</td><td><button type="button" class="btn-ghost btn-danger-ghost" data-del-mock="${esc(m.id)}">Remove</button></td></tr>`).join('')}
                    </tbody></table></div>`}
            </div>`;

        document.getElementById('addPracticeLinkForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const f = e.target;
            const url = safeUrl(f.url.value);
            if (!url) { showToast('Enter a valid http(s) URL.'); return; }
            state.practiceLinks[currentCourse] = state.practiceLinks[currentCourse] || [];
            state.practiceLinks[currentCourse].push({ id: uid('pl'), title: f.title.value.trim(), type: f.type.value, url });
            persist(); renderPracticeView(); showToast('Practice link added');
        });
        container.querySelectorAll('[data-del-pl]').forEach((b) => b.addEventListener('click', () => {
            state.practiceLinks[currentCourse] = (state.practiceLinks[currentCourse] || []).filter((l) => l.id !== b.getAttribute('data-del-pl'));
            persist(); renderPracticeView();
        }));
        container.querySelectorAll('[data-sb-chk]').forEach((chk) => chk.addEventListener('change', () => {
            state.checklist[chk.getAttribute('data-sb-chk')] = chk.checked; persist();
        }));
        document.getElementById('addMockForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const f = e.target;
            state.mockExams.unshift({ id: uid('mock'), name: f.name.value.trim(), date: f.date.value, score: Number(f.score.value), notes: f.notes.value.trim() });
            persist(); renderPracticeView(); showToast('Mock score logged');
        });
        container.querySelectorAll('[data-del-mock]').forEach((b) => b.addEventListener('click', () => {
            state.mockExams = state.mockExams.filter((m) => m.id !== b.getAttribute('data-del-mock'));
            persist(); renderPracticeView();
        }));
    }

    // ----------------------------------------------------------------------
    // Study Tracker View (imported from acca-mock-portal — Firestore synced!)
    // ----------------------------------------------------------------------
    async function loadTrackerData() {
        if (db && fbUser) {
            try {
                const snap = await db.collection('users').doc(fbUser.uid).collection('studyTracker').get();
                trackerEntries = [];
                snap.forEach((d) => trackerEntries.push({ id: d.id, ...d.data(), cloud: true }));
            } catch (err) {
                console.warn('Tracker cloud read failed:', err.message);
                trackerEntries = [...state.localTracker];
            }
        } else {
            trackerEntries = [...state.localTracker];
        }
        renderTrackerTable();
    }

    function renderTrackerView() {
        const container = document.getElementById('trackerContent');
        if (!container) return;
        const c = course();
        const today = new Date().toLocaleDateString('en-CA');
        const sections = currentCourse === 'fr'
            ? ['Section A (OTQs)', 'Section B (OT Cases)', 'Section C (CRQs)']
            : ['Section A (OT Cases)', 'Section B (CRQs)', 'Revision / Notes'];

        container.innerHTML = `
            <div class="item-card mb-20">
                <div class="sub-card-header"><span class="sub-card-title">Log Practice Session</span></div>
                <form id="trackerForm" class="tracker-form-grid">
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trSubject">Course / Subject</label>
                        <input type="text" id="trSubject" class="field-input" value="${esc(c.trackerSubject)}" required>
                    </div>
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trChapter">Chapter / Topic</label>
                        <select id="trChapter" class="field-select" required>
                            <option value="">Select Chapter</option>
                            ${c.chapters.map((ch) => `<option value="${esc(ch.title)}">${esc(ch.title)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trSource">Source</label>
                        <select id="trSource" class="field-select">
                            <option>Study Hub</option><option>Kaplan</option><option>BPP</option><option>Mixed</option><option>Other</option>
                        </select>
                    </div>
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trSection">Section</label>
                        <select id="trSection" class="field-select">
                            ${sections.map((s) => `<option>${esc(s)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trQty">Quantity</label>
                        <input type="text" id="trQty" class="field-input" placeholder="e.g. 10q" required>
                    </div>
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trTime">Time Spent (mins)</label>
                        <input type="number" id="trTime" class="field-input" min="1" placeholder="45" required>
                    </div>
                    <div class="field-group" style="margin-bottom:0">
                        <label for="trDate">Date</label>
                        <input type="date" id="trDate" class="field-input" value="${esc(today)}" required>
                    </div>
                    <div>
                        <button type="submit" id="trSubmitBtn" class="btn-primary btn-full">Log Session</button>
                    </div>
                </form>
            </div>

            <div class="item-card">
                <div class="sub-card-header" style="flex-wrap:wrap">
                    <span class="sub-card-title">Practice History</span>
                    <input type="search" id="trSearch" class="field-input" style="max-width:260px;padding:6px 12px" placeholder="Search chapter or subject (expands history)...">
                </div>
                <div style="overflow-x:auto">
                    <table class="data-table">
                        <thead><tr>
                            <th><button type="button" class="text-link-btn" data-tr-sort="dateStr">Date ↕</button></th>
                            <th><button type="button" class="text-link-btn" data-tr-sort="subject">Subject ↕</button></th>
                            <th><button type="button" class="text-link-btn" data-tr-sort="chapter">Chapter ↕</button></th>
                            <th><button type="button" class="text-link-btn" data-tr-sort="source">Source ↕</button></th>
                            <th>Section</th>
                            <th>Qty</th>
                            <th><button type="button" class="text-link-btn" data-tr-sort="timeMins">Mins ↕</button></th>
                            <th></th>
                        </tr></thead>
                        <tbody id="trTableBody"><tr><td colspan="8" style="text-align:center" class="muted-text">Loading tracker data...</td></tr></tbody>
                    </table>
                </div>
            </div>`;

        document.getElementById('trackerForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('trSubmitBtn');
            btn.disabled = true; btn.textContent = 'Saving...';
            const entry = {
                subject: document.getElementById('trSubject').value.trim(),
                chapter: document.getElementById('trChapter').value,
                source: document.getElementById('trSource').value,
                section: document.getElementById('trSection').value,
                qty: document.getElementById('trQty').value.trim(),
                timeMins: Number(document.getElementById('trTime').value),
                dateStr: document.getElementById('trDate').value
            };
            if (db && fbUser) {
                try {
                    await db.collection('users').doc(fbUser.uid).collection('studyTracker').add({
                        ...entry,
                        timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    showToast('Session logged');
                } catch {
                    state.localTracker.unshift({ id: uid('tr'), ...entry });
                    persist();
                    showToast('Saved locally');
                }
            } else {
                state.localTracker.unshift({ id: uid('tr'), ...entry });
                persist();
                showToast('Session logged locally');
            }
            document.getElementById('trQty').value = '';
            document.getElementById('trTime').value = '';
            btn.disabled = false; btn.textContent = 'Log Session';
            await loadTrackerData();
        });

        document.getElementById('trSearch').addEventListener('input', renderTrackerTable);
        container.querySelectorAll('[data-tr-sort]').forEach((b) => b.addEventListener('click', () => {
            const col = b.getAttribute('data-tr-sort');
            if (trackerSortCol === col) trackerSortAsc = !trackerSortAsc;
            else { trackerSortCol = col; trackerSortAsc = true; }
            renderTrackerTable();
        }));

        loadTrackerData();
    }

    function renderTrackerTable() {
        const tbody = document.getElementById('trTableBody');
        if (!tbody) return;
        const q = (document.getElementById('trSearch')?.value || '').trim().toLowerCase();
        const todayStr = new Date().toLocaleDateString('en-CA');
        const expandHistory = q.length >= 2;

        const filtered = trackerEntries.filter((it) => {
            if (!expandHistory) return it.dateStr === todayStr;
            return `${it.subject || ''} ${it.chapter || ''} ${it.source || ''} ${it.dateStr || ''}`.toLowerCase().includes(q);
        });

        filtered.sort((a, b) => {
            if (trackerSortCol === 'timeMins') {
                return trackerSortAsc ? (Number(a.timeMins) - Number(b.timeMins)) : (Number(b.timeMins) - Number(a.timeMins));
            }
            const va = String(a[trackerSortCol] || '').toLowerCase();
            const vb = String(b[trackerSortCol] || '').toLowerCase();
            if (va < vb) return trackerSortAsc ? -1 : 1;
            if (va > vb) return trackerSortAsc ? 1 : -1;
            return 0;
        });

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:24px" class="muted-text">${expandHistory ? 'No matching sessions found.' : 'No practice sessions logged today. Type in the search box to browse all history.'}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((it) => `<tr>
            <td>${esc(it.dateStr || '—')}</td>
            <td><strong>${esc(it.subject || '—')}</strong></td>
            <td>${esc(it.chapter || '—')}</td>
            <td><span class="area-pill">${esc(it.source || '—')}</span></td>
            <td class="muted-text">${esc(it.section || '—')}</td>
            <td style="font-weight:700;color:var(--acca-red)">${esc(it.qty || 0)}</td>
            <td class="muted-text">${esc(it.timeMins || 0)}m</td>
            <td><button type="button" class="btn-ghost btn-danger-ghost" data-del-tr="${esc(it.id)}" data-cloud="${it.cloud ? '1' : '0'}">Delete</button></td>
        </tr>`).join('');

        tbody.querySelectorAll('[data-del-tr]').forEach((b) => b.addEventListener('click', async () => {
            const id = b.getAttribute('data-del-tr');
            const isCloud = b.getAttribute('data-cloud') === '1';
            if (isCloud && db && fbUser) {
                try { await db.collection('users').doc(fbUser.uid).collection('studyTracker').doc(id).delete(); } catch {}
            } else {
                state.localTracker = state.localTracker.filter((x) => x.id !== id);
                persist();
            }
            showToast('Entry deleted');
            loadTrackerData();
        }));
    }

    // ----------------------------------------------------------------------
    // 30-Day FR Study Planner (imported from acca-mock-portal plannerData.js)
    // ----------------------------------------------------------------------
    function renderPlannerView() {
        const container = document.getElementById('plannerContent');
        if (!container) return;
        const plan = window.fr30DayPlan || [];
        if (!plan.length) {
            container.innerHTML = `<div class="empty-placeholder">30-Day Planner data not found.</div>`;
            return;
        }
        const dayData = plan.find((d) => d.day === plannerActiveDay) || plan[0];

        container.innerHTML = `
            <div class="item-card mb-16">
                <div class="sub-card-title mb-12">Select Day Roadmap</div>
                <div class="day-pills-bar">${plan.map((d) => `<button type="button" class="day-pill-btn ${d.day === dayData.day ? 'active' : ''}" data-day="${d.day}">Day ${d.day}</button>`).join('')}</div>
            </div>
            <h2 style="font-size:18px;margin-bottom:14px">Day ${dayData.day} — ${esc(dayData.focus)}</h2>
            <div class="practice-grid">
                <div class="item-card" style="border-top:4px solid #3b82f6"><div class="stat-label">Topic / Chapter</div><div style="font-weight:700;font-size:15px">${esc(dayData.topic)}</div></div>
                <div class="item-card" style="border-top:4px solid #f59e0b"><div class="stat-label">Study Hours &amp; Material</div><div style="font-weight:700;font-size:15px">${esc(dayData.hours)} • <span class="muted-text">${esc(dayData.material)}</span></div></div>
                <div class="item-card" style="border-top:4px solid #10b981"><div class="stat-label">Practice Target</div><div style="font-weight:600;font-size:14px">${esc(dayData.practice)} (${esc(dayData.numericals)})</div></div>
                <div class="item-card" style="border-top:4px solid #ec4899"><div class="stat-label">Key Focus Areas</div><ul style="padding-left:18px;font-size:13px">${(dayData.areas || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>
            </div>
            <div class="item-card">
                <div class="sub-card-title mb-12">Day ${dayData.day} Task Checklist (saved locally)</div>
                <div class="stack-list" style="gap:8px">${(dayData.tasks || []).map((task, idx) => {
                    const key = `planner_day_${dayData.day}_task_${idx}`;
                    const checked = localStorage.getItem(key) === 'true';
                    return `<label class="checkbox-label"><input type="checkbox" data-pl-key="${esc(key)}" ${checked ? 'checked' : ''}><span>${esc(task)}</span></label>`;
                }).join('')}</div>
            </div>`;

        container.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
            plannerActiveDay = Number(b.getAttribute('data-day'));
            renderPlannerView();
        }));
        container.querySelectorAll('[data-pl-key]').forEach((chk) => chk.addEventListener('change', () => {
            localStorage.setItem(chk.getAttribute('data-pl-key'), String(chk.checked));
        }));
    }

    // ----------------------------------------------------------------------
    // Exam Chart & Formula Guide (FR from acca-mock-portal + AA overview)
    // ----------------------------------------------------------------------
    function renderExamChartView() {
        const container = document.getElementById('examChartContent');
        const titleEl = document.getElementById('chartPageTitle');
        if (!container) return;

        if (currentCourse === 'aa') {
            titleEl.textContent = '(AA) Audit and Assurance — Exam Guide & Structure';
            container.innerHTML = `
                <div class="underline-tabs"><span class="tab-btn active">Sep 2026 – Jun 2027 Guide</span></div>
                <div class="practice-grid">
                    <div class="item-card" style="border-top:4px solid var(--acca-red)">
                        <div class="sub-card-title mb-12">Exam Pattern (3 hrs • 100 Marks • 50% Pass)</div>
                        <div class="stack-list" style="gap:10px">
                            <div class="area-pill" style="padding:10px 12px;font-size:12.5px"><strong>Section A (30 marks):</strong> 3 cases × 5 OTQs (2 marks each)</div>
                            <div class="area-pill" style="padding:10px 12px;font-size:12.5px"><strong>Section B (70 marks):</strong> 1×30m + 2×20m constructed-response</div>
                            <div class="area-pill" style="padding:10px 12px;font-size:12.5px"><strong>ISAs Cut-off:</strong> Issued up to 31 August 2025</div>
                        </div>
                    </div>
                    <div class="item-card" style="border-top:4px solid #10b981">
                        <div class="sub-card-title mb-12">Syllabus Areas A–F</div>
                        <ul style="padding-left:18px;font-size:13px;line-height:1.7">
                            <li><strong>Part A:</strong> Audit Framework &amp; Regulation (Ch 1–4, 14)</li>
                            <li><strong>Part B:</strong> Planning &amp; Risk Assessment (Ch 5–8, 10–11)</li>
                            <li><strong>Part C:</strong> Internal Control (Ch 9, 12–13)</li>
                            <li><strong>Part D:</strong> Audit Evidence (Ch 15–19, 21–28)</li>
                            <li><strong>Part E:</strong> Review &amp; Reporting (Ch 20, 29–31)</li>
                            <li><strong>Part F:</strong> Employability &amp; Technology Skills (CBE)</li>
                        </ul>
                    </div>
                </div>
                <div class="item-card">
                    <div class="sub-card-title mb-12">High-Scoring Answer Formula</div>
                    <p style="font-size:13.5px"><strong>Audit Risk:</strong> State scenario fact → Over/Understatement &amp; assertion → Direct substantive auditor response.<br>
                    <strong>Internal Control:</strong> Deficiency (what is missing) → Impact (business risk) → Specific actionable recommendation.</p>
                </div>`;
            return;
        }

        titleEl.textContent = 'ACCA FR Complete Study Guide & Formula Chart';
        const tabs = `
            <div class="underline-tabs">
                <button type="button" class="tab-btn ${chartActiveTab === 1 ? 'active' : ''}" data-ct="1">Smart Strategy (70+ Target)</button>
                <button type="button" class="tab-btn ${chartActiveTab === 2 ? 'active' : ''}" data-ct="2">Complete Syllabus &amp; Pattern</button>
                <button type="button" class="tab-btn ${chartActiveTab === 3 ? 'active' : ''}" data-ct="3">19-Standard Formula Chart</button>
            </div>`;

        let body = '';
        if (chartActiveTab === 1) {
            body = `<div class="practice-grid">
                <div class="item-card" style="border-top:4px solid #10b981">
                    <div class="sub-card-title mb-12">Section Strategy (Target 70+ Marks)</div>
                    <div class="stack-list" style="gap:10px">
                        <div class="material-item"><span><strong>Section A (30 Marks)</strong> — 15 OTQs</span><span class="conf-pill high">Target 25+</span></div>
                        <div class="material-item"><span><strong>Section B (30 Marks)</strong> — 3 OT Cases</span><span class="meta-pill-info">Target 24+</span></div>
                        <div class="material-item"><span><strong>Section C (40 Marks)</strong> — 2 CRQs × 20m</span><span class="conf-pill low">Target 30+</span></div>
                    </div>
                </div>
                <div class="item-card" style="border-top:4px solid #f59e0b">
                    <div class="sub-card-title mb-12">Most Important Topics</div>
                    <div class="stack-list" style="gap:7px;font-size:13px">
                        <div class="flex-row" style="justify-content:space-between"><strong>Consolidation (IFRS 10 &amp; 3)</strong><span>★★★★★</span></div>
                        <div class="flex-row" style="justify-content:space-between"><strong>Single Entity Financial Statements</strong><span>★★★★★</span></div>
                        <div class="flex-row" style="justify-content:space-between"><strong>IFRS 15 Revenue &amp; IAS 16 PPE</strong><span>★★★★★</span></div>
                        <div class="flex-row" style="justify-content:space-between"><strong>IAS 7 Statement of Cash Flows</strong><span>★★★★★</span></div>
                        <div class="flex-row" style="justify-content:space-between"><strong>IAS 36/38 &amp; Ratio Interpretation</strong><span>★★★★</span></div>
                    </div>
                </div>
            </div>
            <div class="practice-grid">
                <div class="item-card" style="border-top:4px solid #3b82f6">
                    <div class="sub-card-title mb-12">Daily Study Plan &amp; Time Rule (1.8m / mark)</div>
                    <div class="flex-row" style="gap:8px;margin-bottom:12px">
                        <span class="isa-chip">Sec A: max 54m</span>
                        <span class="isa-chip">Sec B: max 54m</span>
                        <span class="isa-chip">Sec C: max 72m</span>
                    </div>
                    <ul style="padding-left:18px;font-size:13px;line-height:1.65">
                        <li><strong>2h</strong> Learn &amp; understand standards</li>
                        <li><strong>2h</strong> Topic-wise kit practice</li>
                        <li><strong>1h</strong> Timed exam kit drills</li>
                        <li><strong>1h</strong> Short notes, formula sheet &amp; error review</li>
                    </ul>
                </div>
                <div class="item-card" style="border-top:4px solid #3b82f6;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:12px">
                    <strong style="font-size:16px">Official FR Formula Book PDF</strong>
                    <p class="muted-text">Download the printable 19-Standard Formula Chart PDF.</p>
                    <a href="${esc(CATALOG.fr.formulaBookUrl)}" target="_blank" rel="noopener noreferrer" class="btn-primary">Download Formula Book ↗</a>
                </div>
            </div>
            <div class="practice-grid">
                <div class="item-card" style="border-left:4px solid #10b981">
                    <div class="sub-card-title mb-12" style="color:var(--conf-high)">Exam Day Tips</div>
                    <ul style="padding-left:18px;font-size:13px;line-height:1.65">
                        <li>Read requirements carefully before diving into exhibits.</li>
                        <li>Show all workings clearly in Section C for partial marks.</li>
                        <li>Use exact IFRS titles and never leave an OTQ blank.</li>
                    </ul>
                </div>
                <div class="item-card" style="border-left:4px solid #d92d20">
                    <div class="sub-card-title mb-12" style="color:var(--conf-low)">Common Mistakes to Avoid</div>
                    <ul style="padding-left:18px;font-size:13px;line-height:1.65">
                        <li>Skipping conceptual framework or presentation rules.</li>
                        <li>Delaying timed Section C practice until the last week.</li>
                        <li>Not reviewing recurring calculation errors.</li>
                    </ul>
                </div>
            </div>`;
        } else if (chartActiveTab === 2) {
            body = `<div class="formula-grid">
                ${[
                    ['A. Context & Purpose', 'Regulatory & Conceptual Framework, qualitative characteristics, ethics.'],
                    ['B. Preparing Statements', 'SFP, SPLOCI, Statement of Changes in Equity, Statement of Cash Flows.'],
                    ['C. Recognition & Measurement', 'PPE, Intangibles, Impairment, Revenue (IFRS 15), Inventory (IAS 2).'],
                    ['D. Disclosures', 'Financial Instruments (IFRS 9), IAS 10 Events, IAS 37 Provisions.'],
                    ['E. Accounting Techniques', 'Leases (IFRS 16), Consolidation (IFRS 3, 10 & IAS 28), Foreign Currency.'],
                    ['F. Analysis & Interpretation', 'Profitability, liquidity, efficiency & gearing ratios, group interpretation.']
                ].map(([t, d]) => `<div class="formula-card"><div class="formula-card-title">${esc(t)}</div><p class="muted-text">${esc(d)}</p></div>`).join('')}
            </div>`;
        } else {
            body = `<div class="formula-grid">${(window.FR_FORMULAS || []).map((f) => `<div class="formula-card ${f.fullWidth ? 'full' : ''}" style="border-top-color:${esc(f.color)}">
                <div class="formula-card-title">${esc(f.title)}</div>
                <div class="${f.fullWidth ? 'formula-grid' : ''}" style="${f.fullWidth ? 'gap:8px' : ''}">
                    ${f.items.map(([lbl, val]) => `<div class="formula-item" style="border-left-color:${esc(f.color)}"><span class="formula-item-label">${esc(lbl)}</span><div class="formula-item-val">${esc(val)}</div></div>`).join('')}
                </div>
                ${f.footnote ? `<p class="muted-text mt-10">${esc(f.footnote)}</p>` : ''}
            </div>`).join('')}</div>`;
        }

        container.innerHTML = tabs + body;
        container.querySelectorAll('[data-ct]').forEach((b) => b.addEventListener('click', () => {
            chartActiveTab = Number(b.getAttribute('data-ct'));
            renderExamChartView();
        }));
    }

    // ----------------------------------------------------------------------
    // Profile & Study History View (imported from acca-mock-portal)
    // ----------------------------------------------------------------------
    function updateProfileStats() {
        const hrs = Math.floor(totalStudyMinutes / 60);
        const mins = totalStudyMinutes % 60;
        const formatted = `${hrs}h ${mins}m`;
        const profEl = document.getElementById('profStatTime');
        const homeEl = document.getElementById('homeStatTime');
        if (profEl) profEl.textContent = formatted;
        if (homeEl) homeEl.textContent = formatted;
    }

    function openReleaseNotesModal() {
        const info = window.APP_RELEASE_INFO || { version: '2.0.0', build: '2026.12.23', releaseDate: '23 Dec 2026', releases: [] };
        const hdr = document.getElementById('rnHeaderVersion');
        const meta = document.getElementById('rnFooterMeta');
        const body = document.getElementById('releaseNotesBody');
        if (hdr) hdr.textContent = `v${info.version}`;
        if (meta) meta.textContent = `Version ${info.version} (Build ${info.build}) • Released ${info.releaseDate}`;
        if (body) {
            body.innerHTML = (info.releases || []).map((r, idx) => `
                <article class="release-entry ${idx === 0 ? 'current' : ''}">
                    <div class="release-entry-head">
                        <div class="flex-row" style="gap:8px">
                            <span class="version-pill ${idx === 0 ? 'current' : ''}">v${esc(r.version)}</span>
                            <strong style="font-size:13.5px">${esc(r.title)}</strong>
                        </div>
                        <span class="muted-text" style="font-size:11.5px">${esc(r.date)} • Build ${esc(r.build)}</span>
                    </div>
                    <ul class="release-notes-list">
                        ${(r.notes || []).map((n) => `<li>${esc(n)}</li>`).join('')}
                    </ul>
                </article>
            `).join('');
        }
        openModal('releaseNotesModal');
    }

    async function renderProfileView() {
        const container = document.getElementById('profileContent');
        if (!container) return;
        const stored = window.AppStore.getCurrentUser();
        const name = fbUser ? (fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'ACCA Student')) : (stored?.name || 'ACCA Student');
        const email = fbUser ? (fbUser.email || '') : (stored?.email || 'Offline Mode');
        const initials = name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() || 'AS';

        const activeCh = Object.values(CATALOG).filter((c) => isCourseActive(c.id)).flatMap((c) => c.chapters);
        const totalBm = activeCh.filter((c) => state.chapters[c.docId]?.bookmarked).length;
        const totalMastered = activeCh.filter((c) => state.chapters[c.docId]?.completed || state.chapters[c.docId]?.confidence === 'high').length;
        const hrs = Math.floor(totalStudyMinutes / 60);
        const mins = totalStudyMinutes % 60;

        container.innerHTML = `
            <div class="profile-banner">
                <div class="profile-avatar">${esc(initials)}</div>
                <div style="flex:1;min-width:200px">
                    <h2 style="font-size:24px;margin-bottom:4px" id="profNameDisp">${esc(name)}</h2>
                    <p style="opacity:.85;font-size:13.5px">${esc(email)}</p>
                </div>
                <button type="button" class="btn-outline" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.45)" id="toggleEditNameBtn">Edit Name</button>
            </div>
            <div class="item-card mb-16" id="editNameBox" style="display:none">
                <div class="flex-row">
                    <input type="text" id="profNameInput" class="field-input" style="max-width:300px" value="${esc(name)}">
                    <button type="button" class="btn-primary" id="saveProfNameBtn">Save Changes</button>
                </div>
            </div>
            <div class="stats-grid">
                <div class="stat-card"><div class="stat-label">Total Bookmarks</div><div class="stat-value">${totalBm}</div></div>
                <div class="stat-card"><div class="stat-label">Mastered / Completed</div><div class="stat-value high">${totalMastered}</div></div>
                <div class="stat-card"><div class="stat-label">Total Study Time (AA)</div><div class="stat-value" id="profStatTime">${hrs}h ${mins}m</div></div>
            </div>
            <div class="item-card mb-16">
                <div class="sub-card-title mb-12">Session Study History</div>
                <div id="sessionHistoryBox" class="muted-text">Loading history...</div>
            </div>
            <div class="item-card">
                <div class="sub-card-title mb-12">Settings &amp; About</div>
                <div class="settings-list">
                    <div class="settings-row">
                        <div>
                            <strong>Appearance</strong>
                            <div class="muted-text">Switch between Light and Dark theme.</div>
                        </div>
                        <button type="button" class="btn-outline" id="settingsThemeBtn">${document.body.classList.contains('theme-dark') ? 'Dark Mode' : 'Light Mode'}</button>
                    </div>
                    <div class="settings-row">
                        <div>
                            <div class="flex-row" style="gap:8px">
                                <strong>App Version</strong>
                                <span class="version-pill current">v${esc((window.APP_RELEASE_INFO && window.APP_RELEASE_INFO.version) || '2.0.0')}</span>
                            </div>
                            <div class="muted-text">Build ${esc((window.APP_RELEASE_INFO && window.APP_RELEASE_INFO.build) || '2026.12.23')} • Released ${esc((window.APP_RELEASE_INFO && window.APP_RELEASE_INFO.releaseDate) || '23 December 2026')}</div>
                        </div>
                        <button type="button" class="btn-outline" id="openReleaseNotesBtn">View Release Notes</button>
                    </div>
                    <div class="settings-row">
                        <div>
                            <strong style="color:var(--acca-red)">Sign Out</strong>
                            <div class="muted-text">Log out of your account on this device.</div>
                        </div>
                        <button type="button" class="btn-outline" style="color:var(--acca-red);border-color:var(--acca-red)" id="profLogoutBtn">Sign Out</button>
                    </div>
                </div>
            </div>
            <div class="profile-version-footer">
                Version ${esc((window.APP_RELEASE_INFO && window.APP_RELEASE_INFO.version) || '2.0.0')} (Build ${esc((window.APP_RELEASE_INFO && window.APP_RELEASE_INFO.build) || '2026.12.23')}) •
                <button type="button" class="text-link-btn" style="color:var(--acca-red)" id="footerReleaseNotesBtn">Release Notes</button>
            </div>`;

        document.getElementById('settingsThemeBtn').addEventListener('click', () => {
            const next = document.body.classList.contains('theme-dark') ? 'light' : 'dark';
            window.AppStore.setTheme(next);
            document.getElementById('themeToggleLabel').textContent = next === 'dark' ? 'Dark' : 'Light';
            document.getElementById('settingsThemeBtn').textContent = next === 'dark' ? 'Dark Mode' : 'Light Mode';
        });
        document.getElementById('openReleaseNotesBtn').addEventListener('click', openReleaseNotesModal);
        document.getElementById('footerReleaseNotesBtn').addEventListener('click', openReleaseNotesModal);

        document.getElementById('toggleEditNameBtn').addEventListener('click', () => {
            const box = document.getElementById('editNameBox');
            box.style.display = box.style.display === 'none' ? 'block' : 'none';
        });
        document.getElementById('saveProfNameBtn').addEventListener('click', async () => {
            const newName = document.getElementById('profNameInput').value.trim();
            if (!newName) return;
            if (fbUser && db) {
                try {
                    await fbUser.updateProfile({ displayName: newName });
                    await db.collection('users').doc(fbUser.uid).update({ displayName: newName });
                } catch {}
            } else {
                const u = window.AppStore.getCurrentUser() || {};
                window.AppStore.setCurrentUser({ ...u, name: newName });
            }
            applyAccountUI();
            renderProfileView();
            showToast('Name updated');
        });
        document.getElementById('profLogoutBtn').addEventListener('click', signOutUser);

        const histBox = document.getElementById('sessionHistoryBox');
        if (!fbUser || !db) {
            histBox.innerHTML = 'Sign in to view your synced session history.';
            return;
        }
        try {
            const snap = await db.collection('users').doc(fbUser.uid).collection('sessions').get();
            if (snap.empty) { histBox.innerHTML = 'No study sessions recorded yet.'; return; }
            const grouped = {};
            let sum = 0;
            let aaSessionCount = 0;
            snap.forEach((doc) => {
                const s = doc.data();
                // Exclude legacy untagged / FR sessions so old FR study time is never shown
                if (s.course !== 'aa') return;
                aaSessionCount++;
                sum += s.durationMinutes || 0;
                const d = s.date || 'Unknown';
                if (!grouped[d]) grouped[d] = { mins: 0, count: 0 };
                grouped[d].mins += s.durationMinutes || 0;
                grouped[d].count++;
            });
            totalStudyMinutes = sum;
            updateProfileStats();
            if (aaSessionCount === 0) {
                histBox.innerHTML = 'No AA study sessions recorded yet.';
                return;
            }
            const rows = Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0]));
            histBox.innerHTML = `<div style="overflow-x:auto"><table class="data-table">
                <thead><tr><th>Date</th><th>Duration</th><th>Sessions</th></tr></thead>
                <tbody>${rows.map(([date, g]) => `<tr><td>${esc(date)}</td><td><strong style="color:var(--acca-red)">${Math.floor(g.mins / 60)}h ${g.mins % 60}m</strong></td><td>${g.count}</td></tr>`).join('')}</tbody>
            </table></div>`;
        } catch {
            histBox.innerHTML = 'Unable to load session history right now.';
        }
    }

    // ----------------------------------------------------------------------
    // Global Search View
    // ----------------------------------------------------------------------
    function renderSearchResults(query) {
        const container = document.getElementById('searchResults');
        if (!container) return;
        const q = (query || '').trim().toLowerCase();
        if (!q) {
            container.innerHTML = `<div class="empty-placeholder" style="padding:36px">Search across AA, FR &amp; CSEB chapters, ISA/IFRS tags, notes, highlights, links, flashcards, and glossary.</div>`;
            return;
        }
        const results = [];
        Object.values(CATALOG).filter((c) => isCourseActive(c.id)).forEach((c) => {
            c.chapters.forEach((ch) => {
                const cs = state.chapters[ch.docId] || {};
                const rich = getChapterContent(ch.docId).notesHtml.replace(/<[^>]*>/g, '');
                if (`${ch.title} ${ch.summary} ${(ch.isas || []).join(' ')} ${cs.note || ''} ${rich}`.toLowerCase().includes(q)) {
                    results.push({ type: `${c.code} Chapter`, title: ch.title, snippet: ch.summary, action: () => { switchCourse(c.id); jumpToChapter(ch.docId); } });
                }
                getCombinedLinks(ch.docId).forEach((l) => {
                    if (`${l.title} ${l.url}`.toLowerCase().includes(q)) {
                        results.push({ type: `${c.code} Link`, title: l.title, snippet: l.url, href: safeUrl(l.url) });
                    }
                });
            });
        });
        state.highlights.forEach((h) => {
            if (h.text.toLowerCase().includes(q)) {
                const ch = chapterById(h.chapterId);
                results.push({ type: 'Highlight', title: ch ? ch.title : 'Highlight', snippet: h.text, action: () => { if (ch) switchCourse(ch.courseId); switchView('chapters'); switchChapterTab('highlights'); } });
            }
        });
        getAllFlashcards().forEach((fc) => {
            if (`${fc.front} ${fc.back}`.toLowerCase().includes(q)) {
                results.push({ type: 'AA Flashcard', title: fc.front, snippet: fc.back, action: () => { switchCourse('aa'); fcFilter = fc.chapterId; fcIndex = 0; fcFlipped = false; fcDeckOrder = null; switchView('flashcards'); } });
            }
        });
        getAllQuizQuestions().forEach((qz) => {
            if (`${qz.question} ${qz.explanation || ''}`.toLowerCase().includes(q)) {
                results.push({ type: 'AA Quiz', title: qz.question, snippet: qz.explanation || 'Section A practice question', action: () => { switchCourse('aa'); quizFilter = qz.chapterId; quizIndex = 0; quizShowSummary = false; switchView('quizzes'); } });
            }
        });
        GLOSSARY.forEach((g) => {
            if (`${g.term} ${g.def}`.toLowerCase().includes(q)) {
                results.push({ type: 'AA Glossary', title: g.term, snippet: g.def, action: () => { switchCourse('aa'); jumpToChapter('aa_glossary'); } });
            }
        });
        if (!results.length) {
            container.innerHTML = `<div class="empty-placeholder" style="padding:36px">No results for "<strong>${esc(query)}</strong>".</div>`;
            return;
        }
        container.innerHTML = `<div class="muted-text mb-12">${results.length} result(s)</div><div class="stack-list">${results.slice(0, 60).map((r, i) =>
            r.href
                ? `<a class="item-card" href="${esc(r.href)}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none"><div class="flex-row" style="margin-bottom:4px"><span class="area-pill">${esc(r.type)}</span><strong style="color:var(--text-primary)">${esc(r.title)}</strong></div><div class="muted-text">${esc(r.snippet)}</div></a>`
                : `<button type="button" class="item-card" data-sr="${i}" style="text-align:left;width:100%"><div class="flex-row" style="margin-bottom:4px"><span class="area-pill">${esc(r.type)}</span><strong style="color:var(--text-primary)">${esc(r.title)}</strong></div><div class="muted-text">${esc(r.snippet)}</div></button>`
        ).join('')}</div>`;
        container.querySelectorAll('[data-sr]').forEach((b) => b.addEventListener('click', () => results[Number(b.getAttribute('data-sr'))]?.action?.()));
    }

    // ----------------------------------------------------------------------
    // Navigation, Modals, Dropdowns & Sign Out
    // ----------------------------------------------------------------------
    function closeAllDropdowns() {
        document.querySelectorAll('.dropdown-panel.open').forEach((p) => p.classList.remove('open'));
        ['courseSwitcherBtn', 'toolsBtn', 'notifBtn', 'syncBtn', 'accountBtn'].forEach((id) => {
            document.getElementById(id)?.setAttribute('aria-expanded', 'false');
        });
    }

    function updateToolsStatus() {
        const calcOpen = document.getElementById('calculatorWidget')?.classList.contains('open');
        const scratchOpen = document.getElementById('scratchpadWidget')?.classList.contains('open');
        const cEl = document.getElementById('toolCalcStatus');
        const sEl = document.getElementById('toolScratchStatus');
        if (cEl) { cEl.textContent = calcOpen ? 'Open' : 'Off'; cEl.classList.toggle('on', Boolean(calcOpen)); }
        if (sEl) { sEl.textContent = scratchOpen ? 'Open' : 'Off'; sEl.classList.toggle('on', Boolean(scratchOpen)); }
    }

    function setupDropdown(btnId, panelId) {
        const btn = document.getElementById(btnId);
        const panel = document.getElementById(panelId);
        if (!btn || !panel) return;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const willOpen = !panel.classList.contains('open');
            closeAllDropdowns();
            panel.classList.toggle('open', willOpen);
            btn.setAttribute('aria-expanded', String(willOpen));
        });
    }

    function renderActiveView() {
        const id = document.querySelector('.view-panel.active')?.id || 'view-chapters';
        if (id === 'view-mylearning') renderMyLearning();
        if (id === 'view-chapters') switchChapterTab(document.querySelector('.tab-btn[data-tab].active')?.getAttribute('data-tab') || 'toc');
        if (id === 'view-flashcards') renderFlashcardsView();
        if (id === 'view-quizzes') renderQuizzesView();
        if (id === 'view-practice') renderPracticeView();
        if (id === 'view-tracker') renderTrackerView();
        if (id === 'view-planner') renderPlannerView();
        if (id === 'view-examchart') renderExamChartView();
        if (id === 'view-profile') renderProfileView();
        if (id === 'view-search') renderSearchResults(document.getElementById('globalSearchInput')?.value || '');
    }

    function switchView(viewName, updateHash = true) {
        const valid = ['mylearning', 'chapters', 'flashcards', 'quizzes', 'practice', 'tracker', 'planner', 'examchart', 'profile', 'search'];
        const target = valid.includes(viewName) ? viewName : 'mylearning';
        document.body.classList.toggle('on-home', target === 'mylearning');
        document.querySelectorAll('.rail-item').forEach((b) => b.classList.toggle('active', b.getAttribute('data-view') === target));
        document.querySelectorAll('.view-panel').forEach((p) => p.classList.toggle('active', p.id === `view-${target}`));
        document.getElementById('hubRail').classList.remove('mobile-open');
        if (updateHash) {
            const hashVal = target === 'mylearning' ? '#home' : `#${target}`;
            if (window.location.hash !== hashVal) history.replaceState(null, '', hashVal);
        }
        renderActiveView();
    }

    function switchChapterTab(tabName) {
        document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === tabName));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
        if (tabName === 'toc') renderToc();
        if (tabName === 'confidence') renderConfidenceTab();
        if (tabName === 'notes') renderNotesTab();
        if (tabName === 'bookmarks') renderBookmarksTab();
        if (tabName === 'highlights') renderHighlightsTab();
    }

    function jumpToChapter(docId) {
        switchView('chapters');
        const sel = document.getElementById('tocFilter');
        if (sel) sel.value = 'all';
        expandedSet.add(docId);
        switchChapterTab('toc');
        setTimeout(() => document.getElementById(`row-${docId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    }

    function openModal(id) { document.getElementById(id)?.classList.add('open'); }
    function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

    async function signOutUser() {
        try {
            if (fbUser && db && currentSessionId) {
                await db.collection('users').doc(fbUser.uid).collection('sessions').doc(currentSessionId).update({
                    logoutTime: firebase.firestore.FieldValue.serverTimestamp()
                }).catch(() => {});
            }
            stopStudyTimer();
            if (auth && fbUser) await auth.signOut();
        } catch {}
        window.AppStore.setCurrentUser(null);
        window.location.href = 'index.html';
    }

    // ----------------------------------------------------------------------
    // Boot
    // ----------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        window.AppStore.setTheme(window.AppStore.getTheme());
        document.getElementById('themeToggleLabel').textContent = document.body.classList.contains('theme-dark') ? 'Dark' : 'Light';

        applyAccountUI();
        updateCourseHeader();
        setInterval(updateCountdown, 60000);

        // Route initial view from URL hash, defaulting to Homepage (#home / view-mylearning)
        const initialHash = (window.location.hash || '').replace('#', '').toLowerCase();
        const initialView = initialHash === '' || initialHash === 'home' ? 'mylearning' : initialHash;
        switchView(initialView, false);

        window.addEventListener('hashchange', () => {
            const h = (window.location.hash || '').replace('#', '').toLowerCase();
            switchView(h === '' || h === 'home' ? 'mylearning' : h, false);
        });

        // Populate AA modal selects
        const aaOpts = CATALOG.aa.chapters.map((c) => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');
        document.getElementById('fcChapterSelect').innerHTML = aaOpts;
        document.getElementById('qzChapterSelect').innerHTML = aaOpts;

        // Observe Firebase Auth state
        if (auth) {
            auth.onAuthStateChanged((user) => {
                fbUser = user || null;
                if (fbUser) {
                    if (!currentSessionId && db) {
                        currentSessionId = Date.now().toString();
                        db.collection('users').doc(fbUser.uid).collection('sessions').doc(currentSessionId).set({
                            sessionId: currentSessionId,
                            course: currentCourse,
                            loginTime: firebase.firestore.FieldValue.serverTimestamp(),
                            logoutTime: null,
                            durationMinutes: 0,
                            date: new Date().toLocaleDateString('en-CA')
                        }, { merge: true }).catch(() => {});
                    }
                    applyAccountUI();
                    loadCloudCourseContent();
                    loadCloudProgress();
                    startStudyTimer();
                } else {
                    stopStudyTimer();
                    applyAccountUI();
                }
            });
        }

        // Rail toggle
        document.getElementById('menuToggleBtn').addEventListener('click', () => {
            const rail = document.getElementById('hubRail');
            if (window.innerWidth <= 720) rail.classList.toggle('mobile-open');
            else rail.classList.toggle('expanded');
        });

        // Dropdowns (including unified Tools menu)
        setupDropdown('courseSwitcherBtn', 'courseSwitcherPanel');
        setupDropdown('toolsBtn', 'toolsPanel');
        setupDropdown('notifBtn', 'notifPanel');
        setupDropdown('syncBtn', 'syncPanel');
        setupDropdown('accountBtn', 'accountPanel');
        document.addEventListener('click', closeAllDropdowns);
        document.querySelectorAll('.dropdown-panel').forEach((p) => p.addEventListener('click', (e) => e.stopPropagation()));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeAllDropdowns();
                document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
            }
        });

        document.querySelectorAll('[data-switch-course]').forEach((b) => b.addEventListener('click', () => {
            closeAllDropdowns();
            switchCourse(b.getAttribute('data-switch-course'));
        }));
        document.getElementById('openMyLearningFromMenu').addEventListener('click', () => { closeAllDropdowns(); switchView('mylearning'); });
        document.getElementById('openProfileBtn').addEventListener('click', () => { closeAllDropdowns(); switchView('profile'); });
        document.getElementById('openReleaseNotesMenuBtn').addEventListener('click', () => { closeAllDropdowns(); openReleaseNotesModal(); });
        document.getElementById('themeToggleBtn').addEventListener('click', () => {
            const next = document.body.classList.contains('theme-dark') ? 'light' : 'dark';
            window.AppStore.setTheme(next);
            document.getElementById('themeToggleLabel').textContent = next === 'dark' ? 'Dark' : 'Light';
        });
        document.getElementById('logoutBtn').addEventListener('click', signOutUser);

        // Rail navigation
        document.querySelectorAll('.rail-item[data-view]').forEach((b) => b.addEventListener('click', () => switchView(b.getAttribute('data-view'))));
        // Chapter tabs
        document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.addEventListener('click', () => switchChapterTab(b.getAttribute('data-tab'))));

        // Filter & expand/collapse
        document.getElementById('tocFilter').addEventListener('change', renderToc);
        document.getElementById('expandAllBtn').addEventListener('click', () => {
            getFilteredChapters().forEach((c) => {
                expandedSet.add(c.docId);
                const row = document.getElementById(`row-${c.docId}`);
                if (row) {
                    row.classList.add('open');
                    row.querySelector('[data-toggle-ch]')?.setAttribute('aria-expanded', 'true');
                }
            });
        });
        document.getElementById('collapseAllBtn').addEventListener('click', () => {
            expandedSet.clear();
            document.querySelectorAll('#tocList .chapter-row.open').forEach((row) => {
                row.classList.remove('open');
                row.querySelector('[data-toggle-ch]')?.setAttribute('aria-expanded', 'false');
            });
        });

        // Lazy notifications render & debounced global search
        document.getElementById('notifBtn').addEventListener('click', renderNotifications);
        document.getElementById('globalSearchInput').addEventListener('input', debounce((e) => renderSearchResults(e.target.value), 120));
        window.addEventListener('beforeunload', flushPersist);

        // Unified Tools Menu → Calculator & Scratchpad widgets
        document.getElementById('toolsBtn').addEventListener('click', updateToolsStatus);
        document.getElementById('toolCalcItem').addEventListener('click', () => {
            const w = document.getElementById('calculatorWidget');
            w.classList.toggle('open');
            if (w.classList.contains('open')) { bringWidgetToFront(w); clampWidget(w); }
            updateToolsStatus();
            closeAllDropdowns();
        });
        document.getElementById('toolScratchItem').addEventListener('click', () => {
            const w = document.getElementById('scratchpadWidget');
            w.classList.toggle('open');
            if (w.classList.contains('open')) { bringWidgetToFront(w); clampWidget(w); }
            updateToolsStatus();
            closeAllDropdowns();
        });
        document.getElementById('toolOpenBothBtn').addEventListener('click', () => {
            const c = document.getElementById('calculatorWidget');
            const s = document.getElementById('scratchpadWidget');
            c.classList.add('open');
            s.classList.add('open');
            clampWidget(c);
            clampWidget(s);
            updateToolsStatus();
            closeAllDropdowns();
        });
        document.getElementById('toolCloseAllBtn').addEventListener('click', () => {
            document.getElementById('calculatorWidget').classList.remove('open');
            document.getElementById('scratchpadWidget').classList.remove('open');
            updateToolsStatus();
            closeAllDropdowns();
        });

        // Draggable Floating Widgets (Calculator & Scratchpad)
        let topWidgetZ = 82;
        function bringWidgetToFront(el) {
            // Keep below topbar/dropdowns (z-index: 95) and modals (120)
            if (topWidgetZ >= 89) {
                document.querySelectorAll('.floating-widget').forEach((w) => { w.style.zIndex = '80'; });
                topWidgetZ = 81;
            }
            el.style.zIndex = String(++topWidgetZ);
        }

        function getTopbarOffset() {
            return (document.querySelector('.hub-topbar')?.offsetHeight || 58) + 4;
        }

        function clampWidget(el, desiredLeft, desiredTop) {
            if (!el || !el.classList.contains('open')) return;
            const hasInline = el.style.left !== '' && el.style.top !== '';
            if (desiredLeft === undefined && !hasInline) return;
            const rect = el.getBoundingClientRect();
            const minLeft = 4;
            const minTop = getTopbarOffset();
            const maxLeft = Math.max(minLeft, window.innerWidth - rect.width - 4);
            const maxTop = Math.max(minTop, window.innerHeight - 44);
            const nextLeft = Math.min(Math.max(desiredLeft !== undefined ? desiredLeft : rect.left, minLeft), maxLeft);
            const nextTop = Math.min(Math.max(desiredTop !== undefined ? desiredTop : rect.top, minTop), maxTop);
            el.style.left = `${Math.round(nextLeft)}px`;
            el.style.top = `${Math.round(nextTop)}px`;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            return { left: Math.round(nextLeft), top: Math.round(nextTop) };
        }

        function makeWidgetDraggable(el, storageKey) {
            if (!el) return;
            const handle = el.querySelector('.widget-header');
            if (!handle) return;

            // Restore saved position if valid
            try {
                const raw = localStorage.getItem(storageKey);
                if (raw) {
                    const pos = JSON.parse(raw);
                    if (Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
                        el.style.left = `${pos.left}px`;
                        el.style.top = `${pos.top}px`;
                        el.style.right = 'auto';
                        el.style.bottom = 'auto';
                    }
                }
            } catch {}

            el.addEventListener('pointerdown', () => bringWidgetToFront(el));

            let dragging = false;
            let pointerId = null;
            let offsetX = 0;
            let offsetY = 0;

            handle.addEventListener('pointerdown', (e) => {
                if (e.button !== 0 || e.target.closest('button')) return;
                dragging = true;
                pointerId = e.pointerId;
                bringWidgetToFront(el);
                const rect = el.getBoundingClientRect();
                offsetX = e.clientX - rect.left;
                offsetY = e.clientY - rect.top;
                el.style.left = `${Math.round(rect.left)}px`;
                el.style.top = `${Math.round(rect.top)}px`;
                el.style.right = 'auto';
                el.style.bottom = 'auto';
                el.classList.add('dragging');
                handle.setPointerCapture?.(pointerId);
                e.preventDefault();
            });

            handle.addEventListener('pointermove', (e) => {
                if (!dragging || e.pointerId !== pointerId) return;
                clampWidget(el, e.clientX - offsetX, e.clientY - offsetY);
            });

            const stopDrag = (e) => {
                if (!dragging || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
                dragging = false;
                el.classList.remove('dragging');
                handle.releasePointerCapture?.(pointerId);
                pointerId = null;
                const pos = clampWidget(el);
                if (pos) {
                    try { localStorage.setItem(storageKey, JSON.stringify(pos)); } catch {}
                }
            };

            handle.addEventListener('pointerup', stopDrag);
            handle.addEventListener('pointercancel', stopDrag);
            // Double-click header resets widget back to default dock position
            handle.addEventListener('dblclick', (e) => {
                if (e.target.closest('button')) return;
                el.style.left = '';
                el.style.top = '';
                el.style.right = '';
                el.style.bottom = '';
                try { localStorage.removeItem(storageKey); } catch {}
                showToast('Widget position reset');
            });
        }

        const calcEl = document.getElementById('calculatorWidget');
        const scratchEl = document.getElementById('scratchpadWidget');
        makeWidgetDraggable(calcEl, 'acca_calc_pos_v1');
        makeWidgetDraggable(scratchEl, 'acca_scratch_pos_v1');
        window.addEventListener('resize', () => {
            clampWidget(calcEl);
            clampWidget(scratchEl);
        });

        document.getElementById('closeCalcBtn').addEventListener('click', () => {
            document.getElementById('calculatorWidget').classList.remove('open');
            updateToolsStatus();
        });
        const calcDisp = document.getElementById('calcDisplay');
        document.querySelectorAll('[data-calc]').forEach((b) => b.addEventListener('click', () => {
            const k = b.getAttribute('data-calc');
            if (k === 'C') calcDisp.value = '';
            else if (k === '=') {
                try { calcDisp.value = String(evaluateExpression(calcDisp.value)); } catch { calcDisp.value = 'Error'; }
            } else {
                if (calcDisp.value === 'Error') calcDisp.value = '';
                calcDisp.value += k;
            }
        }));

        // Scratchpad widget (same localStorage key as acca-mock-portal)
        const scratchBox = document.getElementById('scratchpadTextarea');
        scratchBox.value = localStorage.getItem(window.AppStore.KEYS.SCRATCHPAD) || '';
        scratchBox.addEventListener('input', () => localStorage.setItem(window.AppStore.KEYS.SCRATCHPAD, scratchBox.value));
        document.getElementById('closeScratchBtn').addEventListener('click', () => {
            document.getElementById('scratchpadWidget').classList.remove('open');
            updateToolsStatus();
        });
        document.getElementById('clearScratchBtn').addEventListener('click', () => {
            scratchBox.value = '';
            localStorage.removeItem(window.AppStore.KEYS.SCRATCHPAD);
        });
        updateToolsStatus();

        // Rich Notes Modal Clear button
        document.getElementById('clearRichNoteBtn').addEventListener('click', () => {
            if (quill && quill.root) quill.root.innerHTML = '';
            document.getElementById('notesModalCustomTitle').value = '';
            showToast('Rich note cleared — click Save Changes to apply');
        });

        // Rich Notes Modal events
        document.getElementById('addModalLinkBtn').addEventListener('click', () => {
            const title = document.getElementById('modalLinkTitle').value.trim();
            const url = safeUrl(document.getElementById('modalLinkUrl').value);
            if (!title || !url) { showToast('Provide a valid link title and URL.'); return; }
            if (editingLinkIdx !== -1) {
                editingLinks[editingLinkIdx] = { title, url };
                editingLinkIdx = -1;
                document.getElementById('addModalLinkBtn').textContent = 'Add Link';
            } else {
                editingLinks.push({ title, url });
            }
            document.getElementById('modalLinkTitle').value = '';
            document.getElementById('modalLinkUrl').value = '';
            renderModalLinksList();
        });
        document.getElementById('saveNotesModalBtn').addEventListener('click', saveNotesModal);

        // Modals close
        document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.getAttribute('data-close'))));
        document.querySelectorAll('.modal-backdrop').forEach((bg) => bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.remove('open'); }));

        // Exam Date modal
        document.getElementById('examDateBtn').addEventListener('click', () => {
            document.getElementById('examDateModalTitle').textContent = `Set ${course().code} Exam Date`;
            document.getElementById('examDateInput').value = state.examDates[currentCourse] || course().defaultExamDate;
            openModal('examDateModal');
        });
        document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
            document.getElementById('examDateInput').value = b.getAttribute('data-preset');
        }));
        document.getElementById('saveExamDateBtn').addEventListener('click', () => {
            const val = document.getElementById('examDateInput').value;
            if (!val) return;
            state.examDates[currentCourse] = val;
            persist();
            updateCountdown();
            renderBanner();
            if (document.getElementById('view-mylearning').classList.contains('active')) renderMyLearning();
            closeModal('examDateModal');
            showToast(`${course().code} exam date updated`);
        });

        // New Flashcard & Quiz Question
        document.getElementById('openNewFlashcardBtn').addEventListener('click', () => openModal('newFlashcardModal'));
        document.getElementById('newFlashcardForm').addEventListener('submit', (e) => {
            e.preventDefault();
            state.customFlashcards.unshift({
                id: uid('fc'),
                chapterId: document.getElementById('fcChapterSelect').value,
                front: document.getElementById('fcFrontInput').value.trim(),
                back: document.getElementById('fcBackInput').value.trim()
            });
            fcDeckOrder = null; fcIndex = 0; fcFlipped = false; persist();
            e.target.reset(); closeModal('newFlashcardModal'); renderFlashcardsView(); showToast('Flashcard added');
        });
        document.getElementById('openNewQuizBtn').addEventListener('click', () => openModal('newQuizModal'));
        document.getElementById('newQuizForm').addEventListener('submit', (e) => {
            e.preventDefault();
            state.customQuiz.push({
                id: uid('q'),
                chapterId: document.getElementById('qzChapterSelect').value,
                question: document.getElementById('qzPromptInput').value.trim(),
                options: [0, 1, 2, 3].map((i) => document.getElementById(`qzOpt${i}`).value.trim()),
                correct: Number(e.target.querySelector('input[name="qzCorrect"]:checked').value),
                explanation: document.getElementById('qzExplainInput').value.trim()
            });
            persist(); e.target.reset(); closeModal('newQuizModal'); renderQuizzesView(); showToast('Question added');
        });

        // Export / Import Backup
        document.getElementById('exportDataBtn').addEventListener('click', () => {
            const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `acca-study-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(a.href);
            showToast('Backup exported');
        });
        document.getElementById('importDataInput').addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const parsed = JSON.parse(String(reader.result));
                    window.AppStore.saveState(parsed);
                    Object.keys(localNotesCache).forEach((k) => delete localNotesCache[k]);
                    state = loadMergedState();
                    currentCourse = isCourseActive(currentCourse) ? currentCourse : firstActiveCourseId();
                    updateCourseHeader();
                    renderActiveView();
                    showToast('Backup imported');
                } catch {
                    showToast('Invalid JSON backup file');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        });
    });
})();
