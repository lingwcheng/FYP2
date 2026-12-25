// === js/student.js (云端完整版：PIN 码考场 + System Bank 自测 + 弱项自动带入 + PBD 成绩 + EN/BM/中文 UI 与深浅主题) ===
import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { DB } from "./db.js";

// 马来西亚 KSSR 六年级 DLP 英文标签体系（保持原汁原味 DLP 英文，不翻译学科专词）
const KSSR_TAGS = {
    Mathematics: [
        "Whole Numbers & Operations",
        "Fractions, Decimals & Percentages",
        "Money",
        "Time",
        "Measurement",
        "Space",
        "Coordinates, Ratio & Proportion",
        "Data Handling & Likelihood"
    ],
    Science: [
        "Scientific Skills",
        "Humans",
        "Microorganisms",
        "Interaction Among Living Things",
        "Preservation & Conservation",
        "Force",
        "Speed",
        "Food Preservation",
        "Waste Material",
        "Eclipses",
        "Galaxies",
        "Stability & Strength",
        "Technology"
    ]
};

const PBD_LABELS = {
    "TP 6": "Exemplary",
    "TP 5": "Proficient",
    "TP 4": "Satisfactory",
    "TP 3": "Moderate",
    "TP 2": "Developing",
    "TP 1": "Needs Support"
};

// ================= 三语界面词典（仅翻译 UI 操作与提示，考试题目与 KSSR 标签维持 DLP 英文） =================
const STUDENT_SETTINGS_KEY = "edusphere_student_settings";
let studentSettings = { lang: "en", theme: "light" };
try {
    const saved = JSON.parse(localStorage.getItem(STUDENT_SETTINGS_KEY) || "null");
    if (saved) studentSettings = { ...studentSettings, ...saved };
} catch {}

