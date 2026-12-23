// ==========================================================================
// Unified Multi-Course Catalog: AA (Audit & Assurance), FR (Financial Reporting), CSEB
//
// IMPORTANT — Firestore Compatibility:
//   FR uses exact IDs "chapter_1".."chapter_28" (same as acca-mock-portal)
//   CSEB uses exact IDs "cseb_chapter_1".."cseb_chapter_6" (same as acca-mock-portal)
//   AA uses non-colliding IDs "aa_before", "aa_ch_01".."aa_ch_31", "aa_glossary"
// ==========================================================================

window.COURSES_CATALOG = {
    aa: {
        id: 'aa',
        code: 'AA',
        active: true,
        name: 'Audit and Assurance',
        sessionLabel: 'For Exams from September 2026 to June 2027 - (AA) Audit and Assurance',
        shortLabel: '(AA) Audit & Assurance • Sep 2026–Jun 2027',
        badgeLabel: 'Active',
        coverImage: 'assets/acca_cover.jpg',
        defaultExamDate: '2027-03-01',
        trackerSubject: 'Audit and Assurance (AA)',
        overview: 'Develops knowledge and understanding of the process of carrying out an assurance engagement and its application in the context of the professional regulatory framework (Sep 2026 – Jun 2027).',
        examFormat: {
            duration: '3 hours (+ 10 mins reading time)',
            passMark: '50%',
            sectionA: '3 case scenarios × 5 OT questions (2 marks each) = 30 marks',
            sectionB: '3 constructed-response questions (1 × 30 marks + 2 × 20 marks) = 70 marks',
            isasCutOff: 'ISAs issued up to 31 August 2025'
        },
        areas: {
            Intro: 'Introduction & Reference',
            A: 'Part A: Audit Framework & Regulation',
            B: 'Part B: Planning & Risk Assessment',
            C: 'Part C: Internal Control',
            D: 'Part D: Audit Evidence',
            E: 'Part E: Review & Reporting'
        },
        chapters: (window.AA_CHAPTERS || []).map((ch) => ({
            ...ch,
            // Normalize to collision-free Firestore doc IDs
            docId: ch.id === 'before'
                ? 'aa_before'
                : ch.id === 'glossary'
                    ? 'aa_glossary'
                    : 'aa_' + ch.id.replace('-', '_')
        })),
        questionBanks: []
    },

    fr: {
        id: 'fr',
        code: 'FR',
        active: false,
        name: 'Financial Reporting',
        sessionLabel: 'For Exams from September 2026 to June 2027 - (FR) Financial Reporting',
        shortLabel: '(FR) Financial Reporting • Sep 2026–Jun 2027',
        badgeLabel: 'Inactive',
        coverImage: 'assets/acca_cover.jpg',
        defaultExamDate: '2027-03-01',
        trackerSubject: 'Financial Reporting (FR)',
        overview: 'Develops knowledge and skills in understanding and applying accounting standards and the theoretical framework in preparing financial statements of single entities and groups, and analysing/interpreting them.',
        examFormat: {
            duration: '3 hours (+ 10 mins reading time)',
            passMark: '50%',
            sectionA: '15 objective test questions (30 marks)',
            sectionB: '3 objective test cases × 5 questions each (30 marks)',
            sectionC: '2 constructed-response questions × 20 marks each (40 marks)'
        },
        areas: {
            Core: 'Financial Reporting Standards',
            Groups: 'Consolidated Financial Statements',
            Analysis: 'Analysis & Interpretation',
            Notes: 'Additional Notes'
        },
        // Exact 28 FR chapters from acca-mock-portal preserving Firestore IDs chapter_1..chapter_28
        chapters: [
            'Chapter 1: International Financial Reporting Standards',
            'Chapter 2: Conceptual Framework',
            'Chapter 3: IFRS 18 Presentation and Disclosure in Financial Statements',
            'Chapter 4: IAS 8 Basis of Preparation of Financial Statements',
            'Chapter 5: IFRS 15 Revenue from Contracts with Customers',
            'Chapter 6: Inventories and Agriculture',
            'Chapter 7: IAS 16 Property, Plant and Equipment',
            'Chapter 8: IAS 23 Borrowing Costs',
            'Chapter 9: Government grants',
            'Chapter 10: IAS 40 Investment Property',
            'Chapter 11: IAS 38 Intangible Assets',
            'Chapter 12: IFRS 5 Non-current Assets Held for Sale and Discontinued Operations',
            'Chapter 13: IAS 36 Impairment of Assets',
            'Chapter 14: IFRS 16 Leases',
            'Chapter 15: IAS 37 Provisions, Contingent Liabilities and Contingent Assets',
            'Chapter 16: IAS 10 Events after the Reporting Period',
            'Chapter 17: IAS 12 Income Taxes',
            'Chapter 18: Financial Instruments',
            'Chapter 19: Foreign Currency Transactions',
            'Chapter 20: IAS 33 Earnings per Share',
            'Chapter 21: Conceptual Principles of Groups',
            'Chapter 22: Consolidated Statement of Financial Position',
            'Chapter 23: Goodwill',
            'Chapter 24: Consolidated Statement of Profit or Loss',
            'Chapter 25: Investments in Associates',
            'Chapter 26: Analysis and Interpretation',
            'Chapter 27: IAS 7 Statement of Cash Flows',
            'Additional Notes'
        ].map((title, idx) => {
            const area = idx >= 20 && idx <= 24 ? 'Groups' : idx === 25 ? 'Analysis' : idx === 27 ? 'Notes' : 'Core';
            const stdMatch = title.match(/\b(?:IFRS|IAS)\s+\d+/g) || [];
            return {
                id: 'chapter_' + (idx + 1),
                docId: 'chapter_' + (idx + 1),
                title,
                area,
                isas: stdMatch,
                summary: 'FR syllabus module with rich notes, resource links, bookmarks, and confidence tracking.'
            };
        }),
        questionBanks: [
            {
                id: 'qb-fr-kaplan',
                title: 'Kaplan Kit',
                badge: 'NEW',
                description: 'Updated official practice questions and exam kit from Kaplan.',
                url: 'https://drive.google.com/file/d/1suFWOEDgFVTq9E2e6QepuKSVCD52kgDo/view?usp=drive_link',
                buttonLabel: 'Open Kaplan Kit'
            },
            {
                id: 'qb-fr-bpp',
                title: 'BPP Kit',
                badge: '',
                description: 'Practice questions and exam kits from BPP.',
                url: 'https://drive.google.com/file/d/1yguhn00XCrSdiDlYxGPKAie0EECaq01l/view?usp=drive_link',
                buttonLabel: 'Open BPP Kit'
            }
        ],
        formulaBookUrl: 'https://drive.google.com/file/d/1SN-MQ77AC9kwRNd7vO9nyxyvsHA3Ddr4/view?usp=drive_link'
    },

    cseb: {
        id: 'cseb',
        code: 'CSEB',
        active: false,
        name: 'Kerala Co-operative Service Examination Board',
        sessionLabel: 'Kerala Co-operative Service Examination Board (CSEB)',
        shortLabel: 'CSEB Exam Portal',
        badgeLabel: 'Inactive',
        coverImage: 'assets/cseb_cover.jpg',
        defaultExamDate: '2027-04-15',
        trackerSubject: 'Kerala Co-operative Service Examination Board (CSEB)',
        overview: 'Written examination preparation for co-operative societies in Kerala: Junior Clerk/Cashier, Secretary, Assistant Secretary, and System Administrator.',
        examFormat: {
            duration: 'Objective Type Written Exam + Interview',
            passMark: 'Target high merit ranking',
            sectionA: 'Banking, Accountancy, Co-operation, KCS Act & Rules',
            sectionB: 'Reasoning, English & General Knowledge'
        },
        areas: {
            Core: 'CSEB Subjects'
        },
        // Exact 6 CSEB subjects from acca-mock-portal preserving Firestore IDs cseb_chapter_1..cseb_chapter_6
        chapters: [
            'Banking',
            'Reasoning',
            'Accountancy',
            'Cooperation',
            'KCS Act and Rules',
            'English'
        ].map((title, idx) => ({
            id: 'cseb_chapter_' + (idx + 1),
            docId: 'cseb_chapter_' + (idx + 1),
            title,
            area: 'Core',
            isas: [],
            summary: 'CSEB study module with rich notes, resource links, bookmarks, and confidence tracking.'
        })),
        questionBanks: []
    }
};

