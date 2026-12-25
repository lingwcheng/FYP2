// === js/report.js (云端诊断报告：同步学生端 EN/BM/中文 设置与深浅主题 + KSSR 雷达图/进度条 + 一键带入弱项刷题 + 多语言 AI 错因诊断) ===
import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { DB } from "./db.js";

const PBD_LABELS = {
    "TP 6": "Exemplary",
    "TP 5": "Proficient",
    "TP 4": "Satisfactory",
    "TP 3": "Moderate",
    "TP 2": "Developing",
    "TP 1": "Needs Support"
};

// 与 student.html / quiz.html 共享同一份学生偏好设置
const STUDENT_SETTINGS_KEY = "edusphere_student_settings";
let studentSettings = { lang: "en", theme: "light" };
try {
    const saved = JSON.parse(localStorage.getItem(STUDENT_SETTINGS_KEY) || "null");
    if (saved) studentSettings = { ...studentSettings, ...saved };
} catch {}

// 兼容旧的 edusphere_lang（若未设过新键）
if (!localStorage.getItem(STUDENT_SETTINGS_KEY)) {
    const legacyLang = localStorage.getItem("edusphere_lang");
    if (legacyLang === "zh") studentSettings.lang = "zh";
    else if (legacyLang === "ms" || legacyLang === "bm") studentSettings.lang = "bm";
}