const I18N = {
    en: {
        navSection: "Student Portal",
        navPin: "Join Teacher Exam",
        navPractice: "Self-Practice Quiz",
        navResults: "My Results & PBD",
        settingsBtn: "Settings",
        logoutBtn: "Sign Out",
        bcPin: "Student Portal / Join Exam",
        welcomePrefix: "Welcome back,",
        pinPageSub: "Enter the 6-digit PIN from your teacher to start your KSSR test, or practice on your own.",
        officialTag: "Official KSSR Diagnostic",
        joinCardTitle: "Join Teacher Assessment",
        pinInputLabel: "Enter 6-Digit Assessment PIN",
        pinInputHint: "Ask your teacher for the 6-digit code shown on the screen.",
        findExamBtn: "Find Assessment",
        searchingBtn: "Searching...",
        examFoundBadge: "✓ Assessment Ready",
        integrityNotice: "🛡️ Stay on this exam tab while answering. Switching tabs will be recorded for your teacher.",
        startExamBtn: "Start Exam Now →",
        snapshotTitle: "📈 My Progress",
        viewAllBtn: "View All →",
        statTests: "Completed",
        statAvg: "Avg Score",
        statPbd: "Latest PBD",
        snapEmptyHint: "Complete a teacher exam or self-practice quiz to see your progress here!",
        snapLatestMsg: (title, pct) => `Latest attempt: ${title} (${pct}%). Keep it up!`,
        promoTitle: "Need Extra Practice?",
        promoDesc: "Pick Mathematics or Science topics and practice anytime at your own pace.",
        promoBtn: "Open Self-Practice Quiz →",
        bcPractice: "Student Portal / Self-Practice",
        practiceTitle: "Build Your Own KSSR Practice",
        practiceSub: "Choose a subject, pick the KSSR topics you want to revise, and start practicing right away.",
        step1Subject: "Choose Subject (KSSR DLP)",
        step2Topics: "Pick KSSR Topics (Multi-Select)",
        selectAllBtn: "Select All",
        clearTopicsBtn: "Clear",
        step3Count: "Questions:",
        startPracticeBtn: "Start Custom Practice →",
        poolSelectOne: "Select at least 1 topic above",
        poolAvail: (n) => `${n} questions available`,
        weakBannerMsg: (n, sub) => `🎯 Auto-selected ${n} weak ${sub} topic${n > 1 ? "s" : ""} from your diagnostic report. Tap "Start Custom Practice" below!`,
        bcResults: "Student Portal / Results & PBD",
        resultsTitle: "My Results & Teacher PBD Grades",
        resultsSub: "Check your scores, read your teacher's TP 1–TP 6 remarks, and review mistakes with AI Remedial.",
        refreshBtn: "Refresh",
        refreshingBtn: "Refreshing...",
        filterAll: "All",
        filterExam: "Teacher Exams",
        filterPractice: "Self-Practice",
        emptyResults: "No assessments completed yet. Enter a Teacher PIN or try a Self-Practice Quiz!",
        emptyFiltered: "No records in this category yet.",
        badgePractice: "📝 Self-Practice",
        badgePending: "⏳ Waiting for Teacher PBD",
        badgeGradedPrefix: "✅ Official PBD:",
        practiceModeText: "Practice Mode",
        correctWord: "Correct",
        remarkPrefix: "Teacher Remark",
        reviewBtn: "🔍 Review & AI Remedial",
        errInvalidPin: "⚠️ Please enter all 6 digits of the PIN code.",
        errNoPin: (pin) => `❌ No active exam found for PIN "${pin}". Please check with your teacher.`,
        alertPickTopic: "⚠️ Please pick at least one KSSR topic first.",
        alertNoPool: "⚠️ No practice questions available for the selected topic(s) yet.",
        alertCountRange: (max) => `⚠️ Please enter a number between 1 and ${max}.`,
        confirmFewer: (req, avail) => `You asked for ${req} questions, but ${avail} are available for your selected topic(s).\nStart with ${avail} question(s)?`,
        settingsTitle: "⚙️ Settings",
        settingsSub: "UI language only — exam questions stay in English (DLP).",
        settingLangTitle: "🌐 Interface Language",
        settingLangDesc: "Translates menus and buttons only (keeps DLP exam text in English)",
        settingThemeTitle: "🎨 Appearance Theme",
        settingThemeDesc: "Choose Light, Dark, or follow your device",
        themeLight: "☀️ Light",
        themeDark: "🌙 Dark",
        themeSystem: "💻 Auto",
        saveSettingsBtn: "Done",
        questionsWord: "Questions"
    },
    bm: {
        navSection: "Portal Murid",
        navPin: "Sertai Ujian Guru",
        navPractice: "Kuiz Latihan Kendiri",
        navResults: "Keputusan & PBD Saya",
        settingsBtn: "Tetapan",
        logoutBtn: "Log Keluar",
        bcPin: "Portal Murid / Sertai Ujian",
        welcomePrefix: "Selamat kembali,",
        pinPageSub: "Masukkan PIN 6-digit daripada guru anda untuk mulakan ujian KSSR, atau buat latihan kendiri.",
        officialTag: "Diagnostik Rasmi KSSR",
        joinCardTitle: "Sertai Penilaian Guru",
        pinInputLabel: "Masukkan PIN Penilaian 6-Digit",
        pinInputHint: "Minta kod 6-digit daripada guru anda yang dipaparkan di skrin.",
        findExamBtn: "Cari Penilaian",
        searchingBtn: "Mencari...",
        examFoundBadge: "✓ Penilaian Sedia",
        integrityNotice: "🛡️ Kekal di tab peperiksaan ini semasa menjawab. Pertukaran tab akan direkodkan untuk guru anda.",
        startExamBtn: "Mula Ujian Sekarang →",
        snapshotTitle: "📈 Kemajuan Saya",
        viewAllBtn: "Lihat Semua →",
        statTests: "Selesai",
        statAvg: "Purata",
        statPbd: "PBD Terkini",
        snapEmptyHint: "Lengkapkan ujian guru atau latihan kendiri untuk melihat kemajuan anda di sini!",
        snapLatestMsg: (title, pct) => `Percubaan terkini: ${title} (${pct}%). Teruskan usaha!`,
        promoTitle: "Perlukan Latihan Tambahan?",
        promoDesc: "Pilih topik Mathematics atau Science dan berlatih mengikut kelajuan anda sendiri.",
        promoBtn: "Buka Latihan Kendiri →",
        bcPractice: "Portal Murid / Latihan Kendiri",
        practiceTitle: "Bina Latihan KSSR Anda Sendiri",
        practiceSub: "Pilih subjek, pilih topik KSSR yang ingin diulang kaji, dan mula berlatih sekarang.",
        step1Subject: "Pilih Subjek (KSSR DLP)",
        step2Topics: "Pilih Topik KSSR (Boleh Pilih Banyak)",
        selectAllBtn: "Pilih Semua",
        clearTopicsBtn: "Kosongkan",
        step3Count: "Bilangan Soalan:",
        startPracticeBtn: "Mula Latihan →",
        poolSelectOne: "Pilih sekurang-kurangnya 1 topik di atas",
        poolAvail: (n) => `${n} soalan tersedia`,
        weakBannerMsg: (n, sub) => `🎯 ${n} topik lemah ${sub} daripada laporan diagnostik anda telah dipilih secara automatik. Tekan "Mula Latihan" di bawah!`,
        bcResults: "Portal Murid / Keputusan & PBD",
        resultsTitle: "Keputusan & Tahap PBD Guru",
        resultsSub: "Semak markah anda, baca ulasan TP 1–TP 6 guru, dan ulang kaji kesilapan dengan Pemulihan AI.",
        refreshBtn: "Muat Semula",
        refreshingBtn: "Memuat...",
        filterAll: "Semua",
        filterExam: "Ujian Guru",
        filterPractice: "Latihan Kendiri",
        emptyResults: "Belum ada penilaian selesai. Masukkan PIN Guru atau cuba Kuiz Latihan Kendiri!",
        emptyFiltered: "Tiada rekod dalam kategori ini lagi.",
        badgePractice: "📝 Latihan Kendiri",
        badgePending: "⏳ Menunggu PBD Guru",
        badgeGradedPrefix: "✅ PBD Rasmi:",
        practiceModeText: "Mod Latihan",
        correctWord: "Betul",
        remarkPrefix: "Ulasan Guru",
        reviewBtn: "🔍 Semak & Pemulihan AI",
        errInvalidPin: "⚠️ Sila masukkan semua 6 digit kod PIN.",
        errNoPin: (pin) => `❌ Tiada ujian aktif ditemui untuk PIN "${pin}". Sila semak dengan guru anda.`,
        alertPickTopic: "⚠️ Sila pilih sekurang-kurangnya satu topik KSSR dahulu.",
        alertNoPool: "⚠️ Tiada soalan latihan tersedia untuk topik yang dipilih lagi.",
        alertCountRange: (max) => `⚠️ Sila masukkan nombor antara 1 hingga ${max}.`,
        confirmFewer: (req, avail) => `Anda meminta ${req} soalan, tetapi hanya ${avail} tersedia untuk topik dipilih.\nMulakan dengan ${avail} soalan?`,
        settingsTitle: "⚙️ Tetapan",
        settingsSub: "Bahasa antara muka sahaja — soalan ujian kekal dalam Bahasa Inggeris (DLP).",
        settingLangTitle: "🌐 Bahasa Antara Muka",
        settingLangDesc: "Menterjemah menu dan butang sahaja (soalan DLP kekal Bahasa Inggeris)",
        settingThemeTitle: "🎨 Tema Paparan",
        settingThemeDesc: "Pilih Cerah, Gelap, atau ikut peranti anda",
        themeLight: "☀️ Cerah",
        themeDark: "🌙 Gelap",
        themeSystem: "💻 Auto",
        saveSettingsBtn: "Selesai",
        questionsWord: "Soalan"
    },
    zh: {
        navSection: "学生学习空间",
        navPin: "进入老师测验",
        navPractice: "自主刷题练习",
        navResults: "我的成绩与 PBD",
        settingsBtn: "系统设置",
        logoutBtn: "退出登录",
        bcPin: "学生空间 / 进入测验",
        welcomePrefix: "欢迎回来，",
        pinPageSub: "输入老师提供的 6 位 PIN 码开始 KSSR 测验，或自己挑选单元练习。",
        officialTag: "KSSR 正式诊断测验",
        joinCardTitle: "加入老师测验",
        pinInputLabel: "输入 6 位测验 PIN 码",
        pinInputHint: "请向老师确认屏幕上显示的 6 位数字代码。",
        findExamBtn: "查找测验",
        searchingBtn: "正在查找...",
        examFoundBadge: "✓ 已找到试卷",
        integrityNotice: "🛡️ 答题期间请留在本页面，切换网页标签页将会被记录给老师。",
        startExamBtn: "立即开始答题 →",
        snapshotTitle: "📈 我的学习进度",
        viewAllBtn: "查看全部 →",
        statTests: "已完成",
        statAvg: "平均分",
        statPbd: "最新 PBD",
        snapEmptyHint: "完成一次老师测验或自主练习后，这里就会显示你的进步记录！",
        snapLatestMsg: (title, pct) => `最近一次：${title}（${pct}%），继续加油！`,
        promoTitle: "想多做一点练习？",
        promoDesc: "自由选择 Mathematics 或 Science 单元，随时按自己的节奏刷题巩固。",
        promoBtn: "去自主刷题练习 →",
        bcPractice: "学生空间 / 自主练习",
        practiceTitle: "自选 KSSR 单元练习",
        practiceSub: "先选科目，再勾选想复习的 KSSR 单元，就能马上开始练习。",
        step1Subject: "选择科目（KSSR DLP 英文教材）",
        step2Topics: "选择要练习的 KSSR 单元（可多选）",
        selectAllBtn: "全选",
        clearTopicsBtn: "清空",
        step3Count: "题数：",
        startPracticeBtn: "开始练习 →",
        poolSelectOne: "请先在上方至少选 1 个单元",
        poolAvail: (n) => `题库共有 ${n} 题可用`,
        weakBannerMsg: (n, sub) => `🎯 已根据你的诊断报告，自动为你勾选了 ${n} 个 ${sub} 薄弱单元，直接点下方“开始练习”即可！`,
        bcResults: "学生空间 / 成绩与 PBD",
        resultsTitle: "我的成绩与老师 PBD 评语",
        resultsSub: "查看每次测验分数、老师评定的 TP 1–TP 6 等级，并针对错题做 AI 补强练习。",
        refreshBtn: "刷新",
        refreshingBtn: "刷新中...",
        filterAll: "全部",
        filterExam: "老师测验",
        filterPractice: "自主练习",
        emptyResults: "你还没有完成任何测验或练习，快输入老师 PIN 码或去自主刷题试试吧！",
        emptyFiltered: "这个分类下暂时还没有记录。",
        badgePractice: "📝 自主练习",
        badgePending: "⏳ 等待老师评定 PBD",
        badgeGradedPrefix: "✅ 官方 PBD：",
        practiceModeText: "自主练习",
        correctWord: "题答对",
        remarkPrefix: "老师评语",
        reviewBtn: "🔍 查看错题与 AI 补强",
        errInvalidPin: "⚠️ 请输入完整的 6 位数字 PIN 码。",
        errNoPin: (pin) => `❌ 找不到 PIN 码为 "${pin}" 的测验，请向老师确认是否输错。`,
        alertPickTopic: "⚠️ 请先至少选择一个 KSSR 单元。",
        alertNoPool: "⚠️ 所选单元暂时还没有练习题，请换其他单元试试。",
        alertCountRange: (max) => `⚠️ 请输入 1 到 ${max} 之间的题数。`,
        confirmFewer: (req, avail) => `你选了 ${req} 题，但所选单元目前共有 ${avail} 题。\n要直接用这 ${avail} 题开始练习吗？`,
        settingsTitle: "⚙️ 系统设置",
        settingsSub: "仅切换操作界面语言 — 考试题目与学科内容保持英文 (DLP)。",
        settingLangTitle: "🌐 界面语言",
        settingLangDesc: "只翻译菜单与按钮（KSSR DLP 考试题目保持英文）",
        settingThemeTitle: "🎨 外观主题",
        settingThemeDesc: "选择浅色、深色或跟随电脑/手机系统",
        themeLight: "☀️ 浅色",
        themeDark: "🌙 深色",
        themeSystem: "💻 跟随系统",
        saveSettingsBtn: "完成",
        questionsWord: "题"
    }
};

