// ==========================================================================
// ACCA (AA) Audit and Assurance — Course Data & Study Material Links
// Syllabus Cycle: For Exams from September 2026 to June 2027
//
// TIP: You can add links directly inside the web app UI (saved locally, and
// synced to Firestore once Firebase is connected), OR paste them below inside
// AA_PRELOADED_LINKS keyed by chapter id (e.g. "ch-01", "ch-08", "before").
// ==========================================================================

window.AA_COURSE_INFO = {
    code: 'AA',
    name: 'Audit and Assurance',
    sessionLabel: 'For Exams from September 2026 to June 2027 - (AA) Audit and Assurance',
    defaultExamDate: '2027-03-01', // Editable in the dashboard countdown pill
    examFormat: {
        duration: '3 hours (+ 10 mins reading time)',
        passMark: '50%',
        sectionA: '3 case scenarios × 5 OT questions (2 marks each) = 30 marks',
        sectionB: '3 constructed-response questions (1 × 30 marks + 2 × 20 marks) = 70 marks',
        isasCutOff: 'ISAs issued up to 31 August 2025'
    }
};

// Paste your study material links here anytime, or add them directly in the UI.
// Format per chapter: [{ title: 'Notes PDF', type: 'PDF', url: 'https://...' }]
window.AA_PRELOADED_LINKS = {
    // 'before': [{ title: 'ACCA AA Syllabus & Study Guide', type: 'Link', url: 'https://...' }],
    // 'ch-01': [{ title: 'Chapter 1 Study Hub', type: 'Study Hub', url: 'https://...' }],
};

// Practice Platform / Mock Exam links (paste yours anytime or add in the UI)
window.AA_PRELOADED_PRACTICE_LINKS = [
    // { title: 'ACCA CBE Practice Platform', type: 'Platform', url: 'https://...' }
];

window.AA_SYLLABUS_AREAS = {
    Intro: 'Introduction & Reference',
    A: 'Part A: Audit Framework & Regulation',
    B: 'Part B: Planning & Risk Assessment',
    C: 'Part C: Internal Control',
    D: 'Part D: Audit Evidence',
    E: 'Part E: Review & Reporting'
};