const REPORT_I18N = {
    en: {
        navSection: "Student Portal",
        navPin: "Join Teacher Exam",
        navPractice: "Self-Practice Quiz",
        navResults: "My Results & PBD",
        settingsBtn: "Settings",
        logoutBtn: "Sign Out",
        bcReport: "Student Portal / Diagnostic Report",
        backBtn: "Back to My Results",
        pbdCardLabel: "Official Teacher PBD Grade",
        strongestLabel: "Strongest",
        weakestLabel: "Needs Focus",
        breakdownTitle: "KSSR Topic Mastery",
        breakdownSub: "Sorted from weakest to strongest so you know what to revise first.",
        practiceWeakBtn: "Practice Weak Topics Now →",
        reviewSectionTitle: "🧐 Question Review & AI Remedial",
        reviewSectionSub: 'Tap "AI Remedial" on any mistake to understand why it happened and see step-by-step help.',
        filterMistakes: (n) => `Mistakes Only (${n})`,
        filterAll: (n) => `All Questions (${n})`,
        correctFrac: "Correct",
        practiceNotGraded: "📝 Practice Mode (Not Graded)",
        pendingPbd: "⏳ Pending Teacher PBD Grade",
        mistakesWord: (n) => `${n} Mistake${n === 1 ? "" : "s"}`,
        tabAlerts: (n) => `⚠️ ${n} focus alert(s) logged`,
        radarTitle: (sub, isRadar) => `${sub} KSSR ${isRadar ? "Competency Radar" : "Topic Mastery"}`,
        radarSub: (n) => `${n} KSSR topic(s) assessed`,
        zeroMistakes: '🎉 Amazing job! You got 0 mistakes on this test. Tap "All Questions" to review every answer.',
        noDetails: "No question details were recorded for this submission.",
        qLabel: (n) => `Question ${n}`,
        badgeCorrect: "✓ Correct",
        badgeWrong: "✕ Incorrect",
        yourAns: "Your Answer",
        correctAns: "Correct Answer",
        stdSol: "Standard Solution:",
        aiBtn: "🤖 AI Remedial: Why did I choose this wrong answer?",
        aiBtnToggle: "✨ Hide / Show AI Remedial",
        aiLoading: "⏳ AI Analyzing your mistake...",
        aiAnalyzingText: (ans) => `🔍 Analyzing why you chose "${ans}"...`,
        remReasonTitle: "🧠 Why You Likely Picked That Option (AI Analysis)",
        remFixTitle: "✅ How to Solve It Correctly",
        remTipLabel: "💡 Quick Tip:",
        settingsTitle: "⚙️ Settings",
        settingsSub: "UI & AI Remedial language — KSSR exam questions stay in English (DLP).",
        settingLangTitle: "🌐 Language",
        settingLangDesc: "Translates menus, buttons & AI Remedial tips (questions stay DLP English)",
        settingThemeTitle: "🎨 Appearance Theme",
        settingThemeDesc: "Choose Light, Dark, or follow your device",
        themeLight: "☀️ Light",
        themeDark: "🌙 Dark",
        themeSystem: "💻 Auto",
        saveSettingsBtn: "Done",
        noTopicsYet: "No topic breakdown recorded."
    },
    bm: {
        navSection: "Portal Murid",
        navPin: "Sertai Ujian Guru",
        navPractice: "Kuiz Latihan Kendiri",
        navResults: "Keputusan & PBD Saya",
        settingsBtn: "Tetapan",
        logoutBtn: "Log Keluar",
        bcReport: "Portal Murid / Laporan Diagnostik",
        backBtn: "Kembali ke Keputusan",
        pbdCardLabel: "Tahap PBD Rasmi Guru",
        strongestLabel: "Terbaik",
        weakestLabel: "Perlu Latihan",
        breakdownTitle: "Penguasaan Topik KSSR",
        breakdownSub: "Disusun dari topik terlemah ke terbaik supaya anda tahu apa yang perlu diulang kaji dahulu.",
        practiceWeakBtn: "Latih Topik Lemah Sekarang →",
        reviewSectionTitle: "🧐 Semakan Soalan & Pemulihan AI",
        reviewSectionSub: 'Tekan "AI Remedial" pada mana-mana kesilapan untuk fahami punca dan langkah penyelesaian.',
        filterMistakes: (n) => `Kesilapan Sahaja (${n})`,
        filterAll: (n) => `Semua Soalan (${n})`,
        correctFrac: "Betul",
        practiceNotGraded: "📝 Mod Latihan Kendiri (Tiada PBD)",
        pendingPbd: "⏳ Menunggu Tahap PBD Guru",
        mistakesWord: (n) => `${n} Kesilapan`,
        tabAlerts: (n) => `⚠️ ${n} amaran fokus direkodkan`,
        radarTitle: (sub, isRadar) => `${sub} KSSR ${isRadar ? "Radar Kompetensi" : "Penguasaan Topik"}`,
        radarSub: (n) => `${n} topik KSSR dinilai`,
        zeroMistakes: '🎉 Tahniah! Tiada kesilapan dalam ujian ini. Tekan "Semua Soalan" untuk semakan penuh.',
        noDetails: "Tiada perincian soalan direkodkan untuk penghantaran ini.",
        qLabel: (n) => `Soalan ${n}`,
        badgeCorrect: "✓ Betul",
        badgeWrong: "✕ Salah",
        yourAns: "Jawapan Anda",
        correctAns: "Jawapan Betul",
        stdSol: "Penyelesaian Standard:",
        aiBtn: "🤖 AI Remedial: Mengapa saya pilih jawapan salah ini? (BM)",
        aiBtnToggle: "✨ Sembunyi / Papar AI Remedial",
        aiLoading: "⏳ AI sedang menganalisis kesilapan anda...",
        aiAnalyzingText: (ans) => `🔍 Menganalisis mengapa anda memilih "${ans}"...`,
        remReasonTitle: "🧠 Mengapa Anda Mungkin Memilih Jawapan Ini (Analisis AI)",
        remFixTitle: "✅ Langkah Penyelesaian Yang Betul",
        remTipLabel: "💡 Tip Pantas:",
        settingsTitle: "⚙️ Tetapan",
        settingsSub: "Bahasa antara muka & AI Remedial — soalan KSSR kekal dalam Bahasa Inggeris (DLP).",
        settingLangTitle: "🌐 Bahasa",
        settingLangDesc: "Menterjemah menu, butang & tip AI Remedial (soalan kekal DLP Inggeris)",
        settingThemeTitle: "🎨 Tema Paparan",
        settingThemeDesc: "Pilih Cerah, Gelap, atau ikut peranti anda",
        themeLight: "☀️ Cerah",
        themeDark: "🌙 Gelap",
        themeSystem: "💻 Auto",
        saveSettingsBtn: "Selesai",
        noTopicsYet: "Tiada pecahan topik direkodkan."
    },
    zh: {
        navSection: "学生学习空间",
        navPin: "进入老师测验",
        navPractice: "自主刷题练习",
        navResults: "我的成绩与 PBD",
        settingsBtn: "系统设置",
        logoutBtn: "退出登录",
        bcReport: "学生空间 / 诊断报告",
        backBtn: "返回我的成绩",
        pbdCardLabel: "老师官方 PBD 等级",
        strongestLabel: "最拿手",
        weakestLabel: "需加强",
        breakdownTitle: "各 KSSR 单元掌握率",
        breakdownSub: "按从弱到强排列，方便你先针对薄弱单元复习。",
        practiceWeakBtn: "马上练习薄弱单元 →",
        reviewSectionTitle: "🧐 逐题复盘与 AI 错因诊断",
        reviewSectionSub: "点击错题下方的“AI 错因解析”，了解为什么选错并查看一步步正确做法。",
        filterMistakes: (n) => `只看错题 (${n})`,
        filterAll: (n) => `全部题目 (${n})`,
        correctFrac: "题答对",
        practiceNotGraded: "📝 自主练习模式（不计 PBD）",
        pendingPbd: "⏳ 等待老师评定 PBD 等级",
        mistakesWord: (n) => `错 ${n} 题`,
        tabAlerts: (n) => `⚠️ 记录了 ${n} 次切屏提醒`,
        radarTitle: (sub, isRadar) => `${sub} KSSR ${isRadar ? "能力诊断雷达图" : "单元掌握度"}`,
        radarSub: (n) => `共评估 ${n} 个 KSSR 单元`,
        zeroMistakes: '🎉 太棒了！本次测验全部答对（0 错题）。点击“全部题目”可查看每题解析。',
        noDetails: "本次提交暂无逐题记录。",
        qLabel: (n) => `第 ${n} 题`,
        badgeCorrect: "✓ 答对",
        badgeWrong: "✕ 答错",
        yourAns: "你的答案",
        correctAns: "正确答案",
        stdSol: "标准解析：",
        aiBtn: "🤖 AI 错因解析：为什么我会选错？（中文讲解）",
        aiBtnToggle: "✨ 收起 / 展开 AI 错因解析",
        aiLoading: "⏳ AI 正在用中文分析你的错因...",
        aiAnalyzingText: (ans) => `🔍 正在分析你为什么选了 "${ans}"...`,
        remReasonTitle: "🧠 你为什么可能会选这个答案（AI 错因诊断）",
        remFixTitle: "✅ 正确解题步骤",
        remTipLabel: "💡 避坑小技巧：",
        settingsTitle: "⚙️ 系统设置",
        settingsSub: "仅切换界面与 AI 错因讲解语言 — KSSR 考试原题保持英文 (DLP)。",
        settingLangTitle: "🌐 语言选择",
        settingLangDesc: "翻译菜单、按钮和 AI 讲解（原题目与选项保持 DLP 英文）",
        settingThemeTitle: "🎨 外观主题",
        settingThemeDesc: "选择浅色、深色或跟随电脑/手机系统",
        themeLight: "☀️ 浅色",
        themeDark: "🌙 深色",
        themeSystem: "💻 跟随系统",
        saveSettingsBtn: "完成",
        noTopicsYet: "暂无单元掌握度记录。"
    }
};