function t(key) {
    const dict = I18N[studentSettings.lang] || I18N.en;
    return dict[key] !== undefined ? dict[key] : I18N.en[key];
}

// 全局状态
let currentUser = null;
let currentProfile = null;
let approvedBankCache = [];
let studentResultsCache = [];
let matchedAssessment = null;
let practiceSubject = "Mathematics";
let selectedPracticeTags = new Set();
let resultsFilter = "ALL";
let prefilledWeakInfo = null; // 记录从报告页带入的弱项信息，供切语言时实时刷新提示条
const MAX_PRACTICE_QUESTIONS = 40;

// DOM 引用
const studentNameEl = document.getElementById("student-name");
const welcomeStudentNameEl = document.getElementById("welcome-student-name");
const logoutBtn = document.getElementById("logout-btn");
const navItems = document.querySelectorAll(".nav-item[data-view]");
const viewSections = document.querySelectorAll(".view-section");
const resultsCountBadgeEl = document.getElementById("results-count-badge");

// 视图 1：6 位 PIN 考场与学习快照
const pinDigits = Array.from(document.querySelectorAll(".pin-digit"));
const pinInputEl = document.getElementById("pin-input");
const pinErrorMsgEl = document.getElementById("pin-error-msg");
const findExamBtn = document.getElementById("find-exam-btn");
const examPreviewCard = document.getElementById("exam-preview-card");
const previewTitleEl = document.getElementById("preview-title");
const previewSubjectEl = document.getElementById("preview-subject");
const previewCountEl = document.getElementById("preview-count");
const previewTeacherEl = document.getElementById("preview-teacher");
const startPinExamBtn = document.getElementById("start-pin-exam-btn");

