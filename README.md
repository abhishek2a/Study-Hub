# ACCA Study Hub (`acca-mock-portal`)

Unified Study Hub web app for **ACCA (AA) Audit and Assurance** (Active), plus **ACCA (FR) Financial Reporting** and **CSEB** (Inactive by default, re-activatable from Home). Uses the existing Firebase v8 project (`accahub-587a4`) with Cloud Firestore offline persistence and localStorage fallback.

## Features
- **Clean Full-Width Homepage (`#home`):** Displays **Active Courses (AA)** and **Inactive Courses (FR, CSEB)** with one-click Activate / Mark as Inactive toggles, summary stats, and quick actions. Sidebar navigation stays hidden until you open a course.
- **AA Study Hub (Sep 2026 – Jun 2027):** All 31 chapters + *Before You Start* + *Glossary*, syllabus area filters (A–E), ISA badges, Confidence Levels, Quick & Quill Rich Text Notes, Bookmarks, Color Highlights, Flashcards, Section A Quizzes, Section B checklist, Mock Exam Score Tracker, and Search.
- **Integrated FR & CSEB Data (Inactive by default):** Preserves original Firestore IDs (`chapter_1`..`chapter_28` and `cseb_chapter_1`..`cseb_chapter_6`), Kaplan & BPP kits, Official FR Formula Book PDF, 30-Day FR Study Plan (`js/plannerData.js`), and 19-Standard Formula Chart. AA uses non-colliding IDs (`aa_before`, `aa_ch_01`..`aa_ch_31`, `aa_glossary`).
- **Study Tools Dropdown:** Single header **Tools** menu for the floating **Calculator** (safe arithmetic parser) and auto-saved **Scratchpad** (`acca_scratchpad_notes`).
- **Study Tracker & Profile:** Practice session logger synced to `users/{uid}/studyTracker` with numeric sorting and search history expansion, plus Profile, Study History, Dark/Light Mode, and JSON Export/Import backup.

## File Structure
- `index.html` — Sign In page (Firebase Auth + Forgot Password + Offline Local Preview)
- `register.html` — Create Account page
- `dashboard.html` — Main Study Hub application
- `css/styles.css` — Study Hub light/dark theme & responsive layout
- `js/firebase-config.js` — Firebase v8 config (`accahub-587a4`) and `AppStore`
- `js/auth.js` — Login, Sign Up, and password reset controller
- `js/aa-data.js` — AA 33 chapters, glossary, starter flashcards & quiz questions
- `js/courses-data.js` — Unified course catalog (AA active, FR & CSEB inactive) and FR formulas
- `js/plannerData.js` — 30-Day FR study plan data
- `js/app.js` — Application engine (in-place DOM updates, caching, debounced saves)
- `assets/` — Optimized cover images and app icon (`~129 KB` total)
- `manifest.json` / `service-worker.js` — PWA manifest and cache (`study-hub-v52`)

## Note on Backup
The previous version of `acca-mock-portal` was backed up at `C:\Users\abhis\Desktop\Code\acca-mock-portal-backup-20261223`.