// Exact chapter list matching ACCA Study Hub (Sep 2026 – Jun 2027)
window.AA_CHAPTERS = [
    {
        id: 'before',
        title: 'Before You Start',
        area: 'Intro',
        isas: ['Exam Structure', 'Syllabus A–F'],
        summary: 'Course orientation for (AA) Audit and Assurance (Sep 2026 – Jun 2027): 3-hour CBE exam with Section A (30 marks: 3 OT cases) and Section B (70 marks: 1×30m + 2×20m constructed-response questions). Apply knowledge directly to the scenario rather than rote-learning definitions.'
    },
    {
        id: 'ch-01',
        title: 'Chapter 1: Audit and Other Assurance Engagements',
        area: 'A',
        isas: ['ISA 200', 'ISAE 3000', 'ISRE 2400'],
        summary: 'Elements of an assurance engagement (five-element framework), reasonable vs limited assurance, positive vs negative conclusion, and the expectation gap.'
    },
    {
        id: 'ch-02',
        title: 'Chapter 2: External Audit',
        area: 'A',
        isas: ['ISA 200', 'ISA 220 (Revised)'],
        summary: 'Objectives of an external audit, statutory audit regulation, rights and duties of auditors, professional scepticism, professional judgement, and quality management.'
    },
    {
        id: 'ch-03',
        title: 'Chapter 3: Corporate Governance',
        area: 'A',
        isas: ['UK Corp Gov Code'],
        summary: 'Principles of good corporate governance, board composition (executive vs independent NEDs), separation of Chair and CEO, and the role of the audit committee.'
    },
    {
        id: 'ch-04',
        title: 'Chapter 4: Professional Codes of Ethics and Conduct',
        area: 'A',
        isas: ['ACCA Code of Ethics', 'IESBA'],
        summary: 'Five fundamental principles (integrity, objectivity, professional competence & due care, confidentiality, professional behaviour), the five threat categories, and safeguards.'
    },
    {
        id: 'ch-05',
        title: 'Chapter 5: Auditor Appointment',
        area: 'B',
        isas: ['ISA 210', 'ISA 220 (Revised)'],
        summary: 'Preconditions for an audit, tendering and client acceptance/continuance procedures, communicating with the outgoing auditor, and the contents of the audit engagement letter.'
    },
    {
        id: 'ch-06',
        title: 'Chapter 6: Audit Documentation',
        area: 'B',
        isas: ['ISA 230'],
        summary: 'Purpose of working papers, permanent vs current audit files, standardised referencing, confidentiality, and retention requirements for audit documentation.'
    },
    {
        id: 'ch-07',
        title: 'Chapter 7: Audit Planning',
        area: 'B',
        isas: ['ISA 300'],
        summary: 'Benefits of effective audit planning, overall audit strategy vs detailed audit plan, interim vs final audit visits, and establishing audit direction, timing, and scope.'
    },
    {
        id: 'ch-08',
        title: 'Chapter 8: Identifying and Assessing Risk',
        area: 'B',
        isas: ['ISA 315 (Revised)'],
        summary: 'Audit risk model (AR = IR × CR × DR), inherent risk factors, business risk vs audit risk, financial statement assertions, and drafting scenario-specific audit risks and auditor responses.'
    },
    {
        id: 'ch-09',
        title: 'Chapter 9: Systems of Internal Control',
        area: 'C',
        isas: ['ISA 315 (Revised)'],
        summary: 'Five components of internal control, control activities, manual vs automated IT controls, general IT controls, and documenting systems (narratives, flowcharts, ICQs/ICEQs).'
    },
    {
        id: 'ch-10',
        title: 'Chapter 10: Audit Materiality',
        area: 'B',
        isas: ['ISA 320', 'ISA 450'],
        summary: 'Quantitative benchmarks (profit, revenue, total assets), qualitative materiality by nature, overall materiality vs performance materiality, and evaluating uncorrected misstatements.'
    },
    {
        id: 'ch-11',
        title: 'Chapter 11: Fraud, Law and Regulations',
        area: 'B',
        isas: ['ISA 240', 'ISA 250'],
        summary: 'Management vs auditor responsibilities for fraud and non-compliance with laws and regulations (NOCLAR), fraud risk factors, professional scepticism, and reporting duties.'
    },
    {
        id: 'ch-12',
        title: 'Chapter 12: Tests of Control',
        area: 'C',
        isas: ['ISA 330'],
        summary: 'Designing and performing tests of controls across core transaction cycles: sales, purchases, inventory, payroll, cash, and bank, linking each test to a specific control objective.'
    },
    {
        id: 'ch-13',
        title: 'Chapter 13: Communication on Internal Control',
        area: 'C',
        isas: ['ISA 265', 'ISA 260'],
        summary: 'Identifying significant deficiencies in internal control, drafting clear Deficiency–Impact–Recommendation points, and communicating via a report to management and TCWG.'
    },
    {
        id: 'ch-14',
        title: 'Chapter 14: Internal Audit',
        area: 'C',
        isas: ['ISA 610'],
        summary: 'Role and scope of internal audit (value-for-money, compliance, operational, IT audits), outsourcing pros and cons, limitations, and key differences vs external audit.'
    },
    {
        id: 'ch-15',
        title: 'Chapter 15: Audit Evidence',
        area: 'D',
        isas: ['ISA 500'],
        summary: 'Sufficiency and appropriateness (relevance and reliability) of audit evidence, financial statement assertions (classes of transactions & account balances), and AEIOU evidence procedures.'
    },
    {
        id: 'ch-16',
        title: 'Chapter 16: Analytical Procedures',
        area: 'D',
        isas: ['ISA 520'],
        summary: 'Using analytical procedures at planning, substantive testing, and final review stages; ratio calculations and evaluating acceptable variances.'
    },
    {
        id: 'ch-17',
        title: 'Chapter 17: Accounting Estimates',
        area: 'D',
        isas: ['ISA 540 (Revised)'],
        summary: 'Auditing estimates such as allowances for receivables, warranty provisions, depreciation, and fair values: evaluating estimation uncertainty, bias, and retrospective review.'
    },
    {
        id: 'ch-18',
        title: 'Chapter 18: The Work of Others',
        area: 'D',
        isas: ['ISA 402', 'ISA 610', 'ISA 620'],
        summary: 'Relying on internal auditors (ISA 610), auditor’s experts (ISA 620), and service organisations (ISA 402): evaluating competence, objectivity, scope, and adequacy of work.'
    },
    {
        id: 'ch-19',
        title: 'Chapter 19: Audit Sampling',
        area: 'D',
        isas: ['ISA 530'],
        summary: 'Statistical vs non-statistical sampling, selection methods (random, systematic, monetary unit, haphazard, block), sampling vs non-sampling risk, and projecting misstatements.'
    },
    {
        id: 'ch-20',
        title: 'Chapter 20: Written Representations',
        area: 'E',
        isas: ['ISA 580'],
        summary: 'Purpose, required contents, dating and signing of management representation letters, reliability limitations, and actions when management refuses to sign.'
    },
    {
        id: 'ch-21',
        title: 'Chapter 21: Automated Tools and Techniques',
        area: 'D',
        isas: ['CAATs', 'ADA'],
        summary: 'Using audit software, test data, and automated data analytics (ADAs) to test 100% of populations, identify anomalies, and improve audit efficiency — plus practical challenges.'
    },
    {
        id: 'ch-22',
        title: 'Chapter 22: Non-current Assets',
        area: 'D',
        isas: ['IAS 16', 'IAS 38', 'ISA 500'],
        summary: 'Substantive procedures for tangible and intangible non-current assets: opening balances, additions, disposals, depreciation/amortisation, revaluations, impairment, and R&D.'
    },
    {
        id: 'ch-23',
        title: 'Chapter 23: Inventory',
        area: 'D',
        isas: ['ISA 501', 'IAS 2'],
        summary: 'Attending physical inventory counts (before, during, after), third-party inventory, standard costing/overheads, cut-off testing, and valuation at lower of cost and NRV.'
    },
    {
        id: 'ch-24',
        title: 'Chapter 24: External Confirmations, Receivables and Sales',
        area: 'D',
        isas: ['ISA 505', 'ISA 500'],
        summary: 'Receivables circularisation (positive vs negative), investigating exceptions, alternative procedures, allowance for receivables, revenue cut-off, and completeness of sales.'
    },
    {
        id: 'ch-25',
        title: 'Chapter 25: Share Capital, Reserves and Directors\' Remuneration',
        area: 'D',
        isas: ['ISA 500'],
        summary: 'Substantive testing of share issues, share premium, dividends, revaluation/other reserves, statutory registers, and statutory disclosures for directors’ remuneration.'
    },
    {
        id: 'ch-26',
        title: 'Chapter 26: Bank and Cash',
        area: 'D',
        isas: ['ISA 505', 'ISA 500'],
        summary: 'Bank confirmation letters (client authorisation & contents), re-performing bank reconciliations (unpresented cheques, outstanding lodgements), and physical cash counts.'
    },
    {
        id: 'ch-27',
        title: 'Chapter 27: Liabilities, Provisions and Contingencies',
        area: 'D',
        isas: ['ISA 501', 'IAS 37'],
        summary: 'Trade payables & accruals completeness, supplier statement reconciliations, unrecorded liabilities testing, litigation/claims inquiry, provisions, and contingent liabilities.'
    },
    {
        id: 'ch-28',
        title: 'Chapter 28: Small Business and Not-for-Profit Organisations',
        area: 'D',
        isas: ['ISA 315', 'ISA 500'],
        summary: 'Audit challenges in smaller entities (limited segregation of duties, management override) and not-for-profit entities (completeness of cash/grant income, fund restrictions).'
    },
    {
        id: 'ch-29',
        title: 'Chapter 29: Audit Finalisation',
        area: 'E',
        isas: ['ISA 560', 'ISA 450', 'ISA 520'],
        summary: 'Subsequent events (adjusting vs non-adjusting across the three timing periods), Schedule of Uncorrected Misstatements, overall analytical review, and opening balances/comparatives.'
    },
    {
        id: 'ch-30',
        title: 'Chapter 30: The Independent Auditor\'s Report',
        area: 'E',
        isas: ['ISA 700', 'ISA 701', 'ISA 705', 'ISA 706'],
        summary: 'Report structure, unmodified vs modified opinions (Qualified, Adverse, Disclaimer — material vs pervasive), Key Audit Matters (KAM), Emphasis of Matter, and Other Matter paragraphs.'
    },
    {
        id: 'ch-31',
        title: 'Chapter 31: Going Concern',
        area: 'E',
        isas: ['ISA 570 (Revised)'],
        summary: 'Indicators of going concern doubt, audit procedures evaluating management’s assessment (at least 12 months), and exact auditor’s report implications including MURGC section.'
    },
    {
        id: 'glossary',
        title: 'Glossary',
        area: 'Intro',
        isas: ['Key Terms', 'Assertions'],
        summary: 'Quick-reference glossary of core AA audit terminology, acronyms, and financial statement assertions.'
    }
];