const snapTestsCountEl = document.getElementById("snap-tests-count");
const snapAvgScoreEl = document.getElementById("snap-avg-score");
const snapLatestPbdEl = document.getElementById("snap-latest-pbd");
const snapLatestHintEl = document.getElementById("snap-latest-hint");

// 视图 2：云端自测练习
const mathCardEl = document.getElementById("math-card");
const scienceCardEl = document.getElementById("science-card");
const subtopicsContainerEl = document.getElementById("subtopics-container");
const practiceQCountEl = document.getElementById("practice-q-count");
const practicePoolHintEl = document.getElementById("practice-pool-hint");
const startPracticeBtn = document.getElementById("start-practice-btn");
const presetBtns = document.querySelectorAll("#count-preset-pills .preset-btn");

// 视图 3：我的成绩与 PBD
const refreshResultsBtn = document.getElementById("refresh-results-btn");
const studentResultsListEl = document.getElementById("student-results-list");

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// ================= 0. 主题与三语设置 =================
function applyTheme(mode) {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = mode === "dark" || (mode === "system" && prefersDark);
    document.body.classList.toggle("theme-dark", isDark);
}

window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (studentSettings.theme === "system") applyTheme("system");
});

function applyLanguage() {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        const val = t(key);
        if (typeof val === "string") el.textContent = val;
    });
    updatePracticePoolHint();
    renderWeakPrefillBanner();
    renderProgressSnapshot();
    renderStudentResults();
    if (matchedAssessment) {
        const qCount = matchedAssessment.questionIds?.length || matchedAssessment.questionCount || 0;
        previewCountEl.textContent = `📝 ${qCount} ${t("questionsWord")}`;
    }
}

function saveAndApplySettings() {
    localStorage.setItem(STUDENT_SETTINGS_KEY, JSON.stringify(studentSettings));
    applyTheme(studentSettings.theme);
    applyLanguage();
}

const settingsModal = document.getElementById("settings-modal");
function syncSettingsUI() {
    document.querySelectorAll("#setting-lang-group .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.lang === studentSettings.lang);
    });
    document.querySelectorAll("#setting-theme-group .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.theme === studentSettings.theme);
    });
}

