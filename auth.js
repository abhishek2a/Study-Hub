// ==========================================================================
// Authentication Controller (index.html & register.html)
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    window.AppStore.setTheme(window.AppStore.getTheme());

    const { auth, db } = window.FirebaseBackend.init();
    const hasFirebase = Boolean(auth && db);

    // Password show/hide toggles
    document.querySelectorAll('.password-toggle').forEach((btn) => {
        btn.addEventListener('click', () => {
            const input = document.getElementById(btn.getAttribute('data-target'));
            if (!input) return;
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            btn.textContent = show ? 'Hide' : 'Show';
        });
    });

    // Keep course selection card highlight synced with active checkbox state
    document.querySelectorAll('.course-pick-card input[type="checkbox"]').forEach((chk) => {
        const card = chk.closest('.course-pick-card');
        if (!card) return;
        const sync = () => card.classList.toggle('selected', chk.checked && !chk.disabled);
        sync();
        chk.addEventListener('change', sync);
    });

    const showError = (msg) => {
        const el = document.getElementById('authError');
        const ok = document.getElementById('authSuccess');
        if (ok) ok.classList.remove('show');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
    };

    const showSuccess = (msg) => {
        const el = document.getElementById('authSuccess');
        const err = document.getElementById('authError');
        if (err) err.classList.remove('show');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
    };

    const clearMessages = () => {
        document.getElementById('authError')?.classList.remove('show');
        document.getElementById('authSuccess')?.classList.remove('show');
    };

    const friendlyAuthError = (err, fallback = 'Something went wrong. Please try again.') => {
        let code = String(err?.code || '').toLowerCase();
        const rawMsg = String(err?.message || '');

        // Firebase v8 with Email Enumeration Protection can embed REST JSON inside err.message
        if (rawMsg.trim().startsWith('{')) {
            try {
                const parsed = JSON.parse(rawMsg);
                const innerMsg = parsed?.error?.message || parsed?.error?.errors?.[0]?.message;
                if (innerMsg) code = String(innerMsg).toLowerCase();
            } catch {
                // fall through to keyword matching
            }
        }
        const hay = `${code} ${rawMsg}`.toLowerCase();

        if (
            hay.includes('invalid_login_credentials') ||
            hay.includes('invalid-credential') ||
            hay.includes('invalid-login-credentials') ||
            hay.includes('wrong-password') ||
            hay.includes('invalid_password') ||
            hay.includes('user-not-found') ||
            hay.includes('email_not_found')
        ) {
            return 'Incorrect email or password. Please try again or use "Forgotten password?".';
        }
        if (hay.includes('invalid-email') || hay.includes('invalid_email') || hay.includes('missing_email')) {
            return 'Please enter a valid email address.';
        }
        if (hay.includes('missing_password')) {
            return 'Please enter your password.';
        }
        if (hay.includes('email-already-in-use') || hay.includes('email_exists')) {
            return 'An account with this email already exists. Try signing in instead.';
        }
        if (hay.includes('weak-password') || hay.includes('weak_password')) {
            return 'Password is too weak. Please use at least 6 characters.';
        }
        if (hay.includes('user-disabled') || hay.includes('user_disabled')) {
            return 'This account has been disabled. Please contact support.';
        }
        if (hay.includes('too-many-requests') || hay.includes('too_many_attempts') || hay.includes('reset_password_exceed_limit')) {
            return 'Too many attempts. Please wait a few minutes and try again.';
        }
        if (hay.includes('network-request-failed') || hay.includes('failed to fetch')) {
            return 'Network error. Please check your internet connection and try again.';
        }
        if (hay.includes('operation-not-allowed') || hay.includes('operation_not_allowed')) {
            return 'Email/password sign-in is currently unavailable.';
        }
        // Never leak raw JSON blobs to the user
        if (rawMsg.trim().startsWith('{') || !rawMsg.trim()) {
            return fallback;
        }
        return rawMsg;
    };

    // Modal helpers (Forgot Password)
    document.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.getElementById(btn.getAttribute('data-close'))?.classList.remove('open');
        });
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
        bg.addEventListener('click', (e) => {
            if (e.target === bg) bg.classList.remove('open');
        });
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        }
    });
    document.getElementById('openForgotBtn')?.addEventListener('click', () => {
        const emailVal = document.getElementById('email')?.value?.trim() || '';
        const forgotEmail = document.getElementById('forgotEmail');
        if (forgotEmail && emailVal) forgotEmail.value = emailVal;
        document.getElementById('forgotModal')?.classList.add('open');
    });

    // Redirect automatically if already signed in
    if (hasFirebase && document.getElementById('loginForm')) {
        auth.onAuthStateChanged((user) => {
            if (user) {
                window.AppStore.setCurrentUser({
                    uid: user.uid,
                    name: user.displayName || (user.email ? user.email.split('@')[0] : 'ACCA Student'),
                    email: user.email || '',
                    mode: 'cloud'
                });
                window.location.href = 'dashboard.html';
            }
        });
    }

    // Guest / Offline Preview
    document.getElementById('guestLoginBtn')?.addEventListener('click', () => {
        window.AppStore.setCurrentUser({
            uid: null,
            name: 'ACCA Student (Offline)',
            email: 'guest@local.studyhub',
            mode: 'guest'
        });
        window.location.href = 'dashboard.html';
    });

    // Login Form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearMessages();
            const email = document.getElementById('email').value.trim();
            const password = document.getElementById('password').value;
            const remember = document.getElementById('rememberMe')?.checked !== false;
            const btn = document.getElementById('loginSubmitBtn');

            if (!email || !password) {
                showError('Please enter both your email address and password.');
                return;
            }

            if (!hasFirebase) {
                window.AppStore.setCurrentUser({
                    uid: null,
                    name: email.split('@')[0],
                    email,
                    mode: 'guest'
                });
                window.location.href = 'dashboard.html';
                return;
            }

            try {
                btn.textContent = 'Signing in...';
                btn.disabled = true;
                if (firebase.auth && firebase.auth.Auth && firebase.auth.Auth.Persistence) {
                    const p = remember
                        ? firebase.auth.Auth.Persistence.LOCAL
                        : firebase.auth.Auth.Persistence.SESSION;
                    await auth.setPersistence(p);
                }
                const cred = await auth.signInWithEmailAndPassword(email, password);
                const user = cred.user;
                window.AppStore.setCurrentUser({
                    uid: user.uid,
                    name: user.displayName || email.split('@')[0],
                    email: user.email || email,
                    mode: 'cloud'
                });
                window.location.href = 'dashboard.html';
            } catch (err) {
                showError(friendlyAuthError(err, 'Incorrect email or password. Please try again.'));
            } finally {
                btn.textContent = 'Sign In';
                btn.disabled = false;
            }
        });
    }

    // Forgot Password Form
    const forgotForm = document.getElementById('forgotForm');
    if (forgotForm) {
        forgotForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('forgotEmail').value.trim();
            const btn = document.getElementById('forgotSubmitBtn');
            if (!email) return;
            if (!hasFirebase) {
                document.getElementById('forgotModal')?.classList.remove('open');
                showError('You appear to be offline. Please try again when connected.');
                return;
            }
            try {
                btn.textContent = 'Sending...';
                btn.disabled = true;
                await auth.sendPasswordResetEmail(email);
                document.getElementById('forgotModal')?.classList.remove('open');
                showSuccess('Password reset email sent! Please check your inbox.');
            } catch (err) {
                document.getElementById('forgotModal')?.classList.remove('open');
                showError(friendlyAuthError(err, 'Could not send reset link. Please check your email and try again.'));
            } finally {
                btn.textContent = 'Send Reset Link';
                btn.disabled = false;
            }
        });
    }

    // Register Form — only enabled/active courses can be selected
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearMessages();

            const name = document.getElementById('name').value.trim();
            const email = document.getElementById('email').value.trim();
            const password = document.getElementById('password').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            const sitting = document.getElementById('sitting').value;
            const btn = document.getElementById('registerSubmitBtn');

            const isPickable = (id) => {
                const el = document.getElementById(id);
                return Boolean(el && !el.disabled && el.checked);
            };
            const enrolledCourses = [];
            if (isPickable('regCourseAA')) enrolledCourses.push('aa');
            if (isPickable('regCourseFR')) enrolledCourses.push('acca');
            if (isPickable('regCourseCSEB')) enrolledCourses.push('cseb');

            if (!name || !email || !password) {
                showError('Please fill in all required fields.');
                return;
            }
            if (password.length < 6) {
                showError('Password must be at least 6 characters.');
                return;
            }
            if (password !== confirmPassword) {
                showError('Passwords do not match.');
                return;
            }
            if (enrolledCourses.length === 0) {
                showError('Please select an active course.');
                return;
            }

            if (!hasFirebase) {
                window.AppStore.setCurrentUser({ uid: null, name, email, sitting, mode: 'guest' });
                window.location.href = 'dashboard.html';
                return;
            }

            try {
                btn.textContent = 'Creating account...';
                btn.disabled = true;
                const cred = await auth.createUserWithEmailAndPassword(email, password);
                const user = cred.user;
                await user.updateProfile({ displayName: name });
                await db.collection('users').doc(user.uid).set({
                    email: user.email,
                    displayName: name,
                    enrolledCourses,
                    aaSitting: sitting,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    history: [],
                    topics: {}
                });
                const presetDates = {
                    'March 2027': '2027-03-01',
                    'June 2027': '2027-06-07',
                    'September 2027': '2027-09-06'
                };
                if (presetDates[sitting]) {
                    localStorage.setItem('acca_aa_exam_date_preset', presetDates[sitting]);
                }
                window.AppStore.setCurrentUser({ uid: user.uid, name, email: user.email, mode: 'cloud' });
                window.AppStore.setActiveCourse('aa');
                window.location.href = 'dashboard.html';
            } catch (err) {
                showError(friendlyAuthError(err, 'Registration failed. Please check your details and try again.'));
            } finally {
                btn.textContent = 'Create Account';
                btn.disabled = false;
            }
        });
    }
});