window.AA_GLOSSARY = [
    { term: 'Reasonable Assurance', def: 'A high, but not absolute, level of assurance expressed in a positive form ("give a true and fair view"). Used for statutory external audits.' },
    { term: 'Limited Assurance', def: 'A lower level of assurance than reasonable assurance, expressed in a negative form ("nothing has come to our attention..."). Common in review engagements.' },
    { term: 'Audit Risk', def: 'The risk that the auditor expresses an inappropriate audit opinion when the financial statements are materially misstated: AR = IR × CR × DR.' },
    { term: 'Performance Materiality', def: 'An amount set lower than overall materiality to reduce the probability that aggregate uncorrected and undetected misstatements exceed overall materiality.' },
    { term: 'Professional Scepticism', def: 'An attitude including a questioning mind, being alert to conditions indicating possible misstatement due to error or fraud, and critically assessing evidence.' },
    { term: 'Subsequent Events (ISA 560)', def: 'Events occurring between the date of the financial statements and the date of the auditor’s report, and facts discovered after the report date.' },
    { term: 'Pervasive Misstatement', def: 'Effects not confined to specific elements/accounts, or representing a substantial proportion of the financial statements, or fundamental to users’ understanding.' },
    { term: 'MURGC', def: 'Material Uncertainty Related to Going Concern — a separate section in the auditor’s report when adequate disclosure is made regarding going concern uncertainty.' },
    { term: 'CAATs / ADAs', def: 'Computer-Assisted Audit Techniques (audit software & test data) and Automated Data Analytics used to interrogate full transaction populations.' },
    { term: 'TCWG', def: 'Those Charged with Governance — the person(s) or organisation(s) (e.g. Board of Directors, Audit Committee) overseeing strategic direction and financial reporting.' },
    { term: 'Expectation Gap', def: 'The difference between what the public/users believe an auditor does and guarantees versus the auditor’s actual statutory responsibilities.' },
    { term: 'Segregation of Duties', def: 'Dividing authorisation, recording, and custody of assets across different staff to prevent error and fraud.' }
];