window.FR_FORMULAS = [
    {
        color: '#3b82f6',
        title: '1. Accounting Equation & Framework',
        items: [
            ['Basic Accounting Equation:', 'Assets = Liabilities + Equity'],
            ['Equity (Net Assets):', 'Equity = Total Assets − Total Liabilities'],
            ['Closing Net Assets:', 'Opening Equity + Profit − Drawings + New Capital']
        ]
    },
    {
        color: '#10b981',
        title: '2 & 3. Working Capital & Liquidity',
        items: [
            ['Net Working Capital:', 'Current Assets − Current Liabilities'],
            ['Current Ratio:', 'Current Assets / Current Liabilities (X : 1)'],
            ['Quick (Acid Test) Ratio:', '(Current Assets − Inventories) / Current Liabilities']
        ]
    },
    {
        color: '#d0021b',
        title: '4. Inventory Valuation (IAS 2)',
        items: [
            ['Core Valuation Rule:', 'Lower of Cost and Net Realisable Value (NRV)'],
            ['Net Realisable Value (NRV):', 'Est. Selling Price − Completion Costs − Selling Costs'],
            ['Weighted Average Cost (AVCO):', 'Total Cost of Goods Avail. / Total Units Avail.']
        ]
    },
    {
        color: '#8b5cf6',
        title: '5. PP&E & Revaluation (IAS 16)',
        items: [
            ['Straight-Line Depreciation:', '(Cost − Residual Value) / Useful Life'],
            ['Carrying Amount:', 'Cost − Accumulated Depr. − Impairment Losses'],
            ['Revaluation Surplus (OCI / Equity):', 'Fair Value (Revalued Amount) − Carrying Amount']
        ]
    },
    {
        color: '#ec4899',
        title: '6 & 7. Intangibles & Impairment (IAS 38 / 36)',
        items: [
            ['Recoverable Amount (IAS 36):', 'Higher of (FV less Disposal Costs) & (Value in Use)'],
            ['Impairment Loss Calculation:', 'Carrying Amount − Recoverable Amount'],
            ['Amortisation (Finite Life IAS 38):', '(Cost − Residual Value) / Useful Life']
        ]
    },
    {
        color: '#06b6d4',
        title: '8. Financial Instruments (IFRS 9)',
        items: [
            ['Amortised Cost Carrying Balance:', 'Opening Balance + Effective Interest − Cash Coupon'],
            ['Finance Cost (P&L Expense/Income):', 'Opening Carrying Amount × Effective Interest Rate'],
            ['Cash Coupon Paid / Received:', 'Nominal Principal Amount × Nominal (Coupon) Rate %']
        ]
    },
    {
        color: '#10b981',
        title: '9. Leases & ROU Asset (IFRS 16)',
        items: [
            ['Initial ROU Asset Measurement:', 'Initial Liability + Direct Costs + Prepayments − Incentives'],
            ['Subsequent Lease Liability:', 'Opening Liability + (Opening × Rate) − Lease Payment'],
            ['Lease Liability Initial Value:', 'Present Value (PV) of unpaid future lease payments']
        ]
    },
    {
        color: '#f97316',
        title: '10. Revenue Recognition (IFRS 15)',
        items: [
            ['5-Step Recognition Model:', '1. Contract | 2. Obligations | 3. Price | 4. Allocate | 5. Recognise'],
            ['Transaction Price Allocation:', '(Standalone Price / Total Standalone Prices) × Total Tx Price'],
            ['Recognition Timing Rule:', 'Recognise as or when each obligation is satisfied']
        ]
    },
    {
        color: '#6366f1',
        title: '11 & 12. Foreign Currency & Provisions',
        items: [
            ['Monetary Items (Receivables/Payables):', 'Retranslate at Closing Rate (Exch. gains/losses to P&L)'],
            ['Non-Monetary Items (PPE/Inventory):', 'Do NOT retranslate at year-end (keep at historic spot rate)'],
            ['Provision Recognition Rule (IAS 37):', 'Present Obligation + Probable Outflow (>50%) + Reliable Estimate']
        ]
    },
    {
        color: '#14b8a6',
        title: '13 & 14. Taxation (IAS 12) & EPS (IAS 33)',
        items: [
            ['Deferred Tax Asset / Liability:', 'Temporary Difference (Carrying Amount − Tax Base) × Tax Rate %'],
            ['Basic EPS (Earnings Per Share):', 'Profit Attrib. to Ordinary Shares / Weighted Avg Shares'],
            ['Total P&L Tax Expense:', 'Current Tax Payable ± Movement in Deferred Tax Balance']
        ]
    },
    {
        color: '#d0021b',
        title: '15 & 16. Cash Flow & Consolidation',
        items: [
            ['Goodwill on Acquisition (IFRS 3):', 'Consideration + NCI at Acquisition − Fair Value Net Identifiable Assets'],
            ['NCI at Reporting Date (IFRS 10):', 'NCI at Acquisition + NCI Share of Post-Acquisition Reserves'],
            ['Operating Cash Flow (IAS 7):', 'PBIT + Depr/Amort ± Working Capital Movements − Tax & Interest Paid']
        ]
    },
    {
        color: '#8b5cf6',
        title: '17–19. Ratio Analysis & Key Abbreviations',
        fullWidth: true,
        items: [
            ['ROCE:', '(PBIT / Capital Employed) × 100%'],
            ['Asset Turnover:', 'Revenue / Capital Employed (X times)'],
            ['Gross Profit Margin:', '(Gross Profit / Revenue) × 100%'],
            ['Operating Profit Margin (PBIT):', '(PBIT / Revenue) × 100%'],
            ['Gearing Ratio (Debt / Equity):', '(Non-Current Liabilities / Total Equity) × 100%'],
            ['Interest Coverage Ratio:', 'PBIT / Finance Costs (X times)'],
            ['Inventory Days:', '(Average Inventory / Cost of Sales) × 365 days'],
            ['Receivables Collection Days:', '(Trade Receivables / Revenue) × 365 days'],
            ['Payables Payment Days:', '(Trade Payables / Cost of Sales or Purchases) × 365 days'],
            ['Capital Employed:', 'Total Equity + Non-Current Liabilities (or Total Assets − Current Liabilities)']
        ],
        footnote: 'Key FR Abbreviations: ROU = Right-of-Use Asset | PV = Present Value | EIR = Effective Interest Rate | NCI = Non-Controlling Interest | FV = Fair Value | NRV = Net Realisable Value | EPS = Earnings Per Share | PBIT = Profit Before Interest & Tax | ROCE = Return on Capital Employed | OCI = Other Comprehensive Income'
    }
];