document.getElementById("open-settings-btn")?.addEventListener("click", () => {
    syncSettingsUI();
    settingsModal?.classList.add("show");
});
document.getElementById("close-settings-btn")?.addEventListener("click", () => settingsModal?.classList.remove("show"));
document.getElementById("save-settings-btn")?.addEventListener("click", () => settingsModal?.classList.remove("show"));
settingsModal?.addEventListener("click", (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove("show");
});

document.getElementById("setting-lang-group")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    studentSettings.lang = btn.dataset.lang;
    syncSettingsUI();
    saveAndApplySettings();
});

document.getElementById("setting-theme-group")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    studentSettings.theme = btn.dataset.theme;
    syncSettingsUI();
    saveAndApplySettings();
});

// 首次加载立即应用主题与语言
applyTheme(studentSettings.theme);
applyLanguage();

// ================= 1. 认证与初始化 =================
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }
    currentUser = user;
    const profile = await DB.getUserProfile(user.uid);

    if (profile && profile.role && profile.role.toLowerCase() !== "student") {
        window.location.href = "teacher.html";
        return;
    }

    currentProfile = profile || { uid: user.uid, name: user.email.split("@")[0], role: "student" };
    const displayName = currentProfile.name || "Student";
    studentNameEl.textContent = currentProfile.className
        ? `${displayName} (${currentProfile.className})`
        : displayName;
    if (welcomeStudentNameEl) welcomeStudentNameEl.textContent = displayName;

    const urlTab = new URLSearchParams(window.location.search).get("tab");
    if (urlTab === "results") switchView("view-results");
    else if (urlTab === "practice") switchView("view-practice");

    await loadCloudStudentData();
});

logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
    localStorage.removeItem("currentUser");
    window.location.href = "login.html";
});

function switchView(viewId) {
    navItems.forEach((b) => b.classList.toggle("active", b.dataset.view === viewId));
    viewSections.forEach((s) => s.classList.toggle("active", s.id === viewId));
}

navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.getElementById("shortcut-practice-btn")?.addEventListener("click", () => switchView("view-practice"));
document.getElementById("shortcut-results-btn")?.addEventListener("click", () => switchView("view-results"));

async function loadCloudStudentData() {
    try {
        const [allQs, myResults] = await Promise.all([
            DB.getAllQuestions(),
            DB.getStudentResults(currentUser.uid)
        ]);

        // 题库隔离：学生 Self-Practice 只读取 System Bank，防止提前泄题
        approvedBankCache = allQs.filter((q) => q.status === "approved" && q.source === "System Bank");
        myResults.sort((a, b) => (b.completedAt?.seconds || 0) - (a.completedAt?.seconds || 0));
        studentResultsCache = myResults;

        renderProgressSnapshot();
        renderPracticeTopics();
        applyWeakTopicsPrefill();
        renderStudentResults();
    } catch (err) {
        console.error("Student cloud load error:", err);
        studentResultsListEl.innerHTML = `<div class="empty-state">❌ Firestore Error: ${escapeHtml(err.message)}</div>`;
    }
}

function renderProgressSnapshot() {
    if (!snapTestsCountEl) return;
    const total = studentResultsCache.length;
    snapTestsCountEl.textContent = String(total);

    if (total === 0) {
        snapAvgScoreEl.textContent = "--%";
        snapLatestPbdEl.textContent = "--";
        snapLatestHintEl.textContent = t("snapEmptyHint");
        return;
    }

    const avg = Math.round(
        studentResultsCache.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0) / total
    );
    snapAvgScoreEl.textContent = `${avg}%`;

    const latestGraded = studentResultsCache.find((r) => Boolean(r.teacherPbd));
    snapLatestPbdEl.textContent = latestGraded ? latestGraded.teacherPbd : "--";

    const latest = studentResultsCache[0];
    const latestPct = Math.round(Number(latest.percentage) || 0);
    snapLatestHintEl.textContent = t("snapLatestMsg")(latest.testTitle || "Diagnostic Quiz", latestPct);
}

// ================= 2. 视图 1：6 位独立 PIN 格交互与考场查找 =================
function syncPinFromBoxes() {
    const val = pinDigits.map((d) => d.value.replace(/\D/g, "")).join("").slice(0, 6);
    pinInputEl.value = val;
    pinDigits.forEach((d) => d.classList.toggle("filled", d.value.length === 1));
    pinErrorMsgEl.textContent = "";
    examPreviewCard.classList.remove("show");
    matchedAssessment = null;
}

pinDigits.forEach((input, idx) => {
    input.addEventListener("input", () => {
        const clean = input.value.replace(/\D/g, "");
        if (clean.length > 1) {
            clean.slice(0, 6 - idx).split("").forEach((ch, offset) => {
                if (pinDigits[idx + offset]) pinDigits[idx + offset].value = ch;
            });
            const nextIdx = Math.min(5, idx + clean.length);
            pinDigits[nextIdx]?.focus();
        } else {
            input.value = clean;
            if (clean && idx < 5) pinDigits[idx + 1].focus();
        }
        syncPinFromBoxes();
    });

    input.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !input.value && idx > 0) {
            pinDigits[idx - 1].value = "";
            pinDigits[idx - 1].focus();
            syncPinFromBoxes();
        } else if (e.key === "ArrowLeft" && idx > 0) {
            pinDigits[idx - 1].focus();
        } else if (e.key === "ArrowRight" && idx < 5) {
            pinDigits[idx + 1].focus();
        } else if (e.key === "Enter") {
            findExamBtn.click();
        }
    });

    input.addEventListener("paste", (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "").slice(0, 6);
        if (!pasted) return;
        pinDigits.forEach((box, i) => {
            box.value = pasted[i] || "";
        });
        pinDigits[Math.min(5, pasted.length - 1)]?.focus();
        syncPinFromBoxes();
    });
});