window.AA_STARTER_FLASHCARDS = [
    {
        id: 'fc-1',
        chapterId: 'ch-01',
        front: 'What are the 5 elements of an assurance engagement?',
        back: '1. Three-party relationship (practitioner, responsible party, intended users)\n2. Subject matter\n3. Suitable criteria\n4. Sufficient appropriate evidence\n5. Written assurance report'
    },
    {
        id: 'fc-2',
        chapterId: 'ch-04',
        front: 'Name the 5 fundamental principles of the ACCA Code of Ethics.',
        back: '1. Integrity\n2. Objectivity\n3. Professional Competence & Due Care\n4. Confidentiality\n5. Professional Behaviour'
    },
    {
        id: 'fc-3',
        chapterId: 'ch-04',
        front: 'What are the 5 categories of ethical threats?',
        back: '1. Self-interest\n2. Self-review\n3. Advocacy\n4. Familiarity\n5. Intimidation'
    },
    {
        id: 'fc-4',
        chapterId: 'ch-08',
        front: 'State the Audit Risk formula.',
        back: 'Audit Risk = Inherent Risk × Control Risk × Detection Risk (AR = IR × CR × DR). Risk of Material Misstatement (RoMM) = IR × CR.'
    },
    {
        id: 'fc-5',
        chapterId: 'ch-10',
        front: 'What are the typical quantitative materiality benchmarks in AA?',
        back: '• 5%–10% of Profit Before Tax\n• 0.5%–1% of Revenue\n• 1%–2% of Total Assets'
    },
    {
        id: 'fc-6',
        chapterId: 'ch-13',
        front: 'What 3 elements earn full marks when reporting an internal control deficiency?',
        back: '1. Control Deficiency (what is wrong/missing)\n2. Control Impact (consequence / risk to the business)\n3. Control Recommendation (specific practical action to fix it)'
    },
    {
        id: 'fc-7',
        chapterId: 'ch-15',
        front: 'Rank audit evidence reliability from strongest to weakest (general rules).',
        back: '• External > Internal\n• Auditor-obtained directly > Indirect\n• Written/documentary > Oral\n• Original documents > Photocopies/scans\n• Effective controls increase internal reliability'
    },
    {
        id: 'fc-8',
        chapterId: 'ch-20',
        front: 'Can written representations (ISA 580) replace sufficient appropriate audit evidence?',
        back: 'No. Written representations provide necessary supporting evidence but NEVER constitute sufficient appropriate evidence on their own about matters they address.'
    },
    {
        id: 'fc-9',
        chapterId: 'ch-23',
        front: 'Which inventory valuation rule does IAS 2 require auditors to test?',
        back: 'Inventory must be valued at the lower of Cost and Net Realisable Value (NRV = estimated selling price less costs of completion and costs to sell).'
    },
    {
        id: 'fc-10',
        chapterId: 'ch-24',
        front: 'What is the difference between positive and negative receivables confirmations?',
        back: '• Positive: customer replies in ALL cases (agree or disagree) — stronger evidence.\n• Negative: customer replies ONLY if they disagree — used only when RoMM is low, controls are effective, population is large/homogeneous, and very few exceptions are expected.'
    },
    {
        id: 'fc-11',
        chapterId: 'ch-30',
        front: 'Which opinion is issued when a misstatement is material AND pervasive?',
        back: 'Adverse Opinion ("do not give a true and fair view"). If unable to obtain sufficient appropriate evidence and possible effects are material AND pervasive → Disclaimer of Opinion.'
    },
    {
        id: 'fc-12',
        chapterId: 'ch-31',
        front: 'How should the auditor report when a material uncertainty over going concern IS adequately disclosed?',
        back: 'Issue an Unmodified Opinion with a separate "Material Uncertainty Related to Going Concern" (MURGC) section immediately after the Basis for Opinion (drawing attention to the note).'
    }
];