function t() {
    return REPORT_I18N[studentSettings.lang] || REPORT_I18N.en;
}

// 兼容后端 api/ai_remedial.php 的语言参数（后端识别 en / zh / ms）
function getApiLanguageCode() {
    if (studentSettings.lang === "bm") return "ms";
    if (studentSettings.lang === "zh") return "zh";
    return "en";
}

function isDarkThemeActive() {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return studentSettings.theme === "dark" || (studentSettings.theme === "system" && prefersDark);
}

let currentReport = null;
let reportChartInstance = null;
let currentFilter = "mistakes"; // "mistakes" | "all"
const remedialCache = new Map(); // key: `${idx}_${lang}`

// DOM 引用
const sidebarStudentNameEl = document.getElementById("sidebar-student-name");
const logoutBtn = document.getElementById("logout-btn");
const reportTitleEl = document.getElementById("report-title");
const reportSubtitleEl = document.getElementById("report-subtitle");
const cardStudentNameEl = document.getElementById("card-student-name");
const accuracyRingEl = document.getElementById("accuracy-ring");
const accuracyPctEl = document.getElementById("accuracy-pct");
const scoreFractionEl = document.getElementById("score-fraction");
const submittedTimeTextEl = document.getElementById("submitted-time-text");

const chartTitleEl = document.getElementById("chart-title");
const chartSubtitleEl = document.getElementById("chart-subtitle");
const reportChartCanvasEl = document.getElementById("report-chart");
const topicBarsListEl = document.getElementById("topic-bars-list");
const practiceWeakBtn = document.getElementById("practice-weak-btn");