findExamBtn.addEventListener("click", async () => {
    const pin = pinInputEl.value.trim();
    if (pin.length !== 6) {
        pinErrorMsgEl.textContent = t("errInvalidPin");
        const firstEmpty = pinDigits.find((d) => !d.value) || pinDigits[0];
        firstEmpty?.focus();
        return;
    }

    findExamBtn.disabled = true;
    findExamBtn.innerHTML = `⏳ <span>${escapeHtml(t("searchingBtn"))}</span>`;
    pinErrorMsgEl.textContent = "";
    examPreviewCard.classList.remove("show");

    try {
        const assessment = await DB.getAssessmentByPin(pin);
        if (!assessment) {
            pinErrorMsgEl.textContent = t("errNoPin")(pin);
            return;
        }

        matchedAssessment = assessment;
        const qCount = assessment.questionIds?.length || assessment.questionCount || 0;
        previewTitleEl.textContent = assessment.title || "Standard 6 Diagnostic Assessment";
        previewSubjectEl.textContent = `📘 ${assessment.subject || "STEM"}`;
        previewCountEl.textContent = `📝 ${qCount} ${t("questionsWord")}`;
        previewTeacherEl.textContent = `👩‍🏫 ${assessment.teacherName || "Teacher"}`;
        examPreviewCard.classList.add("show");
    } catch (err) {
        console.error("PIN lookup error:", err);
        pinErrorMsgEl.textContent = "❌ Connection error: " + err.message;
    } finally {
        findExamBtn.disabled = false;
        findExamBtn.innerHTML = `🔍 <span data-i18n="findExamBtn">${escapeHtml(t("findExamBtn"))}</span>`;
    }
});

startPinExamBtn.addEventListener("click", () => {
    if (!matchedAssessment) return;
    sessionStorage.setItem(
        "activeQuizSession",
        JSON.stringify({
            mode: "assessment",
            pin: matchedAssessment.pin,
            assessmentId: matchedAssessment.id
        })
    );
    window.location.href = `quiz.html?mode=assessment&pin=${encodeURIComponent(matchedAssessment.pin)}`;
});

// ================= 3. 视图 2：云端标签自测练习（含报告页弱项自动带入） =================
function selectPracticeSubject(subject) {
    practiceSubject = subject;
    selectedPracticeTags.clear();
    mathCardEl.classList.remove("active", "active-science");
    scienceCardEl.classList.remove("active", "active-science");

    if (subject === "Science") scienceCardEl.classList.add("active-science");
    else mathCardEl.classList.add("active");

    renderPracticeTopics();
}

mathCardEl.addEventListener("click", () => {
    prefilledWeakInfo = null;
    renderWeakPrefillBanner();
    selectPracticeSubject("Mathematics");
});

scienceCardEl.addEventListener("click", () => {
    prefilledWeakInfo = null;
    renderWeakPrefillBanner();
    selectPracticeSubject("Science");
});

// 接收 report.html 传来的薄弱单元并自动勾选
function applyWeakTopicsPrefill() {
    const raw = sessionStorage.getItem("edusphere_weak_practice");
    if (!raw) return;
    sessionStorage.removeItem("edusphere_weak_practice");

    try {
        const payload = JSON.parse(raw);
        const targetSub = payload?.subject === "Science" ? "Science" : "Mathematics";
        const validTagSet = new Set(KSSR_TAGS[targetSub] || []);
        const validTags = (payload?.tags || []).filter((tag) => validTagSet.has(tag));

        if (validTags.length === 0) return;

        switchView("view-practice");
        selectPracticeSubject(targetSub);
        validTags.forEach((tag) => selectedPracticeTags.add(tag));
        renderPracticeTopics();

        // 若可用题数小于当前默认题数，自动调到可用上限避免多余确认框
        const availPool = getMatchingPracticeQuestions().length;
        const currentDesired = parseInt(practiceQCountEl.value, 10) || 10;
        if (availPool > 0 && availPool < currentDesired) {
            practiceQCountEl.value = availPool;
            syncPresetButtons(availPool);
        }

        prefilledWeakInfo = { count: validTags.length, subject: targetSub };
        renderWeakPrefillBanner();
    } catch (err) {
        console.warn("Weak topics prefill skipped:", err);
    }
}