window.AA_STARTER_QUIZ = [
    {
        id: 'q-1',
        chapterId: 'ch-01',
        question: 'Which level of assurance and conclusion wording applies to a statutory external audit?',
        options: [
            'Absolute assurance with a positive opinion',
            'Reasonable assurance with a positive opinion',
            'Limited assurance with a negative conclusion',
            'Limited assurance with a positive opinion'
        ],
        correct: 1,
        explanation: 'A statutory external audit provides reasonable (high, not absolute) assurance and expresses the opinion in positive form ("in our opinion, the financial statements give a true and fair view").'
    },
    {
        id: 'q-2',
        chapterId: 'ch-04',
        question: 'An audit firm is asked to prepare the accounting records of a listed audit client and then audit them. Which ethical threat is MOST directly created?',
        options: [
            'Advocacy threat',
            'Intimidation threat',
            'Self-review threat',
            'Familiarity threat'
        ],
        correct: 2,
        explanation: 'Auditing financial statements that the same firm prepared creates a severe self-review threat because the auditor may be reluctant to criticise or identify errors in their own work.'
    },
    {
        id: 'q-3',
        chapterId: 'ch-08',
        question: 'If inherent risk and control risk are both assessed as HIGH, how must the auditor respond to maintain an acceptably low level of audit risk?',
        options: [
            'Increase detection risk by doing less substantive testing',
            'Reduce detection risk by increasing substantive testing and/or team experience',
            'Raise overall materiality to reduce sample sizes',
            'Issue a Disclaimer of Opinion immediately'
        ],
        correct: 1,
        explanation: 'Since AR = IR × CR × DR, when RoMM (IR × CR) increases, Detection Risk must be decreased via more persuasive substantive procedures, larger samples, and greater supervision.'
    },
    {
        id: 'q-4',
        chapterId: 'ch-10',
        question: 'Why does the auditor set performance materiality lower than overall materiality?',
        options: [
            'To reduce the risk that aggregate uncorrected and undetected misstatements exceed overall materiality',
            'Because regulators require materiality to be divided in half',
            'To eliminate all sampling risk on every transaction class',
            'So that trivial items must always be adjusted by management'
        ],
        correct: 0,
        explanation: 'Under ISA 320, performance materiality provides a safety buffer so smaller individual misstatements do not combine to exceed materiality for the financial statements as a whole.'
    },
    {
        id: 'q-5',
        chapterId: 'ch-13',
        question: 'Under ISA 265, to whom must the auditor communicate significant deficiencies in internal control?',
        options: [
            'Shareholders directly at the AGM only',
            'Those Charged with Governance (TCWG) and management on a timely basis in writing',
            'The outgoing auditor before signing the report',
            'The financial regulator within 24 hours'
        ],
        correct: 1,
        explanation: 'ISA 265 requires written, timely communication of significant deficiencies in internal control to Those Charged with Governance, and to management at an appropriate level of responsibility.'
    },
    {
        id: 'q-6',
        chapterId: 'ch-15',
        question: 'Which of the following audit procedures is generally the MOST reliable source of evidence regarding a year-end bank balance?',
        options: [
            'Oral confirmation from the Finance Director',
            'Photocopy of the December bank statement supplied by the cashier',
            'Direct third-party confirmation letter received straight from the client’s bank',
            'Analytical review comparing this year’s cash balance to last year’s'
        ],
        correct: 2,
        explanation: 'Direct written confirmation obtained by the auditor from an independent third party (the bank) is among the highest-reliability sources of audit evidence (ISA 500 / ISA 505).'
    },
    {
        id: 'q-7',
        chapterId: 'ch-23',
        question: 'During a physical inventory count, tracing items selected FROM the count sheets TO the physical warehouse floor primarily tests which assertion?',
        options: [
            'Completeness',
            'Existence',
            'Classification',
            'Presentation'
        ],
        correct: 1,
        explanation: 'Sheet-to-floor tests Existence (ensuring recorded inventory physically exists). Floor-to-sheet tests Completeness (ensuring physical inventory is included on the sheets).'
    },
    {
        id: 'q-8',
        chapterId: 'ch-30',
        question: 'The auditor cannot obtain sufficient appropriate evidence regarding a material, but NOT pervasive, balance. Which audit opinion should be issued?',
        options: [
            'Unmodified opinion with an Emphasis of Matter',
            'Qualified opinion ("except for" — possible effects)',
            'Adverse opinion',
            'Disclaimer of opinion'
        ],
        correct: 1,
        explanation: 'Per ISA 705, an inability to obtain sufficient appropriate evidence that is material but NOT pervasive results in a Qualified ("except for") opinion.'
    },
    {
        id: 'q-9',
        chapterId: 'ch-31',
        question: 'Under ISA 570 (Revised), a going concern material uncertainty exists and management refuses to disclose it in the financial statements. What is the impact on the opinion?',
        options: [
            'Unmodified opinion with a MURGC section',
            'Unmodified opinion with an Other Matter paragraph',
            'Qualified or Adverse opinion due to inadequate disclosure (material misstatement)',
            'Disclaimer of opinion'
        ],
        correct: 2,
        explanation: 'Because the required disclosure is omitted, the financial statements are materially misstated — leading to a Qualified (if material) or Adverse (if material and pervasive) opinion.'
    },
    {
        id: 'q-10',
        chapterId: 'ch-20',
        question: 'Under ISA 580, the date of the written representation letter should be:',
        options: [
            'As near as practicable to, but not after, the date of the auditor’s report',
            'At least 30 days before the year end',
            'One week after the financial statements are published',
            'On the first day of interim audit fieldwork'
        ],
        correct: 0,
        explanation: 'ISA 580 requires written representations to be dated as near as practicable to, but not after, the date of the auditor’s report on the financial statements.'
    }
];

window.AA_SECTION_B_CHECKLIST = [
    { id: 'sb-1', topic: 'Audit Risk & Auditor Responses (Ch 8, 10, 11)', tip: 'Explain WHY the scenario causes a risk of over/understatement, reference the specific figure/assertion, and give a direct substantive response.' },
    { id: 'sb-2', topic: 'Internal Control Deficiencies & Recommendations (Ch 9, 12, 13)', tip: 'Always link: Deficiency → Impact → Actionable Recommendation (specific job title & document).' },
    { id: 'sb-3', topic: 'Tests of Controls vs Substantive Procedures (Ch 12, 15, 22–27)', tip: 'Use clear action verbs (Inspect, Recalculate, Re-perform, Observe, Enquire, Confirm) and state the exact document and purpose.' },
    { id: 'sb-4', topic: 'Subsequent Events & Going Concern (Ch 29, 31)', tip: 'State clearly whether adjusting or non-adjusting, perform tailored procedures, and conclude on the exact auditor’s report effect.' },
    { id: 'sb-5', topic: 'Ethics & Corporate Governance (Ch 3, 4)', tip: 'Identify threat category, explain why it threatens objectivity/principle, and propose realistic safeguards (not just "decline").' }
];