const pbdCardEl = document.getElementById("pbd-card");
const pbdGradeValEl = document.getElementById("pbd-grade-val");
const pbdRemarkBoxEl = document.getElementById("pbd-remark-box");
const statSubjectEl = document.getElementById("stat-subject");
const statStrongestEl = document.getElementById("stat-strongest");
const statWeakestEl = document.getElementById("stat-weakest");
const statMistakesEl = document.getElementById("stat-mistakes");
const statTabAlertsEl = document.getElementById("stat-tab-alerts");

const filterMistakesBtn = document.getElementById("filter-mistakes-btn");
const filterAllBtn = document.getElementById("filter-all-btn");
const reviewListEl = document.getElementById("review-list");

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// ================= 0. 设置弹窗（与 student.html 实时互通） =================
function applyTheme() {
    document.body.classList.toggle("theme-dark", isDarkThemeActive());
}

window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (studentSettings.theme === "system") {
        applyTheme();
        if (currentReport) renderCompetencyChart(currentReport);
    }
});

function applyLanguageUI() {
    const dict = t();
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        const val = dict[key];
        if (typeof val === "string") el.textContent = val;
    });

    if (currentReport) {
        renderOverview(currentReport);
        renderCompetencyChart(currentReport);
        renderTopicBars(currentReport);
        renderReviewList();
    }
}

function saveAndApplySettings() {
    localStorage.setItem(STUDENT_SETTINGS_KEY, JSON.stringify(studentSettings));
    applyTheme();
    applyLanguageUI();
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

applyTheme();
applyLanguageUI();

// ================= 1. 认证并加载 Firestore 成绩 =================
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    const profile = await DB.getUserProfile(user.uid);
    sidebarStudentNameEl.textContent = profile?.className
        ? `${profile.name} (${profile.className})`
        : (profile?.name || user.email.split("@")[0]);

    await loadReportData(user.uid);
});

logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
    localStorage.removeItem("currentUser");
    window.location.href = "login.html";
});

async function loadReportData(uid) {
    try {
        const params = new URLSearchParams(window.location.search);
        const resultId = params.get("id") || localStorage.getItem("latestResultId");
        let rec = null;

        if (resultId) {
            rec = await DB.getResultById(resultId);
        }

        if (!rec) {
            const allMine = await DB.getStudentResults(uid);
            if (allMine.length > 0) {
                allMine.sort((a, b) => (b.completedAt?.seconds || 0) - (a.completedAt?.seconds || 0));
                rec = allMine[0];
            }
        }

        if (!rec) {
            const cachedRaw = localStorage.getItem("latestResultData");
            if (cachedRaw) rec = JSON.parse(cachedRaw);
        }

        if (!rec) {
            reportSubtitleEl.textContent = "No assessment results found yet.";
            reviewListEl.innerHTML = '<div class="empty-state">Complete an exam or self-practice quiz first to view your diagnostic report!</div>';
            return;
        }

        currentReport = rec;

        const mistakesCount = (rec.reviewLog || []).filter((item) => !item.isCorrect).length;
        if (mistakesCount === 0) {
            currentFilter = "all";
            filterAllBtn.classList.add("active");
            filterMistakesBtn.classList.remove("active");
        }

        applyLanguageUI();
    } catch (err) {
        console.error("Load report failed:", err);
        reportSubtitleEl.textContent = "Failed to load report: " + err.message;
        reviewListEl.innerHTML = `<div class="empty-state">❌ Firestore Error: ${escapeHtml(err.message)}</div>`;
    }
}