function renderWeakPrefillBanner() {
    const existing = document.getElementById("weak-prefill-banner");
    if (!prefilledWeakInfo || !subtopicsContainerEl) {
        existing?.remove();
        return;
    }

    let banner = existing;
    if (!banner) {
        banner = document.createElement("div");
        banner.id = "weak-prefill-banner";
        banner.style.cssText =
            "display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; margin-bottom:12px; border-radius:12px; background:rgba(99,102,241,0.12); border:1px solid rgba(99,102,241,0.35); font-size:0.84rem; font-weight:600; line-height:1.45;";
        subtopicsContainerEl.parentNode.insertBefore(banner, subtopicsContainerEl);
    }

    const msg = t("weakBannerMsg")(prefilledWeakInfo.count, prefilledWeakInfo.subject);
    banner.innerHTML = `
        <span>${escapeHtml(msg)}</span>
        <button type="button" id="close-weak-banner-btn" style="border:none; background:transparent; color:inherit; opacity:0.75; cursor:pointer; font-size:0.95rem; font-weight:700; padding:2px 6px;" title="Dismiss">✕</button>
    `;

    banner.querySelector("#close-weak-banner-btn")?.addEventListener("click", () => {
        prefilledWeakInfo = null;
        renderWeakPrefillBanner();
    });
}

function renderPracticeTopics() {
    const tags = KSSR_TAGS[practiceSubject] || [];
    const subjectQs = approvedBankCache.filter((q) => q.subject === practiceSubject);

    subtopicsContainerEl.innerHTML = tags
        .map((tag) => {
            const count = subjectQs.filter((q) => (q.tags || []).includes(tag)).length;
            const isSelected = selectedPracticeTags.has(tag);
            const selectedCls = isSelected ? (practiceSubject === "Science" ? "selected-science" : "selected") : "";
            return `
                <div class="topic-chip ${selectedCls}" data-tag="${escapeHtml(tag)}">
                    ${escapeHtml(tag)} <span style="opacity:0.75; font-size:0.76rem;">(${count})</span>
                </div>
            `;
        })
        .join("");

    updatePracticePoolHint();
}

document.getElementById("select-all-topics-btn")?.addEventListener("click", () => {
    (KSSR_TAGS[practiceSubject] || []).forEach((tag) => selectedPracticeTags.add(tag));
    renderPracticeTopics();
});

document.getElementById("clear-topics-btn")?.addEventListener("click", () => {
    prefilledWeakInfo = null;
    renderWeakPrefillBanner();
    selectedPracticeTags.clear();
    renderPracticeTopics();
});

function getMatchingPracticeQuestions() {
    if (selectedPracticeTags.size === 0) return [];
    const chosen = Array.from(selectedPracticeTags);
    return approvedBankCache.filter(
        (q) => q.subject === practiceSubject && (q.tags || []).some((tTag) => chosen.includes(tTag))
    );
}

function updatePracticePoolHint() {
    if (!practicePoolHintEl) return;
    if (selectedPracticeTags.size === 0) {
        practicePoolHintEl.textContent = t("poolSelectOne");
    } else {
        practicePoolHintEl.textContent = t("poolAvail")(getMatchingPracticeQuestions().length);
    }
}

function syncPresetButtons(val) {
    presetBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.count) === Number(val)));
}

presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
        practiceQCountEl.value = btn.dataset.count;
        syncPresetButtons(btn.dataset.count);
    });
});

practiceQCountEl.addEventListener("input", () => {
    syncPresetButtons(practiceQCountEl.value);
});

practiceQCountEl.addEventListener("change", () => {
    const val = parseInt(practiceQCountEl.value, 10);
    if (isNaN(val) || val < 1) practiceQCountEl.value = 1;
    else if (val > MAX_PRACTICE_QUESTIONS) practiceQCountEl.value = MAX_PRACTICE_QUESTIONS;
    syncPresetButtons(practiceQCountEl.value);
});

subtopicsContainerEl.addEventListener("click", (e) => {
    const chip = e.target.closest(".topic-chip");
    if (!chip) return;
    const tag = chip.dataset.tag;
    const activeCls = practiceSubject === "Science" ? "selected-science" : "selected";

    if (selectedPracticeTags.has(tag)) {
        selectedPracticeTags.delete(tag);
        chip.classList.remove(activeCls);
    } else {
        selectedPracticeTags.add(tag);
        chip.classList.add(activeCls);
    }
    updatePracticePoolHint();
});

startPracticeBtn.addEventListener("click", () => {
    if (selectedPracticeTags.size === 0) {
        alert(t("alertPickTopic"));
        return;
    }
    const pool = getMatchingPracticeQuestions();
    if (pool.length === 0) {
        alert(t("alertNoPool"));
        return;
    }

    const desiredCount = parseInt(practiceQCountEl.value, 10);
    if (isNaN(desiredCount) || desiredCount < 1 || desiredCount > MAX_PRACTICE_QUESTIONS) {
        alert(t("alertCountRange")(MAX_PRACTICE_QUESTIONS));
        practiceQCountEl.focus();
        return;
    }

    const finalCount = Math.min(desiredCount, pool.length);
    if (desiredCount > pool.length) {
        if (!confirm(t("confirmFewer")(desiredCount, pool.length))) return;
    }

    sessionStorage.setItem(
        "activeQuizSession",
        JSON.stringify({
            mode: "practice",
            subject: practiceSubject,
            tags: Array.from(selectedPracticeTags),
            count: finalCount
        })
    );
    window.location.href = "quiz.html?mode=practice";
});

