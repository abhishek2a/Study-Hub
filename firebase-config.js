// ==========================================================================
// Firebase v8 Configuration & Cloud/Local Storage Adapter
// Imported directly from acca-mock-portal (project: accahub-587a4)
// Preserves all existing Firestore collections & document IDs verbatim.
// ==========================================================================

window.FIREBASE_CONFIG = {
    apiKey: "AIzaSyCnL8zEma0QfE0GIUsTilPI096d9KhFCvQ",
    authDomain: "accahub-587a4.firebaseapp.com",
    projectId: "accahub-587a4",
    storageBucket: "accahub-587a4.firebasestorage.app",
    messagingSenderId: "86306342854",
    appId: "1:86306342854:web:46b1625c44e5aae69b14c7",
    measurementId: "G-HL9M8NWKJK"
};

window.FirebaseBackend = (function () {
    let auth = null;
    let db = null;
    let initialized = false;

    function init() {
        if (initialized) return { auth, db };
        if (typeof firebase === 'undefined') {
            console.warn('Firebase SDK not loaded — running in Local Mode.');
            return { auth: null, db: null };
        }
        try {
            if (!firebase.apps.length) {
                firebase.initializeApp(window.FIREBASE_CONFIG);
            }
            // App Check enabled only on non-local origins (matching acca-mock-portal)
            const host = window.location.hostname;
            if (host !== 'localhost' && host !== '127.0.0.1' && host !== '' && firebase.appCheck) {
                try {
                    firebase.appCheck().activate(
                        new firebase.appCheck.ReCaptchaV3Provider('6LcRySgtAAAAADDwDo2z-_MKx5FKaapKYAFhdH8O'),
                        true
                    );
                } catch (err) {
                    console.warn('App Check skipped:', err.message);
                }
            }
            auth = firebase.auth();
            db = firebase.firestore();
            db.enablePersistence({ synchronizeTabs: true }).catch((err) => {
                if (err.code === 'failed-precondition') {
                    console.warn('Firestore persistence notice: multiple tabs open');
                } else if (err.code === 'unimplemented') {
                    console.warn('Firestore persistence notice: browser unsupported');
                }
            });
            initialized = true;
        } catch (err) {
            console.warn('Firebase initialization warning:', err);
        }
        return { auth, db };
    }

    return {
        init,
        getAuth: () => init().auth,
        getDb: () => init().db,
        isAvailable: () => Boolean(init().auth && init().db)
    };
})();

window.AppStore = {
    KEYS: {
        USER: 'acca_hub_user_v2',
        STATE: 'acca_hub_state_v2',
        ACTIVE_COURSE: 'acca_hub_active_course_v2',
        THEME: 'acca_aa_theme_v1',
        SCRATCHPAD: 'acca_scratchpad_notes',
        LEGACY_AA_STATE: 'acca_aa_study_state_v1'
    },

    isFirebaseConfigured() {
        const cfg = window.FIREBASE_CONFIG || {};
        return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
    },

    getCurrentUser() {
        try {
            const raw = localStorage.getItem(this.KEYS.USER);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    },

    setCurrentUser(user) {
        if (!user) {
            localStorage.removeItem(this.KEYS.USER);
            return;
        }
        localStorage.setItem(this.KEYS.USER, JSON.stringify(user));
    },

    loadState() {
        try {
            const raw = localStorage.getItem(this.KEYS.STATE);
            if (raw) return JSON.parse(raw);
            // Migrate any earlier AA local state seamlessly
            const legacy = localStorage.getItem(this.KEYS.LEGACY_AA_STATE);
            return legacy ? JSON.parse(legacy) : null;
        } catch {
            return null;
        }
    },

    saveState(state) {
        try {
            localStorage.setItem(this.KEYS.STATE, JSON.stringify(state));
        } catch (err) {
            console.warn('Could not persist local state:', err);
        }
    },

    getActiveCourse() {
        return localStorage.getItem(this.KEYS.ACTIVE_COURSE) || 'aa';
    },

    setActiveCourse(courseId) {
        localStorage.setItem(this.KEYS.ACTIVE_COURSE, courseId);
    },

    getTheme() {
        return localStorage.getItem(this.KEYS.THEME) || 'light';
    },

    setTheme(theme) {
        localStorage.setItem(this.KEYS.THEME, theme);
        document.body.classList.toggle('theme-dark', theme === 'dark');
    }
};