// ================= 2. 渲染顶部成绩横幅与老师 PBD 评分 =================
function renderOverview(rec) {
    const pct = Math.round(Number(rec.percentage) || 0);
    const score = rec.score ?? 0;
    const total = rec.totalQuestions ?? (rec.reviewLog?.length || 0);
    const mistakes = Math.max(0, total - score);
    const isPractice = rec.mode === "practice" || rec.pin === "PRACTICE";

    reportTitleEl.textContent = rec.testTitle || "Diagnostic Report";
    reportSubtitleEl.textContent = isPractice
        ? `Self-Practice Diagnostic • ${rec.subject}`
        : `Teacher Assessment (PIN #${rec.pin || "N/A"}) • ${rec.subject}`;

    cardStudentNameEl.textContent = rec.studentName || sidebarStudentNameEl.textContent;
    accuracyPctEl.textContent = `${pct}%`;
    scoreFractionEl.textContent = `${score} / ${total} ${t().correctFrac}`;

    const circumference = 351.86;
    const offset = circumference - (pct / 100) * circumference;
    accuracyRingEl.style.strokeDashoffset = offset;
    accuracyRingEl.style.stroke = pct >= 80 ? "#10b981" : pct >= 60 ? "#f59e0b" : "#ef4444";

    if (rec.completedAt?.seconds) {
        submittedTimeTextEl.textContent = "🕒 " + new Date(rec.completedAt.seconds * 1000).toLocaleString("en-MY", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    if (isPractice) {
        pbdCardEl.className = "pbd-callout practice";
        pbdGradeValEl.textContent = t().practiceNotGraded;
        pbdRemarkBoxEl.style.display = "none";
    } else if (rec.teacherPbd) {
        pbdCardEl.className = "pbd-callout";
        const lbl = PBD_LABELS[rec.teacherPbd] || "";
        pbdGradeValEl.textContent = `✅ ${rec.teacherPbd}${lbl ? " • " + lbl : ""}`;
        if (rec.teacherRemark) {
            pbdRemarkBoxEl.style.display = "block";
            pbdRemarkBoxEl.innerHTML = `💬 <strong>${escapeHtml(rec.gradedBy || "Teacher")}:</strong> ${escapeHtml(rec.teacherRemark)}`;
        } else {
            pbdRemarkBoxEl.style.display = "none";
        }
    } else {
        pbdCardEl.className = "pbd-callout pending";
        pbdGradeValEl.textContent = t().pendingPbd;
        pbdRemarkBoxEl.style.display = "none";
    }

    statSubjectEl.textContent = isPractice ? `📘 ${rec.subject} (Practice)` : `📘 ${rec.subject} • PIN #${rec.pin || "—"}`;
    statMistakesEl.textContent = t().mistakesWord(mistakes);
    statMistakesEl.classList.toggle("zero-mistakes", mistakes === 0);

    if (!isPractice && Number(rec.tabSwitches) > 0) {
        statTabAlertsEl.style.display = "inline-block";
        statTabAlertsEl.textContent = t().tabAlerts(rec.tabSwitches);
    } else {
        statTabAlertsEl.style.display = "none";
    }

    const tagEntries = getSortedTagEntries(rec);
    if (tagEntries.length > 0) {
        const weakest = tagEntries[0];
        const strongest = tagEntries[tagEntries.length - 1];
        statWeakestEl.textContent = `${weakest.tag} (${weakest.pct}%)`;
        statStrongestEl.textContent = `${strongest.tag} (${strongest.pct}%)`;
    }

    // 更新筛选按钮上的数量
    const log = rec.reviewLog || [];
    const wrongCnt = log.filter((item) => !item.isCorrect).length;
    filterMistakesBtn.textContent = t().filterMistakes(wrongCnt);
    filterAllBtn.textContent = t().filterAll(log.length);
}

function getSortedTagEntries(rec) {
    return Object.entries(rec.tagScores || {})
        .filter(([, s]) => (Number(s.total) || 0) > 0)
        .map(([tag, s]) => ({
            tag,
            correct: Number(s.correct) || 0,
            total: Number(s.total) || 0,
            pct: Math.round(((Number(s.correct) || 0) / Number(s.total)) * 100)
        }))
        .sort((a, b) => a.pct - b.pct);
}

// ================= 3. 绘制 KSSR 能力雷达图 & 单元掌握度进度条 =================
const SCIENCE_THEME_MAP_STU = {
    "Scientific Skills": "Inquiry in Science",
    "Humans": "Life Science",
    "Microorganisms": "Life Science",
    "Interaction Among Living Things": "Life Science",
    "Preservation & Conservation": "Life Science",
    "Force": "Physical Science",
    "Speed": "Physical Science",
    "Food Preservation": "Material Science",
    "Waste Material": "Material Science",
    "Eclipses": "Earth & Space",
    "Galaxies": "Earth & Space",
    "Stability & Strength": "Technology & Sustainability",
    "Technology": "Technology & Sustainability"
};

function renderCompetencyChart(rec) {
    const rawEntries = Object.entries(rec.tagScores || {})
        .filter(([, s]) => (Number(s.total) || 0) > 0)
        .map(([tag, s]) => ({
            tag,
            correct: Number(s.correct) || 0,
            total: Number(s.total) || 0,
            pct: Math.round(((Number(s.correct) || 0) / Number(s.total)) * 100)
        }));

    if (reportChartInstance) reportChartInstance.destroy();
    if (rawEntries.length === 0) return;

    let entries = rawEntries;
    let groupedNote = "";

    // 若大考涵盖超过 8 个单元：科学自动聚合为 6 大 KSSR 官方主题，其他科目自动聚焦最弱 6 个单元，避免雷达图重叠
    if (rawEntries.length > 8 && rec.subject === "Science") {
        const themeAgg = {};
        rawEntries.forEach((e) => {
            const th = SCIENCE_THEME_MAP_STU[e.tag] || "Other Science";
            if (!themeAgg[th]) themeAgg[th] = { correct: 0, total: 0 };
            themeAgg[th].correct += e.correct;
            themeAgg[th].total += e.total;
        });
        entries = Object.entries(themeAgg).map(([tag, s]) => ({
            tag,
            correct: s.correct,
            total: s.total,
            pct: Math.round((s.correct / s.total) * 100)
        }));
        groupedNote = ` (6 KSSR Themes from ${rawEntries.length} chapters)`;
    } else if (rawEntries.length > 8) {
        entries = [...rawEntries].sort((a, b) => a.pct - b.pct).slice(0, 6);
        groupedNote = ` (Weakest 6 of ${rawEntries.length} chapters)`;
    }

    const dark = isDarkThemeActive();
    const gridColor = dark ? "rgba(148, 163, 184, 0.22)" : "rgba(148, 163, 184, 0.3)";
    const labelColor = dark ? "#e2e8f0" : "#1e293b";
    const tickColor = dark ? "#94a3b8" : "#64748b";

    const labels = entries.map((e) => (e.tag.length > 20 ? e.tag.slice(0, 18) + "…" : e.tag));
    const values = entries.map((e) => e.pct);
    const useRadar = entries.length >= 3;

    chartTitleEl.textContent = t().radarTitle(rec.subject, useRadar);
    chartSubtitleEl.textContent = t().radarSub(rawEntries.length) + groupedNote;

    reportChartInstance = new Chart(reportChartCanvasEl.getContext("2d"), {
        type: useRadar ? "radar" : "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Accuracy (%)",
                    data: values,
                    backgroundColor: useRadar
                        ? "rgba(99, 102, 241, 0.22)"
                        : values.map((v) => (v < 65 ? "rgba(239,68,68,0.8)" : v >= 80 ? "rgba(16,185,129,0.8)" : "rgba(245,158,11,0.8)")),
                    borderColor: useRadar ? "#6366f1" : "transparent",
                    borderWidth: 2.5,
                    borderRadius: useRadar ? 0 : 10,
                    pointBackgroundColor: values.map((v) => (v < 65 ? "#ef4444" : v >= 80 ? "#10b981" : "#f59e0b")),
                    pointRadius: 5
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: useRadar
                ? {
                      r: {
                          min: 0,
                          max: 100,
                          grid: { color: gridColor },
                          angleLines: { color: gridColor },
                          ticks: { stepSize: 20, backdropColor: "transparent", color: tickColor, font: { size: 10 } },
                          pointLabels: { font: { size: 11, weight: "600" }, color: labelColor }
                      }
                  }
                : {
                      y: { min: 0, max: 100, grid: { color: gridColor }, ticks: { stepSize: 20, color: tickColor } },
                      x: { grid: { display: false }, ticks: { color: labelColor, font: { size: 11, weight: "600" } } }
                  },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${entries[ctx.dataIndex].tag}: ${ctx.raw}% (${entries[ctx.dataIndex].correct}/${entries[ctx.dataIndex].total})`
                    }
                }
            }
        }
    });
}

function renderTopicBars(rec) {
    if (!topicBarsListEl) return;
    const entries = getSortedTagEntries(rec);

    if (entries.length === 0) {
        topicBarsListEl.innerHTML = `<div class="empty-state" style="padding:20px;">${escapeHtml(t().noTopicsYet)}</div>`;
        return;
    }

    topicBarsListEl.innerHTML = entries
        .map((e) => {
            const badgeCls = e.pct >= 80 ? "pct-good" : e.pct < 65 ? "pct-low" : "pct-mid";
            const fillColor = e.pct >= 80 ? "#10b981" : e.pct < 65 ? "#ef4444" : "#f59e0b";
            return `
                <div class="topic-bar-row">
                    <div class="topic-bar-head">
                        <span>${e.pct < 65 ? "⚠️ " : ""}${escapeHtml(e.tag)}</span>
                        <span class="topic-pct-badge ${badgeCls}">${e.pct}% (${e.correct}/${e.total})</span>
                    </div>
                    <div class="topic-bar-track">
                        <div class="topic-bar-fill" style="width:${e.pct}%; background:${fillColor};"></div>
                    </div>
                </div>
            `;
        })
        .join("");
}

// 一键去自测练习页（自动打包本次 < 65% 的薄弱单元；若全达标则带入相对最低的 2 个单元）
practiceWeakBtn?.addEventListener("click", () => {
    if (currentReport) {
        const entries = getSortedTagEntries(currentReport);
        let targetTags = entries.filter((e) => e.pct < 65).map((e) => e.tag);

        if (targetTags.length === 0 && entries.length > 0) {
            targetTags = entries.slice(0, Math.min(2, entries.length)).map((e) => e.tag);
        }

        if (targetTags.length > 0) {
            // 若原考卷是数理混合卷，按最弱单元归属自动识别科目
            let inferredSubject = currentReport.subject;
            if (inferredSubject !== "Mathematics" && inferredSubject !== "Science") {
                inferredSubject = SCIENCE_THEME_MAP_STU[targetTags[0]] ? "Science" : "Mathematics";
            }

            sessionStorage.setItem(
                "edusphere_weak_practice",
                JSON.stringify({
                    subject: inferredSubject,
                    tags: targetTags,
                    sourceTitle: currentReport.testTitle || ""
                })
            );
        }
    }
    window.location.href = "student.html?tab=practice";
});

// ================= 4. 逐题复盘列表 & 多语言 AI Remedial =================
filterMistakesBtn.addEventListener("click", () => {
    currentFilter = "mistakes";
    filterMistakesBtn.classList.add("active");
    filterAllBtn.classList.remove("active");
    renderReviewList();
});

filterAllBtn.addEventListener("click", () => {
    currentFilter = "all";
    filterAllBtn.classList.add("active");
    filterMistakesBtn.classList.remove("active");
    renderReviewList();
});

function renderReviewList() {
    const log = currentReport?.reviewLog || [];
    if (log.length === 0) {
        reviewListEl.innerHTML = `<div class="empty-state">${escapeHtml(t().noDetails)}</div>`;
        return;
    }

    const itemsWithIdx = log.map((item, idx) => ({ item, idx }));
    const visible = currentFilter === "mistakes"
        ? itemsWithIdx.filter(({ item }) => !item.isCorrect)
        : itemsWithIdx;

    if (visible.length === 0) {
        reviewListEl.innerHTML = `<div class="empty-state" style="color:#10b981; font-weight:600;">${escapeHtml(t().zeroMistakes)}</div>`;
        return;
    }

    reviewListEl.innerHTML = visible
        .map(({ item, idx }) => {
            const isCorrect = Boolean(item.isCorrect);
            const cacheKey = `${idx}_${studentSettings.lang}`;
            const cachedRem = remedialCache.get(cacheKey);
            const remedialHtml = cachedRem ? buildRemedialContentHtml(cachedRem) : "";

            return `
                <div class="review-item ${isCorrect ? "correct" : "wrong"}">
                    <div class="item-top">
                        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                            <span class="q-num-title">${escapeHtml(t().qLabel(idx + 1))}</span>
                            <span class="pill pill-tag">${escapeHtml(item.tag || "KSSR")}</span>
                            ${item.difficulty ? `<span class="pill pill-diff">${escapeHtml(item.difficulty)}</span>` : ""}
                        </div>
                        <span class="pill ${isCorrect ? "pill-ok" : "pill-err"}">
                            ${isCorrect ? t().badgeCorrect : t().badgeWrong}
                        </span>
                    </div>

                    <div class="q-stem">${escapeHtml(item.questionText || item.question || "")}</div>

                    <div class="ans-compare">
                        <div class="ans-box ${isCorrect ? "student-right" : "student-wrong"}">
                            <div class="ans-box-label">${escapeHtml(t().yourAns)}</div>
                            <div class="ans-box-val">${escapeHtml(item.studentAnswer || "Unanswered")}</div>
                        </div>
                        <div class="ans-box correct-ref">
                            <div class="ans-box-label">${escapeHtml(t().correctAns)}</div>
                            <div class="ans-box-val">${escapeHtml(item.correctAnswer || "")}</div>
                        </div>
                    </div>

                    ${item.explanation ? `<div class="base-exp">📘 <strong>${escapeHtml(t().stdSol)}</strong> ${escapeHtml(item.explanation)}</div>` : ""}

                    ${
                        !isCorrect
                            ? `
                        <button type="button" class="ai-remedial-btn" data-remedial-idx="${idx}">
                            ${cachedRem ? t().aiBtnToggle : t().aiBtn}
                        </button>
                        <div class="remedial-panel ${cachedRem ? "show" : ""}" id="remedial-panel-${idx}">
                            ${remedialHtml}
                        </div>
                    `
                            : ""
                    }
                </div>
            `;
        })
        .join("");
}

function buildRemedialContentHtml(rem) {
    const stepsHtml = (rem.stepByStepFix || [])
        .map((s) => `<li>${escapeHtml(s)}</li>`)
        .join("");

    return `
        <div class="rem-title">${escapeHtml(t().remReasonTitle)}</div>
        <div class="rem-text">${escapeHtml(rem.likelyReason)}</div>

        <div class="rem-title">${escapeHtml(t().remFixTitle)}</div>
        <ol class="rem-steps">${stepsHtml}</ol>

        <div class="rem-tip">${escapeHtml(t().remTipLabel)} ${escapeHtml(rem.quickTip)}</div>
    `;
}

// 点击错题旁的 AI Remedial 按钮，按当前语言实时调用后端 AI 诊断
reviewListEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-remedial-idx]");
    if (!btn) return;

    const idx = parseInt(btn.dataset.remedialIdx, 10);
    const panel = document.getElementById(`remedial-panel-${idx}`);
    const item = currentReport?.reviewLog?.[idx];
    if (!item || !panel) return;

    const cacheKey = `${idx}_${studentSettings.lang}`;
    if (remedialCache.has(cacheKey)) {
        panel.classList.toggle("show");
        return;
    }

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = t().aiLoading;
    panel.classList.add("show");
    panel.innerHTML = `<div style="font-size:0.86rem; color:#6366f1; font-weight:600;">${escapeHtml(t().aiAnalyzingText(item.studentAnswer))}</div>`;

    try {
        const res = await fetch("../api/ai_remedial.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                subject: item.subject || currentReport.subject || "Mathematics",
                tag: item.tag || "KSSR Standard 6",
                questionText: item.questionText || item.question || "",
                options: item.options || [],
                studentAnswer: item.studentAnswer || "Unanswered",
                correctAnswer: item.correctAnswer || "",
                explanation: item.explanation || "",
                language: getApiLanguageCode()
            })
        });

        const rawText = await res.text();
        let data;
        try {
            data = JSON.parse(rawText);
        } catch {
            throw new Error(`Server returned non-JSON (HTTP ${res.status}): ${rawText.slice(0, 180)}`);
        }

        if (!res.ok || !data.success) {
            throw new Error(data.error || `AI Remedial failed (HTTP ${res.status})`);
        }

        remedialCache.set(cacheKey, data.remedial);
        panel.innerHTML = buildRemedialContentHtml(data.remedial);
        btn.textContent = t().aiBtnToggle;
    } catch (err) {
        console.error("AI Remedial Error:", err);
        panel.innerHTML = `<div style="color:#dc2626; font-size:0.85rem; font-weight:600;">❌ ${escapeHtml(err.message)}</div>`;
        btn.textContent = originalText;
    } finally {
        btn.disabled = false;
    }
});