// ================= 4. 视图 3：我的历史成绩、老师 PBD 等级与评语 =================
document.getElementById("results-filter-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    resultsFilter = btn.dataset.rfilter;
    document.querySelectorAll("#results-filter-tabs .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    renderStudentResults();
});

refreshResultsBtn.addEventListener("click", async () => {
    refreshResultsBtn.innerHTML = `⏳ <span>${escapeHtml(t("refreshingBtn"))}</span>`;
    await loadCloudStudentData();
    refreshResultsBtn.innerHTML = `🔄 <span data-i18n="refreshBtn">${escapeHtml(t("refreshBtn"))}</span>`;
});

function renderStudentResults() {
    if (studentResultsCache.length > 0) {
        resultsCountBadgeEl.style.display = "inline-block";
        resultsCountBadgeEl.textContent = studentResultsCache.length;
    } else {
        resultsCountBadgeEl.style.display = "none";
    }

    if (studentResultsCache.length === 0) {
        studentResultsListEl.innerHTML = `<div class="empty-state">${escapeHtml(t("emptyResults"))}</div>`;
        return;
    }

    const filtered = studentResultsCache.filter((r) => {
        const isPractice = r.mode === "practice" || r.pin === "PRACTICE";
        if (resultsFilter === "EXAM") return !isPractice;
        if (resultsFilter === "PRACTICE") return isPractice;
        return true;
    });

    if (filtered.length === 0) {
        studentResultsListEl.innerHTML = `<div class="empty-state">${escapeHtml(t("emptyFiltered"))}</div>`;
        return;
    }

    studentResultsListEl.innerHTML = filtered
        .map((r) => {
            const pct = Math.round(Number(r.percentage) || 0);
            const isPractice = r.mode === "practice" || r.pin === "PRACTICE";
            const cardCls = isPractice ? "practice" : r.teacherPbd ? "graded" : "pending";
            const scoreCls = pct >= 80 ? "score-high" : pct < 50 ? "score-low" : "score-mid";

            let badgeHtml = "";
            if (isPractice) {
                badgeHtml = `<span class="pbd-pill pbd-practice">${escapeHtml(t("badgePractice"))}</span>`;
            } else if (r.teacherPbd) {
                const tpLabel = PBD_LABELS[r.teacherPbd] || "";
                badgeHtml = `<span class="pbd-pill pbd-graded">${escapeHtml(t("badgeGradedPrefix"))} ${escapeHtml(r.teacherPbd)} ${tpLabel ? "• " + escapeHtml(tpLabel) : ""}</span>`;
            } else {
                badgeHtml = `<span class="pbd-pill pbd-pending">${escapeHtml(t("badgePending"))}</span>`;
            }

            const dateStr = r.completedAt?.seconds
                ? new Date(r.completedAt.seconds * 1000).toLocaleString("en-MY", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit"
                  })
                : "Just now";

            const remarkHtml = r.teacherRemark
                ? `<div class="remark-box">💬 <strong>${escapeHtml(t("remarkPrefix"))} (${escapeHtml(r.gradedBy || "Teacher")}):</strong> ${escapeHtml(r.teacherRemark)}</div>`
                : "";

            const tabInfo = !isPractice && Number(r.tabSwitches) > 0
                ? `<span style="color:#dc2626; font-size:0.76rem; font-weight:600;"> • ⚠️ ${r.tabSwitches} tab switch(es)</span>`
                : "";

            return `
                <div class="result-card ${cardCls}">
                    <div style="flex:1; min-width:240px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span class="result-title">${escapeHtml(r.testTitle || "Diagnostic Quiz")}</span>
                            ${badgeHtml}
                        </div>
                        <div class="result-meta">
                            📘 ${escapeHtml(r.subject)} &nbsp;•&nbsp;
                            ${isPractice ? escapeHtml(t("practiceModeText")) : `PIN #${escapeHtml(r.pin || "—")}`} &nbsp;•&nbsp;
                            🕒 ${escapeHtml(dateStr)}${tabInfo}
                        </div>
                        ${remarkHtml}
                    </div>

                    <div class="result-right">
                        <div style="text-align:right;">
                            <div class="score-pct ${scoreCls}">${pct}%</div>
                            <div class="score-sub">${r.score ?? 0} / ${r.totalQuestions ?? 0} ${escapeHtml(t("correctWord"))}</div>
                        </div>
                        <button type="button" class="btn-report" data-open-report="${r.id}">
                            ${escapeHtml(t("reviewBtn"))}
                        </button>
                    </div>
                </div>
            `;
        })
        .join("");
}

studentResultsListEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open-report]");
    if (!btn) return;
    const id = btn.dataset.openReport;
    const rec = studentResultsCache.find((r) => r.id === id);
    if (rec) {
        localStorage.setItem("latestResultId", rec.id);
        localStorage.setItem("latestResultData", JSON.stringify(rec));
    }
    window.location.href = `report.html?id=${encodeURIComponent(id)}`;
});