// ==========================================================================
// App Version & Release Notes (displayed in Settings & Release Notes Modal)
// ==========================================================================
window.APP_RELEASE_INFO = {
    version: '2.0.0',
    build: '2026.12.23',
    releaseDate: '23 December 2026',
    releases: [
        {
            version: '2.0.0',
            build: '2026.12.23',
            date: '23 Dec 2026',
            label: 'Current',
            title: 'Unified AA Study Hub & Performance Release',
            notes: [
                'Added complete (AA) Audit and Assurance (Sep 2026 – Jun 2027) course: 31 chapters, Before You Start, Glossary, ISA chips, syllabus filters (A–E), flashcards, Section A quizzes, and Section B checklist.',
                'Redesigned the full-width My Learning homepage (#home) with the sidebar hidden until you open a course, and marked FR & CSEB as Inactive by default with one-click Activate / Deactivate controls.',
                'Combined Calculator (safe arithmetic parser) and auto-saved Scratchpad into a single header Tools dropdown.',
                'Upgraded Sign In & Create Account pages: removed technical sync labels and disabled inactive course selection cards.',
                'Optimised loading and responsiveness (−92% to −97% image compression, in-place accordion updates, in-memory note cache, debounced saving/search, lazy notifications, and content-visibility).',
                'Added Study Tracker numeric Mins sorting, Escape key closing, Clear Quick/Rich Note buttons, Quiz/Flashcard delete filter reset, and updated FR exam countdown date.'
            ]
        },
        {
            version: '1.1.0',
            build: '2026.11',
            date: 'Nov 2026',
            label: 'Previous',
            title: 'FR Study Planner & Exam Tools',
            notes: [
                'Added the 30-Day ACCA FR Study Plan with daily checklists.',
                'Added FR Exam Chart, Strategy Guide, and 19-Standard Formula Chart with printable Formula Book PDF.',
                'Added quick-access Calculator, Scratchpad, and offline rich-text note saving.'
            ]
        },
        {
            version: '1.0.0',
            build: '1',
            date: 'Initial Release',
            label: 'Legacy',
            title: 'Initial Study Hub Launch',
            notes: [
                'Launched Study Hub with FR & CSEB modules, Study Tracker, Bookmarks, Confidence Levels, and account sync.'
            ]
        }
    ]
};
