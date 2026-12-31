// === js/teacher.js (完整定稿版：三源混合组卷 + 多选标签 + 一键去重 + 批量导入 + Protected FIFO + 真·双AI + 自创打标 + 班级/个人雷达图 & 老师 PBD 评分) ===
import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { DB } from "./db.js";

// 马来西亚 KSSR 六年级官方标签体系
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

const ALL_KSSR_TOPIC_TAGS = new Set([...KSSR_TAGS.Mathematics, ...KSSR_TAGS.Science]);

// 马来西亚 KSSR 六年级科学 6 大官方主题（DSKP Themes）映射表
const SCIENCE_THEME_MAP = {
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

const SCIENCE_THEME_ORDER = [
    "Inquiry in Science",
    "Life Science",
    "Physical Science",
    "Material Science",
    "Earth & Space",
    "Technology & Sustainability"
];

let analyticsViewMode = "overview";      // "overview" | "heatmap"
let evalRadarMode = "weakest6";          // "themes" | "weakest6" | "all"
let currentClassThemeAvg = {};           // 当前筛选条件下的全班 Science 6 大主题平均分
let activeEvalRecord = null;             // 当前弹窗正在查看的学生成绩对象

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard", "KBAT"];
let currentClassDiffAvg = {}; // 当前筛选条件下的全班各难度平均分（供单单元测验对比）

function computeDifficultyStats(records) {
    const agg = {};
    DIFFICULTY_ORDER.forEach((d) => (agg[d] = { correct: 0, total: 0 }));
    records.forEach((r) => {
        (r.reviewLog || []).forEach((item) => {
            const d = DIFFICULTY_ORDER.includes(item.difficulty) ? item.difficulty : "Medium";
            agg[d].total++;
            if (item.isCorrect) agg[d].correct++;
        });
    });
    return DIFFICULTY_ORDER
        .filter((d) => agg[d].total > 0)
        .map((d) => ({
            tag: d,
            correct: agg[d].correct,
            total: agg[d].total,
            pct: Math.round((agg[d].correct / agg[d].total) * 100)
        }));
}

// 全局状态
let currentUserProfile = null;
let allQuestionsCache = [];
let filteredApprovedCache = [];
let allAssessmentsCache = [];
let allResultsCache = [];
let tagQuotaLimit = 2000;

let radarChartInstance = null;
let studentRadarChartInstance = null;
let radarViewMode = "weakest5";          // "weakest5" | "all"
let currentClassAvgByTag = {};           // 当前筛选条件下的全班各标签平均分（供个人弹窗虚线对比）
let activeEvalResultId = null;           // 当前正在评分的学生成绩文档 ID
let selectedEvalTp = "";                 // 老师在弹窗中选中的 TP 1 - TP 6

let selectedCartIds = new Set();
let selectedAiReviewIds = new Set();
let uncheckedAiReviewIds = new Set();
let selectedManualTags = new Set();
let selectedAiGenTags = new Set();
let selectedAutoPickTags = new Set();

// DOM 引用
const teacherNameEl = document.getElementById("teacher-name");
const logoutBtn = document.getElementById("logout-btn");
const navItems = document.querySelectorAll(".nav-item[data-view]");
const viewSections = document.querySelectorAll(".view-section");
const pendingBadgeEl = document.getElementById("pending-badge");

// 视图 1：题库、配额、三源配比抽卷与组卷
const filterSubjectEl = document.getElementById("filter-subject");
const filterTagEl = document.getElementById("filter-tag");
const filterSourceEl = document.getElementById("filter-source");
const filterSearchEl = document.getElementById("filter-search");
const dedupeBankBtn = document.getElementById("dedupe-bank-btn");
const seedSampleBtn = document.getElementById("seed-sample-btn");
const bankCountEl = document.getElementById("bank-count");
const bankListEl = document.getElementById("bank-list");

const quotaDisplayValEl = document.getElementById("quota-display-val");
const quotaLimitInputEl = document.getElementById("quota-limit-input");
const saveQuotaBtn = document.getElementById("save-quota-btn");
const runFifoNowBtn = document.getElementById("run-fifo-now-btn");

const cartCountEl = document.getElementById("cart-count");
const clearCartBtn = document.getElementById("clear-cart-btn");
const autopickTagChipsEl = document.getElementById("autopick-tag-chips");
const autopickSysEl = document.getElementById("autopick-sys");
const autopickCustomEl = document.getElementById("autopick-custom");
const autopickAiEl = document.getElementById("autopick-ai");
const autopickAvailHintEl = document.getElementById("autopick-avail-hint");
const autopickBtn = document.getElementById("autopick-btn");
const cartMixSummaryEl = document.getElementById("cart-mix-summary");
const cartListEl = document.getElementById("cart-list");
const testTitleInput = document.getElementById("test-title-input");
const bankTimeLimitEl = document.getElementById("bank-time-limit");
const bankAntiCheatEl = document.getElementById("bank-anti-cheat");
const generateBankTestBtn = document.getElementById("generate-bank-test-btn");
const publishedTestsListEl = document.getElementById("published-tests-list");

// 批量导入弹窗 DOM
const openImportBtn = document.getElementById("open-import-btn");
const importModal = document.getElementById("import-modal");
const closeImportModalBtn = document.getElementById("close-import-modal-btn");
const dlCsvTemplateBtn = document.getElementById("dl-csv-template-btn");
const dlJsonTemplateBtn = document.getElementById("dl-json-template-btn");
const importSourceSelect = document.getElementById("import-source-select");
const importFileInput = document.getElementById("import-file-input");
const importJsonPaste = document.getElementById("import-json-paste");
const importProgressTrack = document.getElementById("import-progress-track");
const importProgressFill = document.getElementById("import-progress-fill");
const importStatusText = document.getElementById("import-status-text");
const startImportBtn = document.getElementById("start-import-btn");

// 视图 2：双 AI 生成与审核
const aiSubjectEl = document.getElementById("ai-subject");
const aiGradeEl = document.getElementById("ai-grade");
const aiTagChipsEl = document.getElementById("ai-tag-chips");
const aiCountEl = document.getElementById("ai-count");
const aiDifficultyEl = document.getElementById("ai-difficulty");
const aiGenForm = document.getElementById("ai-gen-form");
const aiGenBtn = document.getElementById("ai-gen-btn");
const pendingCountEl = document.getElementById("pending-count");
const reviewListEl = document.getElementById("review-list");
const aiSelectedCountEl = document.getElementById("ai-selected-count");
const aiTestTitleEl = document.getElementById("ai-test-title");
const aiTimeLimitEl = document.getElementById("ai-time-limit");
const aiAntiCheatEl = document.getElementById("ai-anti-cheat");
const approveAddCartBtn = document.getElementById("approve-add-cart-btn");
const approveAndPublishBtn = document.getElementById("approve-and-publish-btn");
const approveOnlyBtn = document.getElementById("approve-only-btn");

// 视图 3：自创题目
const qSubjectEl = document.getElementById("q-subject");
const manualTagChipsEl = document.getElementById("manual-tag-chips");
const createForm = document.getElementById("create-q-form");
const saveQBtn = document.getElementById("save-q-btn");

// 视图 4：班级诊断分析
const analyticsClassFilterEl = document.getElementById("analytics-class-filter");
const analyticsSubjectFilterEl = document.getElementById("analytics-subject-filter");
const analyticsTestFilterEl = document.getElementById("analytics-test-filter");
const seedDemoResultsBtn = document.getElementById("seed-demo-results-btn");
const clearDemoResultsBtn = document.getElementById("clear-demo-results-btn");
const kpiSubmissionsEl = document.getElementById("kpi-submissions");
const kpiGradedProgressEl = document.getElementById("kpi-graded-progress");
const kpiAvgScoreEl = document.getElementById("kpi-avg-score");
const kpiAvgPbdEl = document.getElementById("kpi-avg-pbd");
const kpiWeakestTagEl = document.getElementById("kpi-weakest-tag");
const kpiWeakestPctEl = document.getElementById("kpi-weakest-pct");
const kpiStrongestTagEl = document.getElementById("kpi-strongest-tag");
const kpiStrongestPctEl = document.getElementById("kpi-strongest-pct");
const radarModeWeak5Btn = document.getElementById("radar-mode-weak5");
const radarModeAllBtn = document.getElementById("radar-mode-all");
const radarModeHintEl = document.getElementById("radar-mode-hint");
const radarCanvasEl = document.getElementById("class-radar-chart");
const radarEmptyMsgEl = document.getElementById("radar-empty-msg");
const tagMasteryListEl = document.getElementById("tag-mastery-list");
const tableCountPillEl = document.getElementById("table-count-pill");
const studentResultsTbodyEl = document.getElementById("student-results-tbody");

// 学生个人诊断 & PBD 评分弹窗 DOM
const studentEvalModal = document.getElementById("student-eval-modal");
const closeEvalModalBtn = document.getElementById("close-eval-modal-btn");
const evalStudentNameEl = document.getElementById("eval-student-name");
const evalTestMetaEl = document.getElementById("eval-test-meta");
const evalScoreBadgeEl = document.getElementById("eval-score-badge");
const studentRadarCanvasEl = document.getElementById("student-radar-chart");
const evalTagListEl = document.getElementById("eval-tag-list");
const evalRefPbdEl = document.getElementById("eval-ref-pbd");
const evalTpSelectorEl = document.getElementById("eval-tp-selector");
const evalTeacherRemarkEl = document.getElementById("eval-teacher-remark");
const savePbdGradeBtn = document.getElementById("save-pbd-grade-btn");

// PIN 弹窗
const pinModal = document.getElementById("pin-modal");
const modalTestTitleEl = document.getElementById("modal-test-title");
const modalPinCodeEl = document.getElementById("modal-pin-code");
const copyPinBtn = document.getElementById("copy-pin-btn");
const closePinModalBtn = document.getElementById("close-pin-modal-btn");

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

function generateSixDigitPin() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function getQuestionSource(q) {
    return q.source || (q.aiVerification ? "Dual-AI" : "Teacher Custom");
}

// 获取当前 Test Paper 锁定的科目（只要篮里有题就自动锁定该科目，清空归零自动解锁）
function getLockedCartSubject() {
    for (const id of selectedCartIds) {
        const q = allQuestionsCache.find((item) => item.id === id);
        if (q && q.subject) return q.subject;
    }
    return null;
}

// 同步更新右上角 Test Paper 按钮文字 & 跨科提醒条
function updateSubjectLockUI() {
    const lockedSub = getLockedCartSubject();
    const paperLabelEl = document.getElementById("paper-cart-label");
    if (paperLabelEl) {
        paperLabelEl.textContent = lockedSub ? `📝 ${lockedSub} Paper` : "📝 Test Paper";
    }

    const lockBannerEl = document.getElementById("subject-lock-banner");
    if (!lockBannerEl) return;

    const viewingSub = filterSubjectEl?.value || "Mathematics";
    if (lockedSub && lockedSub !== viewingSub) {
        lockBannerEl.style.display = "flex";
        lockBannerEl.innerHTML = `
            <div class="lock-banner-text">
                🔒 <strong>Test Paper locked to ${escapeHtml(lockedSub)} (${selectedCartIds.size} Qs):</strong>
                ${escapeHtml(viewingSub)} questions are locked to prevent mixing subjects in one paper.
            </div>
            <div class="lock-banner-actions">
                <button type="button" class="btn-sm btn-add-q" data-lock-action="switch-back">↩️ Back to ${escapeHtml(lockedSub)}</button>
                <button type="button" class="btn-sm btn-danger" data-lock-action="clear-paper">🗑️ Clear ${escapeHtml(lockedSub)} Paper</button>
            </div>
        `;
    } else {
        lockBannerEl.style.display = "none";
        lockBannerEl.innerHTML = "";
    }
}

document.getElementById("subject-lock-banner")?.addEventListener("click", (e) => {
    const act = e.target.dataset.lockAction;
    if (!act) return;
    const lockedSub = getLockedCartSubject();
    if (act === "switch-back" && lockedSub) {
        filterSubjectEl.value = lockedSub;
        selectedAutoPickTags.clear();
        populateFilterTags();
        applyBankFilter();
    } else if (act === "clear-paper") {
        if (!confirm(`Clear all ${selectedCartIds.size} ${lockedSub || ""} question(s) from your Test Paper to start a new ${filterSubjectEl.value} paper?`)) return;
        selectedCartIds.clear();
        applyBankFilter();
        renderCart();
    }
});

async function copyTextToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const tmp = document.createElement("textarea");
        tmp.value = text;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        document.body.removeChild(tmp);
        return true;
    }
}

function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function showPinModal(title, pin) {
    modalTestTitleEl.textContent = title;
    modalPinCodeEl.textContent = pin;
    copyPinBtn.textContent = "📋 Copy PIN";
    pinModal.classList.add("show");
}

copyPinBtn.addEventListener("click", async () => {
    await copyTextToClipboard(modalPinCodeEl.textContent);
    copyPinBtn.textContent = "✅ PIN Copied!";
    setTimeout(() => (copyPinBtn.textContent = "📋 Copy PIN"), 1800);
});

closePinModalBtn.addEventListener("click", () => {
    pinModal.classList.remove("show");
});

function switchActiveView(viewId) {
    navItems.forEach((b) => b.classList.toggle("active", b.dataset.view === viewId));
    viewSections.forEach((s) => s.classList.toggle("active", s.id === viewId));
    syncWorkflowBar(viewId);
    if (viewId === "view-analytics") {
        renderClassAnalytics();
    }
}

function getProtectedQuestionIdSet(extraProtectedIds = []) {
    const protectedSet = new Set(extraProtectedIds);
    allAssessmentsCache.forEach((assessment) => {
        (assessment.questionIds || []).forEach((id) => protectedSet.add(id));
    });
    return protectedSet;
}

function extractKssrTopicTags(questions) {
    const found = new Set();
    questions.forEach((q) => {
        (q.tags || []).forEach((t) => {
            if (ALL_KSSR_TOPIC_TAGS.has(t)) found.add(t);
        });
    });
    return Array.from(found);
}

// 系统参考 PBD 等级（仅供参考，最终由老师在弹窗中手动确认）
function getSuggestedPbd(pct) {
    if (pct >= 90) return { tp: "TP 6", label: "Exemplary" };
    if (pct >= 80) return { tp: "TP 5", label: "Proficient" };
    if (pct >= 65) return { tp: "TP 4", label: "Satisfactory" };
    if (pct >= 50) return { tp: "TP 3", label: "Moderate" };
    if (pct >= 35) return { tp: "TP 2", label: "Developing" };
    return { tp: "TP 1", label: "Needs Support" };
}

function getPbdLabel(tp) {
    const map = {
        "TP 6": "Exemplary",
        "TP 5": "Proficient",
        "TP 4": "Satisfactory",
        "TP 3": "Moderate",
        "TP 2": "Developing",
        "TP 1": "Needs Support"
    };
    return map[tp] || "";
}

// ================= 1. 登录认证与初始化 =================
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }
    const [profile, savedLimit] = await Promise.all([
        DB.getUserProfile(user.uid),
        DB.getTagQuotaLimit()
    ]);

    if (profile && profile.role && profile.role.toLowerCase() !== "teacher") {
        window.location.href = "student.html";
        return;
    }

    currentUserProfile = profile || { uid: user.uid, name: user.email, role: "teacher" };
    teacherNameEl.textContent = currentUserProfile.name || "Teacher";

    tagQuotaLimit = savedLimit;
    quotaDisplayValEl.textContent = tagQuotaLimit;
    quotaLimitInputEl.value = tagQuotaLimit;

    renderManualTagChips();
    renderAiGenTagChips();
    await refreshCloudData();
});

logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
    localStorage.removeItem("currentUser");
    window.location.href = "login.html";
});

navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchActiveView(btn.dataset.view));
});

async function refreshCloudData() {
    try {
        const [qList, aList, rList] = await Promise.all([
            DB.getAllQuestions(),
            DB.getAllAssessments(),
            DB.getAllResults()
        ]);
        qList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        aList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        rList.sort((a, b) => (b.completedAt?.seconds || 0) - (a.completedAt?.seconds || 0));

        allQuestionsCache = qList;
        allAssessmentsCache = aList;
        // 老师端仅收入正式 PIN 测验成绩，自动过滤学生自主刷题 (Self-Practice) 记录
        allResultsCache = rList.filter((r) => r.mode !== "practice" && r.pin !== "PRACTICE");

        const pendingList = qList.filter((q) => q.status === "pending");
        const validPendingIds = new Set(pendingList.map((q) => q.id));
        for (const id of [...selectedAiReviewIds]) {
            if (!validPendingIds.has(id)) selectedAiReviewIds.delete(id);
        }
        for (const id of [...uncheckedAiReviewIds]) {
            if (!validPendingIds.has(id)) uncheckedAiReviewIds.delete(id);
        }
        pendingList.forEach((q) => {
            if (!uncheckedAiReviewIds.has(q.id)) selectedAiReviewIds.add(q.id);
        });

        populateFilterTags();
        applyBankFilter();
        renderCart();
        renderPublishedTests();
        renderReviewQueue(pendingList);
        populateAnalyticsTestFilter();
        populateAnalyticsClassFilter();

        if (document.getElementById("view-analytics").classList.contains("active")) {
            renderClassAnalytics();
        }
    } catch (err) {
        console.error("Cloud sync error:", err);
        bankListEl.innerHTML = `<div class="empty-bank">❌ Firestore Error: ${escapeHtml(err.message)}</div>`;
    }
}

// ================= 2. 配额管理与 Protected FIFO 清理 =================
saveQuotaBtn.addEventListener("click", async () => {
    const val = parseInt(quotaLimitInputEl.value, 10);
    if (!val || val < 1 || val > 10000) {
        alert("⚠️ Please enter a valid limit between 1 and 10,000.");
        return;
    }
    saveQuotaBtn.disabled = true;
    saveQuotaBtn.textContent = "...";
    try {
        tagQuotaLimit = await DB.saveTagQuotaLimit(val);
        quotaDisplayValEl.textContent = tagQuotaLimit;
        quotaLimitInputEl.value = tagQuotaLimit;
        populateFilterTags();
        alert(`✅ Per-tag FIFO limit saved as ${tagQuotaLimit} questions.\nWhen approved questions exceed ${tagQuotaLimit} in any tag, the oldest idle Dual-AI questions will be automatically pruned.`);
    } catch (err) {
        alert("❌ Failed to save quota: " + err.message);
    } finally {
        saveQuotaBtn.disabled = false;
        saveQuotaBtn.textContent = "Save";
    }
});

runFifoNowBtn.addEventListener("click", async () => {
    runFifoNowBtn.disabled = true;
    runFifoNowBtn.textContent = "⏳...";
    try {
        const protectedSet = getProtectedQuestionIdSet();
        const result = await DB.enforceTagQuota(
            Array.from(ALL_KSSR_TOPIC_TAGS),
            tagQuotaLimit,
            protectedSet
        );
        await refreshCloudData();

        if (result.evictedCount > 0) {
            const lines = result.details
                .map((d) => `• ${d.tag}: removed ${d.removed} oldest Dual-AI Q(s) → now ${d.remaining}/${d.limit}`)
                .join("\n");
            alert(`♻️ Protected FIFO Cleanup Complete!\n${lines}`);
        } else {
            alert(`✅ All KSSR tags are within limit (${tagQuotaLimit} Qs/tag), or remaining items are protected (System Bank / Teacher Custom / Active PIN Tests).`);
        }
    } catch (err) {
        alert("❌ FIFO check failed: " + err.message);
    } finally {
        runFifoNowBtn.disabled = false;
        runFifoNowBtn.textContent = "🧹 Check";
    }
});

// ================= 3. 视图 1：题库筛选、多选标签抽卷、一键去重、PIN 列表 =================
function populateFilterTags() {
    const prevSelected = filterTagEl.value || "ALL";
    const sub = filterSubjectEl.value;
    const tags = KSSR_TAGS[sub] || [];

    const approved = allQuestionsCache.filter((q) => q.status === "approved" && q.subject === sub);
    const countMap = {};
    approved.forEach((q) => {
        (q.tags || []).forEach((t) => {
            countMap[t] = (countMap[t] || 0) + 1;
        });
    });

    filterTagEl.innerHTML =
        `<option value="ALL">All ${escapeHtml(sub)} Tags (${approved.length} Total)</option>` +
        tags
            .map((t) => {
                const cnt = countMap[t] || 0;
                return `<option value="${escapeHtml(t)}">${escapeHtml(t)} (${cnt}/${tagQuotaLimit})</option>`;
            })
            .join("");

    if (prevSelected !== "ALL" && tags.includes(prevSelected)) {
        filterTagEl.value = prevSelected;
    }

    renderAutoPickTagChips();
}

function renderAutoPickTagChips() {
    const sub = filterSubjectEl.value;
    const tags = KSSR_TAGS[sub] || [];
    const validSet = new Set(tags);

    for (const t of [...selectedAutoPickTags]) {
        if (!validSet.has(t)) selectedAutoPickTags.delete(t);
    }

    autopickTagChipsEl.innerHTML = tags
        .map((t) => {
            const isSel = selectedAutoPickTags.has(t) ? "selected" : "";
            return `<span class="tag-chip ${isSel}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`;
        })
        .join("");
}

autopickTagChipsEl.addEventListener("click", (e) => {
    if (!e.target.classList.contains("tag-chip")) return;
    const tag = e.target.dataset.tag;
    if (selectedAutoPickTags.has(tag)) {
        selectedAutoPickTags.delete(tag);
        e.target.classList.remove("selected");
    } else {
        selectedAutoPickTags.add(tag);
        e.target.classList.add("selected");
    }
    updateAutoPickAvailability();
});

filterSubjectEl.addEventListener("change", () => {
    selectedAutoPickTags.clear();
    populateFilterTags();
    applyBankFilter();
});
filterTagEl.addEventListener("change", applyBankFilter);
filterSourceEl.addEventListener("change", applyBankFilter);
filterSearchEl.addEventListener("input", applyBankFilter);

function getAutoPickPool() {
    const sub = filterSubjectEl.value;
    const chosenTags = Array.from(selectedAutoPickTags);
    return allQuestionsCache.filter((q) => {
        if (q.status !== "approved" || q.subject !== sub) return false;
        if (selectedCartIds.has(q.id)) return false;
        if (chosenTags.length > 0 && !(q.tags || []).some((t) => chosenTags.includes(t))) return false;
        return true;
    });
}

function updateAutoPickAvailability() {
    const unselected = getAutoPickPool();
    let sys = 0, custom = 0, ai = 0;
    unselected.forEach((q) => {
        const src = getQuestionSource(q);
        if (src === "System Bank") sys++;
        else if (src === "Dual-AI") ai++;
        else custom++;
    });
    if (autopickAvailHintEl) {
        const lockedSub = getLockedCartSubject();
        const currentSub = filterSubjectEl.value;
        const lockNote = lockedSub && lockedSub !== currentSub ? ` • 🔒 Paper locked to ${lockedSub}` : "";
        autopickAvailHintEl.textContent = `${currentSub} — Avail: ${sys} Sys | ${custom} Custom | ${ai} AI${lockNote}`;
    }
}

function applyBankFilter() {
    const sub = filterSubjectEl.value;
    const tag = filterTagEl.value;
    const src = filterSourceEl.value;
    const keyword = filterSearchEl.value.trim().toLowerCase();

    let list = allQuestionsCache.filter((q) => q.status === "approved" && q.subject === sub);

    if (tag !== "ALL") list = list.filter((q) => (q.tags || []).includes(tag));
    if (src !== "ALL") {
        list = list.filter((q) => getQuestionSource(q) === src);
    }
    if (keyword) {
        list = list.filter((q) => (q.questionText || "").toLowerCase().includes(keyword));
    }

    filteredApprovedCache = list;
    updateAutoPickAvailability();
    updateSubjectLockUI();
    renderApprovedBank(list);
}

function renderApprovedBank(questions) {
    bankCountEl.textContent = `${questions.length} Qs`;
    if (questions.length === 0) {
        bankListEl.innerHTML = '<div class="empty-bank">No approved questions match these filters. Use "📥 Bulk Import" or "⚡ Load 8 Sample Qs"!</div>';
        return;
    }

    const activeTestQuestionIds = getProtectedQuestionIdSet();
    const lockedSubject = getLockedCartSubject();

    bankListEl.innerHTML = questions
        .map((q) => {
            const inCart = selectedCartIds.has(q.id);
            const isLocked = activeTestQuestionIds.has(q.id);
            const sourceLabel = getQuestionSource(q);
            const isSubjectBlocked = !inCart && lockedSubject && q.subject !== lockedSubject;
            const addBtnCls = inCart ? "in-cart" : (isSubjectBlocked ? "subject-locked" : "");
            const addBtnLabel = inCart ? "✓ Added" : (isSubjectBlocked ? `🔒 ${escapeHtml(lockedSubject)} Only` : "+ Add to Test");

            const tagBadges = (q.tags || [])
                .filter((t) => !["Standard 6", "Mathematics", "Science"].includes(t))
                .map((t) => {
                    let cls = "q-tag";
                    if (t === "Mathematics" || t === "Science") cls += " tag-sub";
                    else if (t === "Standard 6") cls += " tag-std";
                    else if (["Easy", "Medium", "Hard", "KBAT"].includes(t)) cls += " tag-diff";
                    else if (t === "Teacher Custom") cls += " tag-custom";
                    return `<span class="${cls}">${escapeHtml(t)}</span>`;
                })
                .join("");

            let sourceBadge = "";
            if (sourceLabel === "Dual-AI") {
                sourceBadge = `<span class="q-tag tag-ai">✓ Dual-AI Verified</span>`;
            } else if (sourceLabel === "System Bank") {
                sourceBadge = `<span class="q-tag tag-system">🏛️ System Bank</span>`;
            } else if (sourceLabel === "Teacher Custom" && !(q.tags || []).includes("Teacher Custom")) {
                sourceBadge = `<span class="q-tag tag-custom">👩‍🏫 Teacher Custom</span>`;
            }

            const lockedBadge = isLocked
                ? `<span class="q-tag tag-locked" title="Referenced by an active Test PIN (Protected from FIFO cleanup)">🔒 In Active Test</span>`
                : "";

            const optsHtml = (q.options || [])
                .map((opt, idx) => {
                    const letter = ["A", "B", "C", "D"][idx];
                    const isCorrect = idx === q.correctIndex;
                    return `<li class="${isCorrect ? "correct-opt" : ""}">${letter}. ${escapeHtml(opt)} ${isCorrect ? "✓" : ""}</li>`;
                })
                .join("");

            return `
                <div class="q-item ${inCart ? "selected-card" : ""}">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                        <div class="q-tags">${tagBadges}${sourceBadge}${lockedBadge}</div>
                        <div style="display:flex; gap:6px; flex-shrink:0;">
                            <button class="btn-sm btn-add-q ${addBtnCls}" data-action="toggle-cart" data-id="${q.id}">
                                ${addBtnLabel}
                            </button>
                            <button class="btn-sm btn-edit" data-action="toggle-bank-edit" data-id="${q.id}">✏️</button>
                            <button class="btn-sm btn-danger" data-action="delete-bank" data-id="${q.id}">🗑️</button>
                        </div>
                    </div>
                    <div class="q-text">${escapeHtml(q.questionText)}</div>
                    <ul class="q-options">${optsHtml}</ul>
                    ${q.explanation ? `<div class="q-explanation">💡 ${escapeHtml(q.explanation)}</div>` : ""}

                    <div class="edit-box" id="bank-edit-box-${q.id}">
                        <div class="form-group">
                            <label class="form-label">Edit Question Text</label>
                            <textarea class="form-control edit-q-text">${escapeHtml(q.questionText)}</textarea>
                        </div>
                        <div class="row-2">
                            <div class="form-group"><label class="form-label">Option A</label><input type="text" class="form-control edit-opt-0" value="${escapeHtml(q.options?.[0] || "")}"></div>
                            <div class="form-group"><label class="form-label">Option B</label><input type="text" class="form-control edit-opt-1" value="${escapeHtml(q.options?.[1] || "")}"></div>
                            <div class="form-group"><label class="form-label">Option C</label><input type="text" class="form-control edit-opt-2" value="${escapeHtml(q.options?.[2] || "")}"></div>
                            <div class="form-group"><label class="form-label">Option D</label><input type="text" class="form-control edit-opt-3" value="${escapeHtml(q.options?.[3] || "")}"></div>
                        </div>
                        <div class="row-2">
                            <div class="form-group">
                                <label class="form-label">Correct Answer</label>
                                <select class="form-control edit-correct">
                                    <option value="0" ${q.correctIndex === 0 ? "selected" : ""}>Option A</option>
                                    <option value="1" ${q.correctIndex === 1 ? "selected" : ""}>Option B</option>
                                    <option value="2" ${q.correctIndex === 2 ? "selected" : ""}>Option C</option>
                                    <option value="3" ${q.correctIndex === 3 ? "selected" : ""}>Option D</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Explanation</label>
                                <input type="text" class="form-control edit-explanation" value="${escapeHtml(q.explanation || "")}">
                            </div>
                        </div>
                        <div style="display:flex; gap:8px;">
                            <button type="button" class="btn-sm btn-add-q in-cart" data-action="save-bank-edit" data-id="${q.id}">💾 Save Changes</button>
                            <button type="button" class="btn-sm btn-outline" data-action="toggle-bank-edit" data-id="${q.id}">Cancel</button>
                        </div>
                    </div>
                </div>
            `;
        })
        .join("");
}

bankListEl.addEventListener("click", async (e) => {
    const action = e.target.dataset.action;
    const id = e.target.dataset.id;
    if (!action || !id) return;

    if (action === "toggle-cart") {
        if (selectedCartIds.has(id)) {
            selectedCartIds.delete(id);
        } else {
            const targetQ = allQuestionsCache.find((item) => item.id === id);
            const lockedSub = getLockedCartSubject();
            if (lockedSub && targetQ && targetQ.subject !== lockedSub) {
                const ok = confirm(
                    `🔒 Subject Lock Protection\n\n` +
                    `Your current Test Paper already has ${selectedCartIds.size} ${lockedSub} question(s).\n` +
                    `Mixing ${targetQ.subject} and ${lockedSub} in one paper is blocked to prevent mistakes.\n\n` +
                    `• Click OK to CLEAR the ${lockedSub} paper and start a new ${targetQ.subject} paper with this question.\n` +
                    `• Click Cancel to keep your ${lockedSub} paper.`
                );
                if (!ok) return;
                selectedCartIds.clear();
            }
            selectedCartIds.add(id);
        }
        applyBankFilter();
        renderCart();
    } else if (action === "toggle-bank-edit") {
        document.getElementById(`bank-edit-box-${id}`)?.classList.toggle("open");
    } else if (action === "save-bank-edit") {
        const box = document.getElementById(`bank-edit-box-${id}`);
        const newText = box.querySelector(".edit-q-text").value.trim();
        const newOpts = [
            box.querySelector(".edit-opt-0").value.trim(),
            box.querySelector(".edit-opt-1").value.trim(),
            box.querySelector(".edit-opt-2").value.trim(),
            box.querySelector(".edit-opt-3").value.trim()
        ];
        const newCorrectIdx = parseInt(box.querySelector(".edit-correct").value, 10);
        const newExp = box.querySelector(".edit-explanation").value.trim();

        e.target.disabled = true;
        e.target.textContent = "Saving...";
        try {
            await DB.updateQuestion(id, {
                questionText: newText,
                options: newOpts,
                correctIndex: newCorrectIdx,
                correctAnswer: newOpts[newCorrectIdx],
                explanation: newExp
            });
            await refreshCloudData();
        } catch (err) {
            alert("❌ Update failed: " + err.message);
        }
    } else if (action === "delete-bank") {
        if (!confirm("Delete this question permanently from Cloud Firestore?")) return;
        selectedCartIds.delete(id);
        await DB.deleteQuestion(id);
        await refreshCloudData();
    }
});

// 方式 B：按所选标签 + System Bank / Teacher Custom / Dual-AI 三源配比一键随机混搭抽卷
autopickBtn.addEventListener("click", () => {
    const reqSys = Math.max(0, parseInt(autopickSysEl.value, 10) || 0);
    const reqCustom = Math.max(0, parseInt(autopickCustomEl.value, 10) || 0);
    const reqAi = Math.max(0, parseInt(autopickAiEl.value, 10) || 0);

    if (reqSys + reqCustom + reqAi === 0) {
        alert("⚠️ Please enter at least 1 question for System, Custom, or Dual-AI.");
        return;
    }

    const unselected = getAutoPickPool();
    const sysPool = shuffleArray(unselected.filter((q) => getQuestionSource(q) === "System Bank"));
    const customPool = shuffleArray(unselected.filter((q) => getQuestionSource(q) === "Teacher Custom"));
    const aiPool = shuffleArray(unselected.filter((q) => getQuestionSource(q) === "Dual-AI"));

    const pickedSys = sysPool.slice(0, reqSys);
    const pickedCustom = customPool.slice(0, reqCustom);
    const pickedAi = aiPool.slice(0, reqAi);

    const totalPicked = [...pickedSys, ...pickedCustom, ...pickedAi];
    if (totalPicked.length === 0) {
        const tagHint = selectedAutoPickTags.size > 0
            ? `\nSelected tags: ${Array.from(selectedAutoPickTags).join(", ")}`
            : "";
        alert(`⚠️ No unselected matching questions found for ${filterSubjectEl.value}.${tagHint}`);
        return;
    }

    // 跨科锁定检查：防止把当前筛选科目的题混进另一科的草稿卷
    const lockedSub = getLockedCartSubject();
    const currentSub = filterSubjectEl.value;
    if (lockedSub && lockedSub !== currentSub) {
        const ok = confirm(
            `🔒 Subject Lock Protection\n\n` +
            `Your current Test Paper is locked to ${lockedSub} (${selectedCartIds.size} Qs), while Auto-Pick is set to ${currentSub}.\n\n` +
            `• Click OK to CLEAR the ${lockedSub} paper and Auto-Pick ${totalPicked.length} ${currentSub} question(s) instead.\n` +
            `• Click Cancel to keep your ${lockedSub} paper.`
        );
        if (!ok) return;
        selectedCartIds.clear();
    }

    totalPicked.forEach((q) => selectedCartIds.add(q.id));
    applyBankFilter();
    renderCart();

    autopickModal?.classList.remove("show");
    openPaperDrawer();

    const shortfalls = [];
    if (pickedSys.length < reqSys) shortfalls.push(`System Bank: ${pickedSys.length}/${reqSys}`);
    if (pickedCustom.length < reqCustom) shortfalls.push(`Teacher Custom: ${pickedCustom.length}/${reqCustom}`);
    if (pickedAi.length < reqAi) shortfalls.push(`Dual-AI: ${pickedAi.length}/${reqAi}`);

    if (shortfalls.length > 0) {
        alert(`🎲 Added ${totalPicked.length} questions to Test Paper.\nPartial match due to available pool:\n• ${shortfalls.join("\n• ")}`);
    }
});

clearCartBtn.addEventListener("click", () => {
    selectedCartIds.clear();
    applyBankFilter();
    renderCart();
});

function renderCart() {
    const chosen = allQuestionsCache.filter((q) => selectedCartIds.has(q.id));
    const lockedSub = getLockedCartSubject();
    updateSubjectLockUI();
    cartCountEl.textContent = `${chosen.length} Selected${lockedSub ? ` • ${lockedSub}` : ""}`;
    clearCartBtn.style.display = chosen.length > 0 ? "inline-block" : "none";
    if (typeof syncBankUxHelpers === "function") syncBankUxHelpers(chosen.length, lockedSub);

    if (chosen.length === 0) {
        cartMixSummaryEl.style.display = "none";
        cartListEl.innerHTML = '<div class="empty-bank" style="padding:36px 16px;">No questions selected yet. Click "+ Add to Test" in the bank or use Auto-Pick above.</div>';
        return;
    }

    let cSys = 0, cCustom = 0, cAi = 0;
    chosen.forEach((q) => {
        const src = getQuestionSource(q);
        if (src === "System Bank") cSys++;
        else if (src === "Dual-AI") cAi++;
        else cCustom++;
    });
    cartMixSummaryEl.style.display = "block";
    cartMixSummaryEl.textContent = `📊 Paper Mix: 🏛️ ${cSys} System  •  👩‍🏫 ${cCustom} Custom  •  🤖 ${cAi} Dual-AI`;

    cartListEl.innerHTML = chosen
        .map((q, idx) => {
            const src = getQuestionSource(q);
            const srcBadge =
                src === "Dual-AI"
                    ? '<span class="q-tag tag-ai">✓ Dual-AI</span>'
                    : src === "System Bank"
                    ? '<span class="q-tag tag-system">🏛️ System</span>'
                    : '<span class="q-tag tag-custom">👩‍🏫 Custom</span>';

            const topicTags = (q.tags || [])
                .filter((t) => !["Standard 6", "Mathematics", "Science", "Teacher Custom"].includes(t))
                .slice(0, 2)
                .map((t) => `<span class="q-tag">${escapeHtml(t)}</span>`)
                .join("");

            const optsHtml = (q.options || [])
                .map((opt, i) => {
                    const letter = ["A", "B", "C", "D"][i];
                    const isCorrect = i === q.correctIndex;
                    return `<li class="${isCorrect ? "correct-opt" : ""}">${letter}. ${escapeHtml(opt)}${isCorrect ? " ✓" : ""}</li>`;
                })
                .join("");

            return `
                <div class="cart-review-card">
                    <div class="cart-review-top">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                            <span class="cart-q-num">Q${idx + 1}</span>
                            ${srcBadge}
                            ${topicTags}
                        </div>
                        <button type="button" class="btn-sm btn-danger" data-remove-cart="${q.id}">✕ Remove</button>
                    </div>
                    <div class="q-text" style="margin-bottom:7px;">${escapeHtml(q.questionText)}</div>
                    <ul class="q-options" style="margin-bottom:6px;">${optsHtml}</ul>
                    ${q.explanation ? `<div class="q-explanation">💡 ${escapeHtml(q.explanation)}</div>` : ""}
                </div>
            `;
        })
        .join("");
}

cartListEl.addEventListener("click", (e) => {
    const id = e.target.dataset.removeCart;
    if (!id) return;
    selectedCartIds.delete(id);
    applyBankFilter();
    renderCart();
});

generateBankTestBtn.addEventListener("click", async () => {
    const chosen = allQuestionsCache.filter((q) => selectedCartIds.has(q.id));
    if (chosen.length === 0) {
        alert("⚠️ Please select at least 1 question from the Question Bank first.");
        return;
    }

    const subjectsInCart = [...new Set(chosen.map((q) => q.subject))];
    if (subjectsInCart.length > 1) {
        alert("⚠️ Your Test Paper contains both Mathematics and Science questions. Please keep only one subject per paper.");
        return;
    }

    const paperSubject = subjectsInCart[0] || "";
    const title = testTitleInput.value.trim() || `Standard 6 ${paperSubject} Diagnostic Test (${chosen.length} Qs)`;
    const timeLimitMinutes = Math.max(0, parseInt(bankTimeLimitEl?.value, 10) || 0);
    const strictAntiCheat = Boolean(bankAntiCheatEl?.checked);

    await publishAssessmentWithPin(title, chosen, generateBankTestBtn, {
        timeLimitMinutes,
        strictAntiCheat
    });
    selectedCartIds.clear();
    testTitleInput.value = "";
    if (bankTimeLimitEl) bankTimeLimitEl.value = "";
    if (bankAntiCheatEl) bankAntiCheatEl.checked = false;
    await refreshCloudData();
});

async function publishAssessmentWithPin(title, questionObjects, triggerBtn, options = {}) {
    const originalText = triggerBtn.textContent;
    triggerBtn.disabled = true;
    triggerBtn.textContent = "Generating Test PIN...";

    try {
        const pin = generateSixDigitPin();
        const subjects = [...new Set(questionObjects.map((q) => q.subject))];
        const allTags = [...new Set(questionObjects.flatMap((q) => q.tags || []))];

        await DB.saveAssessment({
            pin,
            title,
            grade: "Standard 6",
            subject: subjects.length === 1 ? subjects[0] : "Mixed (Math & Science)",
            selectedTags: allTags,
            questionIds: questionObjects.map((q) => q.id),
            questionCount: questionObjects.length,
            timeLimitMinutes: options.timeLimitMinutes || 0,
            strictAntiCheat: Boolean(options.strictAntiCheat),
            createdBy: currentUserProfile?.uid || "teacher",
            teacherName: currentUserProfile?.name || "Teacher"
        });

        showPinModal(title, pin);
    } catch (err) {
        console.error("Publish Test Error:", err);
        alert("❌ Failed to publish test: " + err.message);
    } finally {
        triggerBtn.disabled = false;
        triggerBtn.textContent = originalText;
    }
}

function renderPublishedTests() {
    if (allAssessmentsCache.length === 0) {
        publishedTestsListEl.innerHTML = '<div class="empty-bank" style="padding:18px;">No tests published yet.</div>';
        return;
    }

    publishedTestsListEl.innerHTML = allAssessmentsCache
        .map(
            (a) => `
            <div class="pin-card">
                <div style="min-width:0;">
                    <div style="font-weight:600; font-size:0.86rem; color:#1e1b4b; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(a.title)}</div>
                    <div style="font-size:0.75rem; color:#64748b;">
                        ${escapeHtml(a.subject)} • ${a.questionIds?.length || 0} Qs •
                        ${Number(a.timeLimitMinutes) > 0 ? `⏱️ ${a.timeLimitMinutes}m` : "⏱️ Untimed"}
                        ${a.strictAntiCheat ? " • 🔒 Strict" : ""}
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                    <span class="pin-code-pill">${escapeHtml(a.pin)}</span>
                    <button class="btn-sm btn-outline" data-copy-pin="${escapeHtml(a.pin)}">📋 Copy</button>
                    <button class="btn-sm btn-danger" data-del-test="${a.id}">✕</button>
                </div>
            </div>
        `
        )
        .join("");
}

publishedTestsListEl.addEventListener("click", async (e) => {
    const pin = e.target.dataset.copyPin;
    const delId = e.target.dataset.delTest;

    if (pin) {
        await copyTextToClipboard(pin);
        e.target.textContent = "✅ Copied";
        setTimeout(() => (e.target.textContent = "📋 Copy"), 1500);
    } else if (delId) {
        if (!confirm("Delete this published test PIN?")) return;
        await DB.deleteAssessment(delId);
        await refreshCloudData();
    }
});

// ================= 4. 批量导入题库 (CSV / JSON) & 一键去重 =================
openImportBtn.addEventListener("click", () => {
    importFileInput.value = "";
    importJsonPaste.value = "";
    importStatusText.textContent = "";
    importProgressTrack.style.display = "none";
    importProgressFill.style.width = "0%";
    importModal.classList.add("show");
});

closeImportModalBtn.addEventListener("click", () => {
    importModal.classList.remove("show");
});

dlCsvTemplateBtn.addEventListener("click", () => {
    const csvSample = [
        "subject,tag,difficulty,questionText,optA,optB,optC,optD,correctIndex,explanation",
        'Mathematics,"Money",Medium,"A bicycle costs RM 650. Ali gets a 10% discount. How much does he pay?","RM 585","RM 590","RM 600","RM 640",0,"10% of RM 650 is RM 65. RM 650 - RM 65 = RM 585."',
        'Science,"Eclipses",Easy,"Which phase of the Moon occurs during a lunar eclipse?","New Moon","Full Moon","Crescent Moon","Half Moon",1,"A lunar eclipse only happens during the Full Moon phase."'
    ].join("\n");
    downloadTextFile("EduSphere_KSSR_Template.csv", "\uFEFF" + csvSample, "text/csv;charset=utf-8;");
});

dlJsonTemplateBtn.addEventListener("click", () => {
    const jsonSample = [
        {
            subject: "Mathematics",
            tag: "Money",
            difficulty: "Medium",
            questionText: "A bicycle costs RM 650. Ali gets a 10% discount. How much does he pay?",
            options: ["RM 585", "RM 590", "RM 600", "RM 640"],
            correctIndex: 0,
            explanation: "10% of RM 650 is RM 65. RM 650 - RM 65 = RM 585."
        },
        {
            subject: "Science",
            tag: "Eclipses",
            difficulty: "Easy",
            questionText: "Which phase of the Moon occurs during a lunar eclipse?",
            options: ["New Moon", "Full Moon", "Crescent Moon", "Half Moon"],
            correctIndex: 1,
            explanation: "A lunar eclipse only happens during the Full Moon phase."
        }
    ];
    downloadTextFile("EduSphere_KSSR_Template.json", JSON.stringify(jsonSample, null, 2), "application/json");
});

function parseCsvRows(csvText) {
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    const text = csvText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cell += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ",") {
                row.push(cell.trim());
                cell = "";
            } else if (ch === "\n") {
                row.push(cell.trim());
                if (row.some((c) => c !== "")) rows.push(row);
                row = [];
                cell = "";
            } else {
                cell += ch;
            }
        }
    }
    if (cell.length > 0 || row.length > 0) {
        row.push(cell.trim());
        if (row.some((c) => c !== "")) rows.push(row);
    }
    return rows;
}

function normalizeImportedItems(rawItems, sourceLabel) {
    const validList = [];
    rawItems.forEach((item) => {
        const subject = (item.subject || "").trim() === "Science" ? "Science" : "Mathematics";
        const difficulty = ["Easy", "Medium", "Hard", "KBAT"].includes(item.difficulty) ? item.difficulty : "Medium";
        const questionText = (item.questionText || item.question || "").trim();
        const options = Array.isArray(item.options)
            ? item.options.map((o) => String(o).trim())
            : [item.optA, item.optB, item.optC, item.optD].map((o) => String(o ?? "").trim());

        let correctIndex = parseInt(item.correctIndex, 10);
        if (isNaN(correctIndex)) {
            const letterMap = { A: 0, B: 1, C: 2, D: 3 };
            correctIndex = letterMap[String(item.correctIndex || "").toUpperCase()] ?? 0;
        }
        if (correctIndex < 0 || correctIndex > 3) correctIndex = 0;

        if (!questionText || options.length < 4 || options.slice(0, 4).some((o) => !o)) return;

        const baseTags = ["Standard 6", subject, difficulty];
        if (Array.isArray(item.tags)) {
            item.tags.forEach((t) => t && baseTags.push(String(t).trim()));
        } else if (item.tag) {
            String(item.tag)
                .split("|")
                .forEach((t) => t.trim() && baseTags.push(t.trim()));
        }
        if (sourceLabel === "Teacher Custom") baseTags.push("Teacher Custom");

        const cleanOpts = options.slice(0, 4);
        validList.push({
            subject,
            tags: [...new Set(baseTags)],
            difficulty,
            questionText,
            options: cleanOpts,
            correctIndex,
            correctAnswer: cleanOpts[correctIndex],
            explanation: String(item.explanation || "").trim(),
            status: "approved",
            source: sourceLabel,
            aiVerification: null
        });
    });
    return validList;
}

startImportBtn.addEventListener("click", async () => {
    const file = importFileInput.files?.[0];
    const pasted = importJsonPaste.value.trim();
    const sourceLabel = importSourceSelect.value;

    if (!file && !pasted) {
        alert("⚠️ Please upload a .CSV/.JSON file or paste a JSON array first.");
        return;
    }

    startImportBtn.disabled = true;
    importStatusText.textContent = "Parsing file...";
    importProgressTrack.style.display = "block";
    importProgressFill.style.width = "10%";

    try {
        let rawItems = [];

        if (file) {
            const fileText = await file.text();
            if (file.name.toLowerCase().endsWith(".csv")) {
                const rows = parseCsvRows(fileText);
                if (rows.length < 2) throw new Error("CSV file must include a header row and at least 1 question.");
                const headers = rows[0].map((h) => h.trim());
                for (let r = 1; r < rows.length; r++) {
                    const obj = {};
                    headers.forEach((h, idx) => (obj[h] = rows[r][idx] ?? ""));
                    rawItems.push(obj);
                }
            } else {
                const parsed = JSON.parse(fileText);
                rawItems = Array.isArray(parsed) ? parsed : (parsed.questions || []);
            }
        } else {
            const parsed = JSON.parse(pasted);
            rawItems = Array.isArray(parsed) ? parsed : (parsed.questions || []);
        }

        const readyToSave = normalizeImportedItems(rawItems, sourceLabel);
        if (readyToSave.length === 0) {
            throw new Error("No valid questions found. Please check the template format.");
        }

        importStatusText.textContent = `Uploading ${readyToSave.length} questions to Firebase Firestore...`;
        await DB.batchSaveQuestions(readyToSave, (done, total) => {
            const pct = Math.round((done / total) * 100);
            importProgressFill.style.width = `${pct}%`;
            importStatusText.textContent = `Uploaded ${done} / ${total} questions (${pct}%)...`;
        });

        await refreshCloudData();
        importStatusText.textContent = `✅ Successfully imported ${readyToSave.length} questions!`;
        alert(`✅ Bulk Import Complete! ${readyToSave.length} questions added to your Cloud Question Bank.`);
        importModal.classList.remove("show");
    } catch (err) {
        console.error("Bulk Import Error:", err);
        importStatusText.textContent = "❌ " + err.message;
        alert("❌ Bulk Import Failed:\n" + err.message);
    } finally {
        startImportBtn.disabled = false;
    }
});

// 一键扫描并删除题库中的重复题目（按 科目 + 题干 判重，保留最早入库或已在活跃考卷中的那一份）
dedupeBankBtn.addEventListener("click", async () => {
    const activeProtected = getProtectedQuestionIdSet();
    const seen = new Map();
    const duplicatesToDelete = [];

    const sorted = [...allQuestionsCache].sort(
        (a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0)
    );

    sorted.forEach((q) => {
        const key = `${q.subject}::${(q.questionText || "").trim().toLowerCase()}`;
        if (!seen.has(key)) {
            seen.set(key, q);
        } else {
            const existing = seen.get(key);
            if (activeProtected.has(q.id) && !activeProtected.has(existing.id)) {
                duplicatesToDelete.push(existing);
                seen.set(key, q);
            } else {
                duplicatesToDelete.push(q);
            }
        }
    });

    if (duplicatesToDelete.length === 0) {
        alert("✅ No duplicate questions found in your Cloud Question Bank!");
        return;
    }

    if (!confirm(`Found ${duplicatesToDelete.length} duplicate question(s) in Firestore.\nDelete all duplicates and keep 1 clean copy of each?`)) {
        return;
    }

    dedupeBankBtn.disabled = true;
    dedupeBankBtn.textContent = `⏳ Cleaning ${duplicatesToDelete.length}...`;

    try {
        for (const dup of duplicatesToDelete) {
            selectedCartIds.delete(dup.id);
            await DB.deleteQuestion(dup.id);
        }
        await refreshCloudData();
        alert(`🧹 Successfully removed ${duplicatesToDelete.length} duplicate question(s)!`);
    } catch (err) {
        alert("❌ Cleanup failed: " + err.message);
    } finally {
        dedupeBankBtn.disabled = false;
        dedupeBankBtn.textContent = "🧹 Remove Duplicates";
    }
});

seedSampleBtn.addEventListener("click", async () => {
    if (!confirm("Add 8 verified Standard 6 KSSR sample questions (Math & Science) to your Cloud Question Bank?")) return;
    seedSampleBtn.disabled = true;
    seedSampleBtn.textContent = "⏳ Importing...";

    const samples = [
        {
            subject: "Mathematics",
            tags: ["Standard 6", "Mathematics", "Fractions, Decimals & Percentages", "Medium"],
            difficulty: "Medium",
            questionText: "Convert 2 3/5 into a percentage.",
            options: ["235%", "260%", "230%", "250%"],
            correctIndex: 1,
            explanation: "2 3/5 = 13/5. Multiply by 100%: (13/5) × 100% = 260%."
        },
        {
            subject: "Mathematics",
            tags: ["Standard 6", "Mathematics", "Money", "KBAT"],
            difficulty: "KBAT",
            questionText: "A laptop costs RM 2,400. A store offers a 15% discount. What is the price after discount?",
            options: ["RM 2,040", "RM 2,160", "RM 1,980", "RM 2,250"],
            correctIndex: 0,
            explanation: "Discount = 15% × RM 2,400 = RM 360. Final price = RM 2,400 - RM 360 = RM 2,040."
        },
        {
            subject: "Mathematics",
            tags: ["Standard 6", "Mathematics", "Time", "Medium"],
            difficulty: "Medium",
            questionText: "Kuala Lumpur is 8 hours ahead of London. If it is 10:30 a.m. in London, what time is it in Kuala Lumpur?",
            options: ["2:30 a.m.", "6:30 p.m.", "7:30 p.m.", "5:30 p.m."],
            correctIndex: 1,
            explanation: "10:30 a.m. + 8 hours = 18:30, which is 6:30 p.m."
        },
        {
            subject: "Mathematics",
            tags: ["Standard 6", "Mathematics", "Coordinates, Ratio & Proportion", "Easy"],
            difficulty: "Easy",
            questionText: "The ratio of red marbles to blue marbles is 2 : 5. If there are 10 red marbles, how many blue marbles are there?",
            options: ["15", "20", "25", "30"],
            correctIndex: 2,
            explanation: "2 parts = 10, so 1 part = 5. Blue marbles = 5 × 5 = 25."
        },
        {
            subject: "Science",
            tags: ["Standard 6", "Science", "Eclipses", "Easy"],
            difficulty: "Easy",
            questionText: "Which alignment causes an eclipse of the Sun (Solar Eclipse)?",
            options: ["Sun – Earth – Moon", "Sun – Moon – Earth", "Earth – Sun – Moon", "Moon – Sun – Earth"],
            correctIndex: 1,
            explanation: "A solar eclipse happens when the Moon moves directly between the Sun and the Earth."
        },
        {
            subject: "Science",
            tags: ["Standard 6", "Science", "Microorganisms", "Medium"],
            difficulty: "Medium",
            questionText: "Which microorganism is commonly used to make bread dough rise?",
            options: ["Virus", "Yeast (Fungi)", "Protozoa", "Algae"],
            correctIndex: 1,
            explanation: "Yeast breathes and releases carbon dioxide gas, causing the dough to rise."
        },
        {
            subject: "Science",
            tags: ["Standard 6", "Science", "Force", "KBAT"],
            difficulty: "KBAT",
            questionText: "Why do car tyres have deep treads (grooves) on their surface?",
            options: ["To reduce air resistance", "To increase friction and prevent skidding on wet roads", "To make tyres lighter", "To reduce gravitational force"],
            correctIndex: 1,
            explanation: "Treads channel water away and increase friction between tyres and the road surface."
        },
        {
            subject: "Science",
            tags: ["Standard 6", "Science", "Food Preservation", "Medium"],
            difficulty: "Medium",
            questionText: "Salted fish lasts much longer than fresh fish because salt removes which requirement for bacterial growth?",
            options: ["Air", "Water (Moisture)", "Sunlight", "Carbon dioxide"],
            correctIndex: 1,
            explanation: "Salting removes moisture from food so microorganisms cannot grow or reproduce."
        }
    ];

    try {
        const prepared = samples.map((q) => ({
            ...q,
            correctAnswer: q.options[q.correctIndex],
            status: "approved",
            source: "System Bank",
            aiVerification: null
        }));
        await DB.batchSaveQuestions(prepared);
        await refreshCloudData();
        alert("✅ 8 KSSR Standard 6 sample questions added to your Cloud Question Bank!");
    } catch (err) {
        alert("❌ Import failed: " + err.message);
    } finally {
        seedSampleBtn.disabled = false;
        seedSampleBtn.textContent = "⚡ Load 8 Sample Qs";
    }
});

// ================= 5. 视图 2：双 AI 多标签生成 + 审核 + 在线修改 + 混合入篮 + FIFO 自动清理 =================
function renderAiGenTagChips(preselectTags = null) {
    const subject = aiSubjectEl.value;
    const tags = KSSR_TAGS[subject] || [];
    selectedAiGenTags.clear();

    aiTagChipsEl.innerHTML = tags
        .map((t) => `<span class="tag-chip" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`)
        .join("");

    const chips = aiTagChipsEl.querySelectorAll(".tag-chip");
    if (Array.isArray(preselectTags) && preselectTags.length > 0) {
        chips.forEach((chip) => {
            if (preselectTags.includes(chip.dataset.tag)) {
                chip.classList.add("selected");
                selectedAiGenTags.add(chip.dataset.tag);
            }
        });
    } else if (chips[0]) {
        chips[0].classList.add("selected");
        selectedAiGenTags.add(chips[0].dataset.tag);
    }
}

aiTagChipsEl.addEventListener("click", (e) => {
    if (!e.target.classList.contains("tag-chip")) return;
    const tag = e.target.dataset.tag;
    if (selectedAiGenTags.has(tag)) {
        selectedAiGenTags.delete(tag);
        e.target.classList.remove("selected");
    } else {
        selectedAiGenTags.add(tag);
        e.target.classList.add("selected");
    }
});

aiSubjectEl.addEventListener("change", () => renderAiGenTagChips());

aiGenForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const subject = aiSubjectEl.value;
    const grade = aiGradeEl.value;
    const totalCount = Math.min(40, Math.max(1, parseInt(aiCountEl.value, 10) || 1));
    const difficulty = aiDifficultyEl.value;
    const chosenTags = Array.from(selectedAiGenTags);

    if (chosenTags.length === 0) {
        alert("⚠️ Please select at least one KSSR tag for AI generation.");
        return;
    }

    const BATCH_SIZE = 5;
    const totalBatches = Math.ceil(totalCount / BATCH_SIZE);
    let totalSaved = 0;

    aiGenBtn.disabled = true;

    try {
        for (let b = 0; b < totalBatches; b++) {
            const currentBatchCount = Math.min(BATCH_SIZE, totalCount - b * BATCH_SIZE);
            aiGenBtn.textContent =
                totalBatches > 1
                    ? `⏳ Batch ${b + 1}/${totalBatches}: Generating ${currentBatchCount} Qs (${totalSaved}/${totalCount} done)...`
                    : `⏳ Step 1: Gemini Drafting ${currentBatchCount} Qs → Step 2: Groq Verifying...`;

            const response = await fetch("../api/ai_handler.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    subject,
                    grade,
                    tags: chosenTags,
                    difficulty,
                    count: currentBatchCount
                })
            });

            const rawText = await response.text();
            let result;
            try {
                result = JSON.parse(rawText);
            } catch {
                throw new Error(`Batch ${b + 1} returned non-JSON (HTTP ${response.status}): ${rawText.slice(0, 150)}`);
            }

            if (!response.ok || !result.success) {
                throw new Error(result.error || `Batch ${b + 1} failed (HTTP ${response.status}).`);
            }

            const drafts = result.questions || [];
            if (drafts.length === 0) {
                throw new Error(`Batch ${b + 1} returned 0 valid questions.`);
            }

            for (const draft of drafts) {
                const newId = await DB.saveQuestion({
                    subject,
                    tags: [grade, subject, draft.tag, draft.difficulty],
                    difficulty: draft.difficulty,
                    questionText: draft.questionText,
                    options: draft.options,
                    correctIndex: draft.correctIndex,
                    correctAnswer: draft.options[draft.correctIndex],
                    explanation: draft.explanation,
                    status: "pending",
                    source: "Dual-AI",
                    aiVerification: {
                        generator: result.generatorModel || "Gemini 3.5 Flash-Lite",
                        reviewer: result.reviewerModel || "GPT-OSS 120B (Groq)",
                        status: draft.verificationStatus || "Verified",
                        notes: draft.reviewNotes
                    }
                });
                selectedAiReviewIds.add(newId);
                uncheckedAiReviewIds.delete(newId);
                totalSaved++;
            }

            // 每批完成后实时刷新右侧待审核列表
            await refreshCloudData();
        }

        if (!aiTestTitleEl.value.trim()) {
            aiTestTitleEl.value = `${grade} ${subject} AI Test (${totalSaved} Qs)`;
        }

        alert(`🤖 ${totalSaved} Dual-AI questions generated & verified (${totalBatches} batch${totalBatches > 1 ? "es" : ""})!\nReview, edit, or uncheck unwanted ones on the right.`);
    } catch (err) {
        console.error("Dual-AI Gen Error:", err);
        const partialNote = totalSaved > 0
            ? `\n(${totalSaved} questions from earlier batches were already saved to Pending Review.)`
            : "";
        alert("❌ Dual-AI Generation Failed:\n" + err.message + partialNote);
    } finally {
        aiGenBtn.disabled = false;
        aiGenBtn.textContent = "✨ Generate & Cross-Verify";
    }
});

function renderReviewQueue(pendingQuestions) {
    pendingCountEl.textContent = `${pendingQuestions.length} Pending`;

    if (pendingQuestions.length > 0) {
        pendingBadgeEl.style.display = "inline-block";
        pendingBadgeEl.textContent = pendingQuestions.length;
    } else {
        pendingBadgeEl.style.display = "none";
    }

    updateAiSelectedCounter(pendingQuestions);

    if (pendingQuestions.length === 0) {
        reviewListEl.innerHTML = '<div class="empty-bank">No pending AI drafts. Select tags & quantity on the left to generate questions!</div>';
        return;
    }

    reviewListEl.innerHTML = pendingQuestions
        .map((q, idx) => {
            const isChecked = selectedAiReviewIds.has(q.id);
            const tagBadges = (q.tags || []).map((t) => `<span class="q-tag">${escapeHtml(t)}</span>`).join("");
            const optsHtml = (q.options || [])
                .map((opt, i) => {
                    const letter = ["A", "B", "C", "D"][i];
                    const isCorrect = i === q.correctIndex;
                    return `<li class="${isCorrect ? "correct-opt" : ""}">${letter}. ${escapeHtml(opt)} ${isCorrect ? "✓" : ""}</li>`;
                })
                .join("");
            const aiInfo = q.aiVerification || {};
            const statusText = aiInfo.status ? ` [${escapeHtml(aiInfo.status)}]` : "";

            return `
                <div class="q-item pending-card ${isChecked ? "selected-card" : ""}" data-card-id="${q.id}">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:600; font-size:0.86rem; color:#1e1b4b;">
                            <input type="checkbox" class="ai-keep-checkbox" data-id="${q.id}" ${isChecked ? "checked" : ""} style="width:17px; height:17px; accent-color:#16a34a; cursor:pointer;">
                            Keep Q#${idx + 1} in Test
                        </label>
                        <div style="display:flex; gap:6px;">
                            <button type="button" class="btn-sm btn-edit" data-action="toggle-edit" data-id="${q.id}">✏️ Edit</button>
                            <button type="button" class="btn-sm btn-danger" data-action="discard-pending" data-id="${q.id}">✕ Remove</button>
                        </div>
                    </div>

                    <div class="q-tags">${tagBadges}</div>
                    <div class="q-text">${escapeHtml(q.questionText)}</div>
                    <ul class="q-options">${optsHtml}</ul>
                    <div class="q-explanation">💡 <strong>Explanation:</strong> ${escapeHtml(q.explanation || "")}</div>

                    <div class="ai-report-box">
                        <strong>✨ Generator:</strong> ${escapeHtml(aiInfo.generator || "Gemini 3.5 Flash-Lite")} &nbsp;|&nbsp;
                        <strong>🔍 Reviewer (${escapeHtml(aiInfo.reviewer || "GPT-OSS 120B (Groq)")}${statusText}):</strong> ${escapeHtml(aiInfo.notes || "Verified.")}
                    </div>

                    <div class="edit-box" id="edit-box-${q.id}">
                        <div class="form-group">
                            <label class="form-label">Edit Question Text</label>
                            <textarea class="form-control edit-q-text">${escapeHtml(q.questionText)}</textarea>
                        </div>
                        <div class="row-2">
                            <div class="form-group"><label class="form-label">Option A</label><input type="text" class="form-control edit-opt-0" value="${escapeHtml(q.options?.[0] || "")}"></div>
                            <div class="form-group"><label class="form-label">Option B</label><input type="text" class="form-control edit-opt-1" value="${escapeHtml(q.options?.[1] || "")}"></div>
                            <div class="form-group"><label class="form-label">Option C</label><input type="text" class="form-control edit-opt-2" value="${escapeHtml(q.options?.[2] || "")}"></div>
                            <div class="form-group"><label class="form-label">Option D</label><input type="text" class="form-control edit-opt-3" value="${escapeHtml(q.options?.[3] || "")}"></div>
                        </div>
                        <div class="row-2">
                            <div class="form-group">
                                <label class="form-label">Correct Answer</label>
                                <select class="form-control edit-correct">
                                    <option value="0" ${q.correctIndex === 0 ? "selected" : ""}>Option A</option>
                                    <option value="1" ${q.correctIndex === 1 ? "selected" : ""}>Option B</option>
                                    <option value="2" ${q.correctIndex === 2 ? "selected" : ""}>Option C</option>
                                    <option value="3" ${q.correctIndex === 3 ? "selected" : ""}>Option D</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Explanation</label>
                                <input type="text" class="form-control edit-explanation" value="${escapeHtml(q.explanation || "")}">
                            </div>
                        </div>
                        <div style="display:flex; gap:8px;">
                            <button type="button" class="btn-sm btn-add-q in-cart" data-action="save-edit" data-id="${q.id}">💾 Save Changes</button>
                            <button type="button" class="btn-sm btn-outline" data-action="toggle-edit" data-id="${q.id}">Cancel</button>
                        </div>
                    </div>
                </div>
            `;
        })
        .join("");
}

function updateAiSelectedCounter(pendingList) {
    const count = pendingList.filter((q) => selectedAiReviewIds.has(q.id)).length;
    aiSelectedCountEl.textContent = count;
}

reviewListEl.addEventListener("change", (e) => {
    if (!e.target.classList.contains("ai-keep-checkbox")) return;
    const id = e.target.dataset.id;
    const card = reviewListEl.querySelector(`[data-card-id="${id}"]`);
    if (e.target.checked) {
        selectedAiReviewIds.add(id);
        uncheckedAiReviewIds.delete(id);
        card?.classList.add("selected-card");
    } else {
        selectedAiReviewIds.delete(id);
        uncheckedAiReviewIds.add(id);
        card?.classList.remove("selected-card");
    }
    const pendingList = allQuestionsCache.filter((q) => q.status === "pending");
    updateAiSelectedCounter(pendingList);
});

reviewListEl.addEventListener("click", async (e) => {
    const action = e.target.dataset.action;
    const id = e.target.dataset.id;
    if (!action || !id) return;

    if (action === "toggle-edit") {
        document.getElementById(`edit-box-${id}`)?.classList.toggle("open");
    } else if (action === "save-edit") {
        const box = document.getElementById(`edit-box-${id}`);
        const newText = box.querySelector(".edit-q-text").value.trim();
        const newOpts = [
            box.querySelector(".edit-opt-0").value.trim(),
            box.querySelector(".edit-opt-1").value.trim(),
            box.querySelector(".edit-opt-2").value.trim(),
            box.querySelector(".edit-opt-3").value.trim()
        ];
        const newCorrectIdx = parseInt(box.querySelector(".edit-correct").value, 10);
        const newExp = box.querySelector(".edit-explanation").value.trim();

        e.target.disabled = true;
        e.target.textContent = "Saving...";
        try {
            await DB.updateQuestion(id, {
                questionText: newText,
                options: newOpts,
                correctIndex: newCorrectIdx,
                correctAnswer: newOpts[newCorrectIdx],
                explanation: newExp
            });
            await refreshCloudData();
        } catch (err) {
            alert("Update failed: " + err.message);
        }
    } else if (action === "discard-pending") {
        selectedAiReviewIds.delete(id);
        uncheckedAiReviewIds.delete(id);
        await DB.updateQuestionStatus(id, "rejected");
        await refreshCloudData();
    }
});

// 方式 A：审核通过勾选的 AI 题 + 直接塞进右侧“当前组卷篮”，方便与 System Bank / Custom 混搭发同一个 PIN
approveAddCartBtn.addEventListener("click", async () => {
    const pendingChosen = allQuestionsCache.filter(
        (q) => q.status === "pending" && selectedAiReviewIds.has(q.id)
    );
    if (pendingChosen.length === 0) {
        alert("⚠️ Please check at least 1 AI question to approve & add to your Test Paper.");
        return;
    }

    const pendingSubjects = [...new Set(pendingChosen.map((q) => q.subject))];
    if (pendingSubjects.length > 1) {
        alert("⚠️ Your checked AI questions include both Mathematics and Science.\nPlease check only ONE subject at a time before adding to a Test Paper.");
        return;
    }

    const incomingSubject = pendingSubjects[0];
    const lockedSub = getLockedCartSubject();
    if (lockedSub && lockedSub !== incomingSubject) {
        const ok = confirm(
            `🔒 Subject Lock Protection\n\n` +
            `Your current Test Paper already has ${selectedCartIds.size} ${lockedSub} question(s), while these AI drafts are ${incomingSubject}.\n\n` +
            `• Click OK to CLEAR the ${lockedSub} paper and add these ${pendingChosen.length} ${incomingSubject} questions.\n` +
            `• Click Cancel to abort (you can use "Only Save Selected to Cloud Bank" instead).`
        );
        if (!ok) return;
        selectedCartIds.clear();
    }

    approveAddCartBtn.disabled = true;
    approveAddCartBtn.textContent = "Approving & Adding...";

    try {
        const newlyApprovedIds = [];
        for (const q of pendingChosen) {
            await DB.updateQuestionStatus(q.id, "approved");
            selectedCartIds.add(q.id);
            newlyApprovedIds.push(q.id);
            selectedAiReviewIds.delete(q.id);
            uncheckedAiReviewIds.delete(q.id);
        }

        const affectedTags = extractKssrTopicTags(pendingChosen);
        const fifoResult = await DB.enforceTagQuota(
            affectedTags,
            tagQuotaLimit,
            getProtectedQuestionIdSet([...newlyApprovedIds, ...selectedCartIds])
        );

        if (!testTitleInput.value.trim() && aiTestTitleEl.value.trim()) {
            testTitleInput.value = aiTestTitleEl.value.trim();
        }
        aiTestTitleEl.value = "";

        // 自动把题库筛选切到刚批准的科目，防止跳回时误停在另一科
        if (incomingSubject && filterSubjectEl.value !== incomingSubject) {
            filterSubjectEl.value = incomingSubject;
            selectedAutoPickTags.clear();
        }

        await refreshCloudData();
        switchActiveView("view-bank");
        switchBankTab("list");

        let msg = `✅ ${pendingChosen.length} ${incomingSubject} Dual-AI question(s) approved and added to your Test Paper!\nYou can now mix in more ${incomingSubject} questions from System Bank or Teacher Custom and generate 1 unified PIN.`;
        if (fifoResult.evictedCount > 0) {
            const summary = fifoResult.details
                .map((d) => `• ${d.tag}: auto-removed ${d.removed} oldest Dual-AI Q(s) (Limit: ${d.limit})`)
                .join("\n");
            msg += `\n\n♻️ Protected FIFO Quota Triggered:\n${summary}`;
        }
        alert(msg);
    } catch (err) {
        alert("❌ Failed: " + err.message);
    } finally {
        approveAddCartBtn.disabled = false;
        approveAddCartBtn.textContent = "➕ Approve & Add to Paper";
    }
});

// 独立发布：审核通过并立刻生成 PIN
approveAndPublishBtn.addEventListener("click", async () => {
    const pendingChosen = allQuestionsCache.filter(
        (q) => q.status === "pending" && selectedAiReviewIds.has(q.id)
    );
    if (pendingChosen.length === 0) {
        alert("⚠️ Please check at least 1 AI question to approve & publish.");
        return;
    }

    const pendingSubjects = [...new Set(pendingChosen.map((q) => q.subject))];
    if (pendingSubjects.length > 1) {
        alert("⚠️ Your checked AI questions include both Mathematics and Science.\nPlease check only ONE subject at a time to publish a single-subject exam.");
        return;
    }

    approveAndPublishBtn.disabled = true;
    approveAndPublishBtn.textContent = "Approving, Checking Quota & Publishing...";

    try {
        for (const q of pendingChosen) {
            await DB.updateQuestionStatus(q.id, "approved");
        }

        const paperSubject = pendingSubjects[0] || "";
        const title = aiTestTitleEl.value.trim() || `Standard 6 ${paperSubject} AI Test (${pendingChosen.length} Qs)`;
        const timeLimitMinutes = Math.max(0, parseInt(aiTimeLimitEl?.value, 10) || 0);
        const strictAntiCheat = Boolean(aiAntiCheatEl?.checked);
        await publishAssessmentWithPin(title, pendingChosen, approveAndPublishBtn, {
            timeLimitMinutes,
            strictAntiCheat
        });

        if (aiTimeLimitEl) aiTimeLimitEl.value = "";
        if (aiAntiCheatEl) aiAntiCheatEl.checked = false;

        const newlyApprovedIds = pendingChosen.map((q) => q.id);
        const affectedTags = extractKssrTopicTags(pendingChosen);
        const fifoResult = await DB.enforceTagQuota(
            affectedTags,
            tagQuotaLimit,
            getProtectedQuestionIdSet(newlyApprovedIds)
        );

        pendingChosen.forEach((q) => {
            selectedAiReviewIds.delete(q.id);
            uncheckedAiReviewIds.delete(q.id);
        });
        aiTestTitleEl.value = "";
        await refreshCloudData();

        if (fifoResult.evictedCount > 0) {
            const summary = fifoResult.details
                .map((d) => `• ${d.tag}: auto-removed ${d.removed} oldest Dual-AI Q(s) (Limit: ${d.limit})`)
                .join("\n");
            alert(`♻️ Protected FIFO Quota Triggered:\n${summary}`);
        }
    } catch (err) {
        alert("Failed: " + err.message);
    } finally {
        approveAndPublishBtn.disabled = false;
        approveAndPublishBtn.textContent = "🎯 Approve & Get PIN";
    }
});

// 仅审核入库
approveOnlyBtn.addEventListener("click", async () => {
    const pendingChosen = allQuestionsCache.filter(
        (q) => q.status === "pending" && selectedAiReviewIds.has(q.id)
    );
    if (pendingChosen.length === 0) {
        alert("⚠️ Please check at least 1 question to approve.");
        return;
    }
    approveOnlyBtn.disabled = true;
    try {
        for (const q of pendingChosen) {
            await DB.updateQuestionStatus(q.id, "approved");
            selectedAiReviewIds.delete(q.id);
            uncheckedAiReviewIds.delete(q.id);
        }

        const newlyApprovedIds = pendingChosen.map((q) => q.id);
        const affectedTags = extractKssrTopicTags(pendingChosen);
        const fifoResult = await DB.enforceTagQuota(
            affectedTags,
            tagQuotaLimit,
            getProtectedQuestionIdSet(newlyApprovedIds)
        );

        await refreshCloudData();

        let msg = `✅ ${pendingChosen.length} questions approved and saved to your Cloud Question Bank!`;
        if (fifoResult.evictedCount > 0) {
            const summary = fifoResult.details
                .map((d) => `• ${d.tag}: auto-removed ${d.removed} oldest Dual-AI Q(s) (Limit: ${d.limit})`)
                .join("\n");
            msg += `\n\n♻️ Protected FIFO Quota Triggered:\n${summary}`;
        }
        alert(msg);
    } finally {
        approveOnlyBtn.disabled = false;
    }
});

// ================= 6. 视图 3：老师自创题目 =================
function renderManualTagChips() {
    const subject = qSubjectEl.value;
    const tags = KSSR_TAGS[subject] || [];
    selectedManualTags.clear();

    manualTagChipsEl.innerHTML = tags
        .map((t) => `<span class="tag-chip" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`)
        .join("");

    const first = manualTagChipsEl.querySelector(".tag-chip");
    if (first) {
        first.classList.add("selected");
        selectedManualTags.add(first.dataset.tag);
    }
}

manualTagChipsEl.addEventListener("click", (e) => {
    if (!e.target.classList.contains("tag-chip")) return;
    const tag = e.target.dataset.tag;
    if (selectedManualTags.has(tag)) {
        selectedManualTags.delete(tag);
        e.target.classList.remove("selected");
    } else {
        selectedManualTags.add(tag);
        e.target.classList.add("selected");
    }
});

qSubjectEl.addEventListener("change", renderManualTagChips);

createForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const subject = qSubjectEl.value;
    const difficulty = document.getElementById("q-difficulty").value;
    const customTag = document.getElementById("q-custom-tag").value.trim();
    const questionText = document.getElementById("q-text").value.trim();
    const options = [
        document.getElementById("opt-A").value.trim(),
        document.getElementById("opt-B").value.trim(),
        document.getElementById("opt-C").value.trim(),
        document.getElementById("opt-D").value.trim()
    ];
    const correctIndex = parseInt(document.getElementById("q-correct").value, 10);
    const explanation = document.getElementById("q-explanation").value.trim();

    if (selectedManualTags.size === 0 && !customTag) {
        alert("⚠️ Please select at least one KSSR topic tag.");
        return;
    }

    const tagsArray = [
        "Standard 6",
        subject,
        ...Array.from(selectedManualTags),
        difficulty,
        "Teacher Custom"
    ];
    if (customTag) tagsArray.push(customTag);

    saveQBtn.disabled = true;
    saveQBtn.textContent = "Saving to Firestore...";

    try {
        await DB.saveQuestion({
            subject,
            tags: [...new Set(tagsArray)],
            difficulty,
            questionText,
            options,
            correctIndex,
            correctAnswer: options[correctIndex],
            explanation,
            status: "approved",
            source: "Teacher Custom",
            aiVerification: null
        });

        createForm.reset();
        renderManualTagChips();
        await refreshCloudData();
        alert('✅ Custom question saved into Cloud Question Bank with tag "Teacher Custom"!');
    } catch (err) {
        alert("❌ Save failed: " + err.message);
    } finally {
        saveQBtn.disabled = false;
        saveQBtn.textContent = "💾 Save Custom Question to Cloud Bank";
    }
});

// ================= 7. 视图 4：班级平均雷达图 + 点击学生查看个人雷达图 & 手动评定 PBD =================
function populateAnalyticsTestFilter() {
    const subject = analyticsSubjectFilterEl.value;
    const prev = analyticsTestFilterEl.value || "ALL";

    const testMap = new Map();
    allResultsCache
        .filter((r) => r.subject === subject)
        .forEach((r) => {
            const key = r.pin || r.testTitle || "General";
            if (!testMap.has(key)) {
                testMap.set(key, `${r.testTitle || "Assessment"} (PIN: ${r.pin || "N/A"})`);
            }
        });

    analyticsTestFilterEl.innerHTML =
        `<option value="ALL">All ${escapeHtml(subject)} Assessments</option>` +
        Array.from(testMap.entries())
            .map(([pin, label]) => `<option value="${escapeHtml(pin)}">${escapeHtml(label)}</option>`)
            .join("");

    if (prev !== "ALL" && testMap.has(prev)) {
        analyticsTestFilterEl.value = prev;
    }
}

analyticsSubjectFilterEl.addEventListener("change", () => {
    populateAnalyticsTestFilter();
    renderClassAnalytics();
});
analyticsTestFilterEl.addEventListener("change", renderClassAnalytics);
function populateAnalyticsClassFilter() {
    if (!analyticsClassFilterEl) return;
    const prev = analyticsClassFilterEl.value || "ALL";
    const classSet = new Set();

    allResultsCache.forEach((r) => {
        if (r.studentClass && r.studentClass !== "Unassigned") {
            classSet.add(r.studentClass);
        }
    });

    const sortedClasses = Array.from(classSet).sort();
    analyticsClassFilterEl.innerHTML =
        `<option value="ALL">All Classes</option>` +
        sortedClasses.map((c) => `<option value="${escapeHtml(c)}">Class ${escapeHtml(c)}</option>`).join("");

    if (prev !== "ALL" && classSet.has(prev)) {
        analyticsClassFilterEl.value = prev;
    }
}

analyticsClassFilterEl?.addEventListener("change", renderClassAnalytics);

radarModeWeak5Btn.addEventListener("click", () => {
    radarViewMode = "weakest5";
    radarModeWeak5Btn.classList.add("active");
    radarModeAllBtn.classList.remove("active");
    renderClassAnalytics();
});

radarModeAllBtn.addEventListener("click", () => {
    radarViewMode = "all";
    radarModeAllBtn.classList.add("active");
    radarModeWeak5Btn.classList.remove("active");
    renderClassAnalytics();
});

// 视图切换：Overview | Heatmap Matrix（方案 C）
const analyticsViewTabsEl = document.getElementById("analytics-view-tabs");
const analyticsOverviewPaneEl = document.getElementById("analytics-overview-pane");
const analyticsHeatmapPaneEl = document.getElementById("analytics-heatmap-pane");
const heatmapMatrixContainerEl = document.getElementById("heatmap-matrix-container");

analyticsViewTabsEl?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    analyticsViewMode = btn.dataset.aview;
    analyticsViewTabsEl.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    if (analyticsOverviewPaneEl) analyticsOverviewPaneEl.style.display = analyticsViewMode === "overview" ? "" : "none";
    if (analyticsHeatmapPaneEl) analyticsHeatmapPaneEl.style.display = analyticsViewMode === "heatmap" ? "block" : "none";
    if (analyticsViewMode === "overview" && radarChartInstance) {
        requestAnimationFrame(() => radarChartInstance.resize());
    }
});

// 将任意 tagScores 按 KSSR Science 6 大主题汇总
function aggregateScienceThemes(tagScores) {
    const themeAgg = {};
    Object.entries(tagScores || {}).forEach(([tag, st]) => {
        const total = Number(st.total) || 0;
        if (total <= 0) return;
        const theme = SCIENCE_THEME_MAP[tag] || "Other Science";
        if (!themeAgg[theme]) themeAgg[theme] = { correct: 0, total: 0 };
        themeAgg[theme].correct += Number(st.correct) || 0;
        themeAgg[theme].total += total;
    });
    return SCIENCE_THEME_ORDER
        .filter((th) => themeAgg[th] && themeAgg[th].total > 0)
        .map((th) => ({
            tag: th,
            correct: themeAgg[th].correct,
            total: themeAgg[th].total,
            pct: Math.round((themeAgg[th].correct / themeAgg[th].total) * 100)
        }));
}

function renderClassAnalytics() {
    const subject = analyticsSubjectFilterEl.value;
    const selectedClass = analyticsClassFilterEl?.value || "ALL";
    const selectedTestKey = analyticsTestFilterEl.value;

    const filtered = allResultsCache.filter((r) => {
        if (r.subject !== subject) return false;
        if (selectedClass !== "ALL" && (r.studentClass || "Unassigned") !== selectedClass) return false;
        if (selectedTestKey !== "ALL" && (r.pin || r.testTitle || "General") !== selectedTestKey) return false;
        return true;
    });

    const gradedCount = filtered.filter((r) => Boolean(r.teacherPbd)).length;
    animateMetricValue(kpiSubmissionsEl, filtered.length, "");
    kpiGradedProgressEl.textContent = `${gradedCount} / ${filtered.length} graded by teacher`;
    tableCountPillEl.textContent = `${filtered.length} Records`;

    if (filtered.length === 0) {
        currentClassAvgByTag = {};
        currentClassThemeAvg = {};
        kpiAvgScoreEl.textContent = "--%";
        kpiAvgPbdEl.textContent = "Waiting for results";
        kpiWeakestTagEl.textContent = "--";
        kpiWeakestPctEl.textContent = "Lowest class accuracy";
        kpiStrongestTagEl.textContent = "--";
        kpiStrongestPctEl.textContent = "Highest class accuracy";

        if (radarChartInstance) {
            radarChartInstance.destroy();
            radarChartInstance = null;
        }
        radarCanvasEl.style.display = "none";
        radarEmptyMsgEl.style.display = "block";
        tagMasteryListEl.innerHTML = '<div class="empty-bank">No diagnostic data for this subject yet.</div>';
        studentResultsTbodyEl.innerHTML = '<tr><td colspan="7" class="empty-bank">No student submissions found.</td></tr>';
        if (heatmapMatrixContainerEl) {
            heatmapMatrixContainerEl.innerHTML = '<div class="empty-bank">No student submissions found for this filter.</div>';
        }
        return;
    }

    const avgPct = Math.round(
        filtered.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0) / filtered.length
    );
    const avgRef = getSuggestedPbd(avgPct);
    animateMetricValue(kpiAvgScoreEl, avgPct, "%");
    kpiAvgPbdEl.textContent = `Class Avg Ref: ${avgRef.tp} (${avgRef.label})`;

    const subjectTags = KSSR_TAGS[subject] || [];
    const tagAgg = {};
    subjectTags.forEach((t) => {
        tagAgg[t] = { correct: 0, total: 0 };
    });

    filtered.forEach((r) => {
        const ts = r.tagScores || {};
        Object.entries(ts).forEach(([tag, stat]) => {
            if (!tagAgg[tag]) tagAgg[tag] = { correct: 0, total: 0 };
            tagAgg[tag].correct += Number(stat.correct) || 0;
            tagAgg[tag].total += Number(stat.total) || 0;
        });
    });

    const testedStats = Object.entries(tagAgg)
        .filter(([, s]) => s.total > 0)
        .map(([tag, s]) => ({
            tag,
            correct: s.correct,
            total: s.total,
            pct: Math.round((s.correct / s.total) * 100)
        }));

    currentClassAvgByTag = {};
    testedStats.forEach((item) => {
        currentClassAvgByTag[item.tag] = item.pct;
    });

    // 同步计算 Science 6 大主题全班平均分（供个人弹窗方案 A 虚线对比）
    currentClassThemeAvg = {};
    if (subject === "Science") {
        aggregateScienceThemes(tagAgg).forEach((th) => {
            currentClassThemeAvg[th.tag] = th.pct;
        });
    }

    const isDark = document.body.classList.contains("theme-dark");
    const labelCol = isDark ? "#e2e8f0" : "#1e1b4b";
    const gridCol = isDark ? "rgba(148, 163, 184, 0.22)" : "rgba(148, 163, 184, 0.25)";

    if (testedStats.length > 0) {
        const sortedAsc = [...testedStats].sort((a, b) => a.pct - b.pct);
        const weakest = sortedAsc[0];
        const strongest = sortedAsc[sortedAsc.length - 1];

        kpiWeakestTagEl.textContent = weakest.tag;
        kpiWeakestPctEl.textContent = `${weakest.pct}% accuracy (${weakest.correct}/${weakest.total})`;
        kpiStrongestTagEl.textContent = strongest.tag;
        kpiStrongestPctEl.textContent = `${strongest.pct}% accuracy (${strongest.correct}/${strongest.total})`;

        // 同步计算全班各难度平均分（供单单元测验在班级图和个人弹窗中对比）
        const classDiffStats = computeDifficultyStats(filtered);
        currentClassDiffAvg = {};
        classDiffStats.forEach((d) => {
            currentClassDiffAvg[d.tag] = d.pct;
        });

        const useSingleChapterDiffBar = testedStats.length === 1 && classDiffStats.length >= 2;
        const useRadar = testedStats.length >= 3;

        // 仅 >= 3 个单元时显示 Weakest 5 / All Tags 切换按钮
        if (radarModeWeak5Btn?.parentElement) {
            radarModeWeak5Btn.parentElement.style.display = useRadar ? "" : "none";
        }

        let chartStats = testedStats;
        if (useSingleChapterDiffBar) {
            chartStats = classDiffStats;
            radarModeHintEl.textContent = `Single-Chapter Deep Dive (${testedStats[0].tag}): Mastery by Difficulty (Easy → KBAT)`;
        } else if (!useRadar) {
            chartStats = sortedAsc;
            radarModeHintEl.textContent = `Showing ${testedStats.length} tested chapter${testedStats.length > 1 ? "s" : ""} (Bar view for < 3 chapters)`;
        } else if (radarViewMode === "weakest5" && testedStats.length > 5) {
            chartStats = sortedAsc.slice(0, 5);
            radarModeHintEl.textContent = `Showing the 5 weakest out of ${testedStats.length} tested tags (Class Avg)`;
        } else {
            radarModeHintEl.textContent = `Showing all ${testedStats.length} tested tags (Combined Class Avg)`;
        }

        radarCanvasEl.style.display = "block";
        radarEmptyMsgEl.style.display = "none";

        const radarLabels = chartStats.map((x) =>
            x.tag.length > 20 ? x.tag.slice(0, 18) + "…" : x.tag
        );
        const radarValues = chartStats.map((x) => x.pct);

        if (radarChartInstance) radarChartInstance.destroy();
        radarChartInstance = new Chart(radarCanvasEl.getContext("2d"), {
            type: useRadar ? "radar" : "bar",
            data: {
                labels: radarLabels,
                datasets: [
                    {
                        label: `Class Avg (%)`,
                        data: radarValues,
                        backgroundColor: useRadar
                            ? "rgba(99, 102, 241, 0.22)"
                            : radarValues.map((v) =>
                                  v < 65 ? "rgba(239, 68, 68, 0.82)" : v >= 80 ? "rgba(16, 185, 129, 0.82)" : "rgba(245, 158, 11, 0.82)"
                              ),
                        borderColor: useRadar ? "#6366f1" : "transparent",
                        borderWidth: useRadar ? 2.5 : 0,
                        borderRadius: useRadar ? 0 : 10,
                        maxBarThickness: 54,
                        pointBackgroundColor: radarValues.map((v) =>
                            v < 65 ? "#ef4444" : v >= 80 ? "#10b981" : "#f59e0b"
                        ),
                        pointBorderColor: "#fff",
                        pointRadius: 5,
                        pointHoverRadius: 7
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
                              ticks: { stepSize: 20, backdropColor: "transparent", color: isDark ? "#94a3b8" : "#64748b", font: { size: 11 } },
                              pointLabels: { font: { size: 11, weight: "600" }, color: labelCol },
                              grid: { color: gridCol },
                              angleLines: { color: gridCol }
                          }
                      }
                    : {
                          y: {
                              min: 0,
                              max: 100,
                              ticks: { stepSize: 20, color: isDark ? "#94a3b8" : "#64748b", callback: (v) => `${v}%` },
                              grid: { color: gridCol }
                          },
                          x: {
                              ticks: { font: { size: 11.5, weight: "600" }, color: labelCol },
                              grid: { display: false }
                          }
                      },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                const row = chartStats[ctx.dataIndex];
                                return `${row.tag}: ${ctx.raw}% (${row.correct}/${row.total})`;
                            }
                        }
                    }
                }
            }
        });

        tagMasteryListEl.innerHTML = sortedAsc
            .map((item) => {
                const isWeak = item.pct < 65;
                const barColor = isWeak ? "#ef4444" : item.pct >= 80 ? "#10b981" : "#f59e0b";
                return `
                    <div class="mastery-row ${isWeak ? "weak-row" : ""}">
                        <div class="mastery-top">
                            <span>${isWeak ? "⚠️ " : ""}${escapeHtml(item.tag)}</span>
                            <span style="color:${barColor}; font-weight:700;">${item.pct}% (${item.correct}/${item.total})</span>
                        </div>
                        <div class="bar-track">
                            <div class="bar-fill" style="width:${item.pct}%; background:${barColor};"></div>
                        </div>
                    </div>
                `;
            })
            .join("");

        // 同步渲染方案 C：红绿热力矩阵
        renderHeatmapMatrix(filtered, sortedAsc, avgPct);
    }

    studentResultsTbodyEl.innerHTML = filtered
        .map((r) => {
            const pct = Math.round(Number(r.percentage) || 0);
            const refPbd = getSuggestedPbd(pct);

            let weakestStudentTag = "—";
            const entries = Object.entries(r.tagScores || {}).filter(([, s]) => (s.total || 0) > 0);
            if (entries.length > 0) {
                entries.sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total);
                const wPct = Math.round((entries[0][1].correct / entries[0][1].total) * 100);
                weakestStudentTag = `${entries[0][0]} (${wPct}%)`;
            }

            const pbdCellHtml = r.teacherPbd
                ? `<span class="pbd-pill pbd-graded">✅ ${escapeHtml(r.teacherPbd)} • ${escapeHtml(getPbdLabel(r.teacherPbd))}</span>`
                : `<span class="pbd-pill pbd-pending">⏳ Pending (${refPbd.tp})</span>`;
            const isAntiCheatSubmit = r.submitReason === "anti_cheat" || (r.autoSubmitted && Number(r.tabSwitches) >= 3);
            const answeredNum = r.answeredCount ?? (r.reviewLog ? r.reviewLog.filter((x) => x.studentIndex !== null).length : r.totalQuestions);
            const stoppedQ = r.stoppedAtQuestion || answeredNum;
            const antiCheatBadge = isAntiCheatSubmit
                ? `<div style="margin-top:4px;"><span class="pbd-pill pbd-low">🚨 Anti-Cheat Auto-Submit (Reached Q${stoppedQ}/${r.totalQuestions ?? 0})</span></div>`
                : "";

            const dateStr = r.completedAt?.seconds
                ? new Date(r.completedAt.seconds * 1000).toLocaleString("en-MY", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit"
                  })
                : "Just now";

            return `
                <tr class="clickable-row" data-result-id="${r.id}">
                    <td>
                        <strong>${escapeHtml(r.studentName || "Student")}</strong>
                        ${r.studentClass && r.studentClass !== "Unassigned" ? ` <span class="q-tag tag-sub" style="font-size:0.68rem;">${escapeHtml(r.studentClass)}</span>` : ""}
                        ${r.isDemo ? ' <span class="q-tag" style="font-size:0.65rem;">Demo</span>' : ""}
                        ${antiCheatBadge}
                    </td>
                    <td>${escapeHtml(r.testTitle || "Diagnostic Test")} <span style="color:#6d28d9; font-family:monospace; font-weight:600;">#${escapeHtml(r.pin || "—")}</span></td>
                    <td><strong>${r.score ?? 0}/${r.totalQuestions ?? 0}</strong> (${pct}%)</td>
                    <td style="color:#b91c1c; font-weight:500;">${escapeHtml(weakestStudentTag)}</td>
                    <td>${pbdCellHtml}</td>
                    <td style="color:#64748b; font-size:0.78rem;">${escapeHtml(dateStr)}</td>
                    <td>
                        <button type="button" class="btn-sm btn-add-q" data-inspect-id="${r.id}">
                            ${r.teacherPbd ? "✏️ Edit" : "🔍 Grade"}
                        </button>
                    </td>
                </tr>
            `;
        })
        .join("");
}

// 方案 C：渲染全班 × KSSR 单元红绿热力矩阵
function renderHeatmapMatrix(filtered, sortedCols, classAvgPct) {
    if (!heatmapMatrixContainerEl) return;
    if (!filtered.length || !sortedCols.length) {
        heatmapMatrixContainerEl.innerHTML = '<div class="empty-bank">No diagnostic breakdown available yet.</div>';
        return;
    }

    const shortColName = (name) => (name.length > 15 ? name.slice(0, 14) + "…" : name);
    const getHmClass = (pct) => (pct < 65 ? "hm-red" : pct >= 80 ? "hm-green" : "hm-amber");

    // 按学生总分从低到高排序，最需要帮扶的学生排在最上方
    const sortedStudents = [...filtered].sort((a, b) => (Number(a.percentage) || 0) - (Number(b.percentage) || 0));

    const headerCells = sortedCols
        .map((c) => `<th title="${escapeHtml(c.tag)} (Class Avg: ${c.pct}%)">${escapeHtml(shortColName(c.tag))}</th>`)
        .join("");

    const bodyRows = sortedStudents
        .map((r) => {
            const overall = Math.round(Number(r.percentage) || 0);
            const cells = sortedCols
                .map((c) => {
                    const st = r.tagScores?.[c.tag];
                    if (!st || !Number(st.total)) {
                        return `<td><span class="hm-cell hm-empty">—</span></td>`;
                    }
                    const p = Math.round(((Number(st.correct) || 0) / Number(st.total)) * 100);
                    return `<td title="${escapeHtml(r.studentName || "Student")} • ${escapeHtml(c.tag)}: ${st.correct}/${st.total} (${p}%)"><span class="hm-cell ${getHmClass(p)}">${p}%</span></td>`;
                })
                .join("");

            return `
                <tr data-hm-result-id="${r.id}">
                    <td class="hm-sticky-col">
                        <div class="hm-student-cell">
                            <div>
                                <strong>${escapeHtml(r.studentName || "Student")}</strong>
                                ${r.studentClass && r.studentClass !== "Unassigned" ? ` <span class="q-tag tag-sub" style="font-size:0.65rem;">${escapeHtml(r.studentClass)}</span>` : ""}
                            </div>
                            <span class="hm-cell ${getHmClass(overall)}" style="min-width:46px; padding:3px 7px;">${overall}%</span>
                        </div>
                    </td>
                    ${cells}
                </tr>
            `;
        })
        .join("");

    const footerCells = sortedCols
        .map((c) => {
            const cls = getHmClass(c.pct);
            const warn = c.pct < 65 ? '<span class="hm-col-sub">Remedial</span>' : "";
            return `<td><span class="hm-cell ${cls}">${c.pct}%</span>${warn}</td>`;
        })
        .join("");

    heatmapMatrixContainerEl.innerHTML = `
        <table class="heatmap-table">
            <thead>
                <tr>
                    <th class="hm-sticky-col">Student & Overall</th>
                    ${headerCells}
                </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
            <tfoot>
                <tr>
                    <td class="hm-sticky-col">
                        <div class="hm-student-cell">
                            <span>Class Avg (${sortedStudents.length} Students)</span>
                            <span class="hm-cell ${getHmClass(classAvgPct)}" style="min-width:46px; padding:3px 7px;">${classAvgPct}%</span>
                        </div>
                    </td>
                    ${footerCells}
                </tr>
            </tfoot>
        </table>
    `;
}

heatmapMatrixContainerEl?.addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-hm-result-id]");
    if (!row) return;
    openStudentEvalModal(row.dataset.hmResultId);
});

studentResultsTbodyEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-inspect-id]");
    const row = e.target.closest("tr[data-result-id]");
    const resultId = btn?.dataset.inspectId || row?.dataset.resultId;
    if (!resultId) return;
    openStudentEvalModal(resultId);
});

// 个人诊断弹窗：Option 1 清爽标签页（默认 Competency Radar，第二标签 Chapter Mastery + 一键生成评语）
const evalRadarModeGroupEl = document.getElementById("eval-radar-mode-group");
const evalModeThemesBtn = document.getElementById("eval-mode-themes");
const evalModeWeak6Btn = document.getElementById("eval-mode-weak6");
const evalModeAllBtn = document.getElementById("eval-mode-all");
const evalRadarTitleEl = document.getElementById("eval-radar-title");
const evalRadarSubEl = document.getElementById("eval-radar-sub");
const evalEvidenceTabsEl = document.getElementById("eval-evidence-tabs");
const evalPaneRadarEl = document.getElementById("eval-pane-radar");
const evalPaneMasteryEl = document.getElementById("eval-pane-mastery");
const autoFillRemarkBtn = document.getElementById("auto-fill-remark-btn");

function switchEvalEvidenceTab(tabName) {
    evalEvidenceTabsEl?.querySelectorAll(".eval-tab-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.evalTab === tabName);
    });
    evalPaneRadarEl?.classList.toggle("active", tabName === "radar");
    evalPaneMasteryEl?.classList.toggle("active", tabName === "mastery");
    if (tabName === "radar" && studentRadarChartInstance) {
        requestAnimationFrame(() => studentRadarChartInstance.resize());
    }
}

evalEvidenceTabsEl?.addEventListener("click", (e) => {
    const btn = e.target.closest(".eval-tab-btn");
    if (!btn) return;
    switchEvalEvidenceTab(btn.dataset.evalTab);
});

evalRadarModeGroupEl?.addEventListener("click", (e) => {
    const btn = e.target.closest(".mode-btn");
    if (!btn || !activeEvalRecord) return;
    evalRadarMode = btn.dataset.evalMode;
    renderStudentEvalRadar(activeEvalRecord);
});

autoFillRemarkBtn?.addEventListener("click", () => {
    if (!activeEvalRecord) return;
    const firstName = (activeEvalRecord.studentName || "Student").trim().split(/\s+/)[0];
    const entries = Object.entries(activeEvalRecord.tagScores || {})
        .filter(([, s]) => (Number(s.total) || 0) > 0)
        .map(([tag, s]) => ({
            tag,
            pct: Math.round(((Number(s.correct) || 0) / Number(s.total)) * 100)
        }))
        .sort((a, b) => a.pct - b.pct);

    const weak = entries.filter((x) => x.pct < 65);
    const strong = entries.filter((x) => x.pct >= 80);

    let draft = "";
    if (weak.length === 0) {
        draft = `${firstName} demonstrated solid understanding across all assessed ${activeEvalRecord.subject} chapters. Keep up the great effort and continue practicing KBAT questions.`;
    } else {
        const weakNames = weak.slice(0, 3).map((x) => `${x.tag} (${x.pct}%)`).join(", ");
        const strongPart = strong.length > 0
            ? ` Good mastery shown in ${strong[strong.length - 1].tag} (${strong[strong.length - 1].pct}%).`
            : "";
        draft = `${firstName} needs targeted remedial practice in ${weakNames}.${strongPart} Recommended to review mistakes using AI Remedial and retry weak topics.`;
    }
    evalTeacherRemarkEl.value = draft;
    evalTeacherRemarkEl.focus();
});

// 将过长的雷达标签自然拆成两行，避免出现截断省略号
function formatRadarLabel(text) {
    if (text.length <= 16) return text;
    if (text.includes(" & ")) {
        const parts = text.split(" & ");
        return [`${parts[0]} &`, parts.slice(1).join(" & ")];
    }
    const words = text.split(" ");
    if (words.length >= 2) {
        const mid = Math.ceil(words.length / 2);
        return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
    }
    return text.length > 20 ? text.slice(0, 18) + "…" : text;
}

function openStudentEvalModal(resultId) {
    const rec = allResultsCache.find((r) => r.id === resultId);
    if (!rec) return;

    activeEvalResultId = resultId;
    activeEvalRecord = rec;
    const pct = Math.round(Number(rec.percentage) || 0);
    const refPbd = getSuggestedPbd(pct);

    evalStudentNameEl.textContent = `👤 ${rec.studentName || "Student"}${rec.studentClass && rec.studentClass !== "Unassigned" ? ` (${rec.studentClass})` : ""}`;
    evalTestMetaEl.textContent = `${rec.testTitle || "Diagnostic Test"} • ${rec.subject} • PIN #${rec.pin || "N/A"}`;
    if (evalScoreBadgeEl) evalScoreBadgeEl.textContent = `${rec.score ?? 0}/${rec.totalQuestions ?? 0} (${pct}%)`;
    if (evalRefPbdEl) {
        evalRefPbdEl.textContent = rec.teacherPbd ? `Saved: ${rec.teacherPbd}` : `Ref: ${refPbd.tp}`;
    }

    selectedEvalTp = rec.teacherPbd || refPbd.tp;
    updateTpButtonSelection();
    evalTeacherRemarkEl.value = rec.teacherRemark || "";

    const tagEntries = Object.entries(rec.tagScores || {})
        .filter(([, stat]) => (Number(stat.total) || 0) > 0)
        .map(([tag, stat]) => {
            const c = Number(stat.correct) || 0;
            const t = Number(stat.total) || 0;
            return { tag, correct: c, total: t, pct: Math.round((c / t) * 100) };
        });

    const isScience = rec.subject === "Science";
    const sortedWeakFirst = [...tagEntries].sort((a, b) => a.pct - b.pct);
    const weakTopics = sortedWeakFirst.filter((item) => item.pct < 65);

    // 1. 填充顶部 3 格核心结论摘要条
    const scoreCardEl = document.getElementById("eval-kpi-score-card");
    const scoreValEl = document.getElementById("eval-kpi-score-val");
    const scoreSubEl = document.getElementById("eval-kpi-score-sub");
    if (scoreCardEl && scoreValEl && scoreSubEl) {
        scoreCardEl.className = `eval-kpi-card ${pct < 65 ? "eval-kpi-red" : pct >= 80 ? "eval-kpi-green" : "eval-kpi-amber"}`;
        scoreValEl.textContent = `${pct}%`;
        scoreSubEl.textContent = `${rec.score ?? 0} / ${rec.totalQuestions ?? 0} Correct`;
    }

    const pbdValEl = document.getElementById("eval-kpi-pbd-val");
    const pbdSubEl = document.getElementById("eval-kpi-pbd-sub");
    if (pbdValEl && pbdSubEl) {
        pbdValEl.textContent = refPbd.tp;
        pbdSubEl.textContent = refPbd.label;
    }

    const weakCardEl = document.getElementById("eval-kpi-weak-card");
    const weakValEl = document.getElementById("eval-kpi-weak-val");
    const weakSubEl = document.getElementById("eval-kpi-weak-sub");
    if (weakCardEl && weakValEl && weakSubEl) {
        if (weakTopics.length > 0) {
            weakCardEl.className = "eval-kpi-card eval-kpi-red";
            const topNames = weakTopics.slice(0, 2).map((x) => x.tag).join(", ");
            weakValEl.textContent = topNames;
            weakValEl.title = weakTopics.map((x) => `${x.tag} (${x.pct}%)`).join(", ");
            const remain = weakTopics.length - 2;
            weakSubEl.textContent = remain > 0
                ? `+${remain} more chapter${remain > 1 ? "s" : ""} below 65%`
                : `${weakTopics.length} chapter${weakTopics.length > 1 ? "s" : ""} below 65%`;
        } else {
            weakCardEl.className = "eval-kpi-card eval-kpi-green";
            weakValEl.textContent = "All On Track";
            weakValEl.title = "All assessed chapters are 65% or above";
            weakSubEl.textContent = `${tagEntries.length} chapter${tagEntries.length > 1 ? "s" : ""} ≥ 65%`;
        }
    }

    // 2. 防作弊强交提醒（如有）
    const antiCheatBannerEl = document.getElementById("eval-anticheat-banner");
    const isAntiCheatSubmit = rec.submitReason === "anti_cheat" || (rec.autoSubmitted && Number(rec.tabSwitches) >= 3);
    if (antiCheatBannerEl) {
        if (isAntiCheatSubmit) {
            const answeredNum = rec.answeredCount ?? (rec.reviewLog ? rec.reviewLog.filter((x) => x.studentIndex !== null).length : rec.totalQuestions);
            const stoppedQ = rec.stoppedAtQuestion || answeredNum;
            antiCheatBannerEl.style.display = "block";
            antiCheatBannerEl.textContent = `🚨 Force-Submitted by Anti-Cheat (${rec.tabSwitches || 3} tab switches) — Reached Question ${stoppedQ} of ${rec.totalQuestions ?? 0} (${answeredNum} answered).`;
        } else {
            antiCheatBannerEl.style.display = "none";
            antiCheatBannerEl.textContent = "";
        }
    }

    // 3. 填充第二标签：单行极简 Chapter Mastery 列表
    const masteryHeadingEl = document.getElementById("eval-mastery-heading");
    if (masteryHeadingEl) {
        masteryHeadingEl.textContent = `KSSR Topic Performance (${sortedWeakFirst.length} Chapter${sortedWeakFirst.length > 1 ? "s" : ""})`;
    }

    if (sortedWeakFirst.length === 0) {
        evalTagListEl.innerHTML = '<div class="empty-bank" style="padding:20px;">No per-tag breakdown recorded.</div>';
    } else {
        evalTagListEl.innerHTML = sortedWeakFirst
            .map((item) => {
                const isWeak = item.pct < 65;
                const barColor = isWeak ? "#ef4444" : item.pct >= 80 ? "#10b981" : "#f59e0b";
                const clsAvg = currentClassAvgByTag[item.tag];
                const clsHint = clsAvg !== undefined ? `<span class="eval-chapter-class">• Class ${clsAvg}%</span>` : "";
                return `
                    <div class="eval-chapter-row">
                        <div class="eval-chapter-top">
                            <span class="eval-chapter-name" title="${escapeHtml(item.tag)}">${escapeHtml(item.tag)}</span>
                            <span class="eval-chapter-metric" style="color:${barColor};">
                                ${item.pct}% (${item.correct}/${item.total})${clsHint}
                            </span>
                        </div>
                        <div class="eval-chapter-track ${isWeak ? "track-weak" : ""}">
                            <div class="bar-fill" style="width:${item.pct}%; background:${barColor};"></div>
                        </div>
                    </div>
                `;
            })
            .join("");
    }

    // 4. 决定雷达图默认模式，并默认打开 Tab 1（Competency Radar）
    const themeEntries = isScience ? aggregateScienceThemes(rec.tagScores) : [];
    const canShowThemes = isScience && themeEntries.length >= 3;
    if (evalModeThemesBtn) evalModeThemesBtn.style.display = canShowThemes ? "" : "none";
    if (evalModeWeak6Btn) evalModeWeak6Btn.style.display = tagEntries.length > 6 ? "" : "none";
    if (evalModeAllBtn) evalModeAllBtn.textContent = `All (${tagEntries.length})`;

    if (canShowThemes && tagEntries.length > 6) {
        evalRadarMode = "themes";
    } else if (tagEntries.length > 6) {
        evalRadarMode = "weakest6";
    } else {
        evalRadarMode = "all";
    }

    switchEvalEvidenceTab("radar");
    studentEvalModal.classList.add("show");
    renderStudentEvalRadar(rec);
}

function renderStudentEvalRadar(rec) {
    const isScience = rec.subject === "Science";
    const allEntries = Object.entries(rec.tagScores || {})
        .filter(([, stat]) => (Number(stat.total) || 0) > 0)
        .map(([tag, stat]) => {
            const c = Number(stat.correct) || 0;
            const t = Number(stat.total) || 0;
            return { tag, correct: c, total: t, pct: Math.round((c / t) * 100) };
        });

    const sortedWeakFirst = [...allEntries].sort((a, b) => a.pct - b.pct);
    const studentDiffStats = computeDifficultyStats([rec]);
    const isSingleChapterDiffMode = allEntries.length === 1 && studentDiffStats.length >= 2;
    const useRadar = allEntries.length >= 3;

    if (evalRadarModeGroupEl) {
        evalRadarModeGroupEl.style.display = useRadar ? "" : "none";
        evalRadarModeGroupEl.querySelectorAll(".mode-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.evalMode === evalRadarMode);
        });
    }

    let plotEntries = allEntries;
    let avgLookup = currentClassAvgByTag;

    if (isSingleChapterDiffMode) {
        plotEntries = studentDiffStats;
        avgLookup = currentClassDiffAvg;
        if (evalRadarTitleEl) evalRadarTitleEl.textContent = "📊 Single-Chapter Difficulty Breakdown";
        if (evalRadarSubEl) evalRadarSubEl.textContent = `${allEntries[0].tag} (Easy → KBAT) • Indigo = Student | Gray = Class Avg`;
    } else if (!useRadar) {
        plotEntries = sortedWeakFirst;
        if (evalRadarTitleEl) evalRadarTitleEl.textContent = "📊 Chapter Mastery Comparison";
        if (evalRadarSubEl) evalRadarSubEl.textContent = `Showing ${allEntries.length} tested chapter${allEntries.length > 1 ? "s" : ""} • Indigo = Student | Gray = Class Avg`;
    } else if (evalRadarMode === "themes" && isScience) {
        plotEntries = aggregateScienceThemes(rec.tagScores);
        avgLookup = currentClassThemeAvg;
        if (evalRadarTitleEl) evalRadarTitleEl.textContent = "🕸️ KSSR 6-Theme Competency Radar";
        if (evalRadarSubEl) evalRadarSubEl.textContent = `Auto-grouped from ${allEntries.length} chapters • Indigo = Student | Gray = Class Avg`;
    } else if (evalRadarMode === "weakest6" && allEntries.length > 6) {
        plotEntries = sortedWeakFirst.slice(0, 6);
        if (evalRadarTitleEl) evalRadarTitleEl.textContent = "🕸️ Weakest 6 Chapters Focus Radar";
        if (evalRadarSubEl) evalRadarSubEl.textContent = `6 lowest-scoring chapters out of ${allEntries.length} • Indigo = Student | Gray = Class Avg`;
    } else {
        if (evalRadarTitleEl) evalRadarTitleEl.textContent = "🕸️ Individual Competency Radar";
        if (evalRadarSubEl) evalRadarSubEl.textContent = `All ${allEntries.length} tested chapters • Indigo = Student | Gray = Class Avg`;
    }

    const labels = plotEntries.map((x) => (useRadar ? formatRadarLabel(x.tag) : x.tag));
    const studentVals = plotEntries.map((x) => x.pct);
    const classAvgVals = plotEntries.map((x) => avgLookup[x.tag] ?? 0);

    const isDark = document.body.classList.contains("theme-dark");
    const labelCol = isDark ? "#e2e8f0" : "#1e1b4b";
    const gridCol = isDark ? "rgba(148, 163, 184, 0.22)" : "rgba(148, 163, 184, 0.25)";

    if (studentRadarChartInstance) studentRadarChartInstance.destroy();
    studentRadarChartInstance = new Chart(studentRadarCanvasEl.getContext("2d"), {
        type: useRadar ? "radar" : "bar",
        data: {
            labels,
            datasets: [
                {
                    label: rec.studentName || "Student",
                    data: studentVals,
                    backgroundColor: useRadar ? "rgba(99, 102, 241, 0.24)" : "rgba(99, 102, 241, 0.85)",
                    borderColor: "#6366f1",
                    borderWidth: useRadar ? 2.5 : 0,
                    borderRadius: useRadar ? 0 : 8,
                    maxBarThickness: 36,
                    pointBackgroundColor: studentVals.map((v) =>
                        v < 65 ? "#ef4444" : v >= 80 ? "#10b981" : "#f59e0b"
                    ),
                    pointBorderColor: "#fff",
                    pointRadius: 5
                },
                {
                    label: "Class Average",
                    data: classAvgVals,
                    backgroundColor: useRadar ? "rgba(148, 163, 184, 0.08)" : "rgba(148, 163, 184, 0.45)",
                    borderColor: "#94a3b8",
                    borderWidth: useRadar ? 2 : 0,
                    borderDash: useRadar ? [5, 4] : [],
                    borderRadius: useRadar ? 0 : 8,
                    maxBarThickness: 36,
                    pointRadius: 3,
                    pointBackgroundColor: "#94a3b8"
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
                          ticks: { stepSize: 20, backdropColor: "transparent", color: isDark ? "#94a3b8" : "#64748b", font: { size: 10 } },
                          pointLabels: { font: { size: 10.5, weight: "600" }, color: labelCol },
                          grid: { color: gridCol },
                          angleLines: { color: gridCol }
                      }
                  }
                : {
                      y: {
                          min: 0,
                          max: 100,
                          ticks: { stepSize: 20, color: isDark ? "#94a3b8" : "#64748b", callback: (v) => `${v}%` },
                          grid: { color: gridCol }
                      },
                      x: {
                          ticks: { font: { size: 11, weight: "600" }, color: labelCol },
                          grid: { display: false }
                      }
                  },
            plugins: {
                legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 }, color: labelCol } },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label} — ${plotEntries[ctx.dataIndex].tag}: ${ctx.raw}%`
                    }
                }
            }
        }
    });
}

function updateTpButtonSelection() {
    evalTpSelectorEl.querySelectorAll(".tp-btn").forEach((btn) => {
        btn.classList.toggle("selected", btn.dataset.tp === selectedEvalTp);
    });
}

evalTpSelectorEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".tp-btn");
    if (!btn) return;
    selectedEvalTp = btn.dataset.tp;
    updateTpButtonSelection();
});

closeEvalModalBtn.addEventListener("click", () => {
    studentEvalModal.classList.remove("show");
    activeEvalResultId = null;
});

savePbdGradeBtn.addEventListener("click", async () => {
    if (!activeEvalResultId || !selectedEvalTp) {
        alert("⚠️ Please select a PBD band (TP 1 – TP 6) first.");
        return;
    }

    savePbdGradeBtn.disabled = true;
    savePbdGradeBtn.textContent = "Saving PBD Grade...";

    try {
        await DB.updateResult(activeEvalResultId, {
            teacherPbd: selectedEvalTp,
            teacherRemark: evalTeacherRemarkEl.value.trim(),
            gradedBy: currentUserProfile?.name || "Teacher"
        });

        studentEvalModal.classList.remove("show");
        activeEvalResultId = null;
        await refreshCloudData();
        alert(`✅ Official PBD Grade (${selectedEvalTp}) saved to Firestore!`);
    } catch (err) {
        console.error("Save PBD Error:", err);
        alert("❌ Failed to save PBD grade: " + err.message);
    } finally {
        savePbdGradeBtn.disabled = false;
        savePbdGradeBtn.textContent = "💾 Confirm & Save PBD Grade to Firestore";
    }
});

seedDemoResultsBtn.addEventListener("click", async () => {
    if (!confirm("Add 7 realistic Standard 6 demo student results (covering all 8 Math & 8 Science tags) to Firestore?")) return;
    seedDemoResultsBtn.disabled = true;
    seedDemoResultsBtn.textContent = "⏳ Loading...";

    const demoRecords = [
        {
            studentId: "demo_s1",
            studentName: "Ahmad Faiz",
            pin: "482910",
            testTitle: "Standard 6 Math Full-Syllabus Paper",
            subject: "Mathematics",
            score: 18,
            totalQuestions: 24,
            percentage: 75,
            isDemo: true,
            tagScores: {
                "Whole Numbers & Operations": { correct: 3, total: 3 },
                "Fractions, Decimals & Percentages": { correct: 2, total: 3 },
                "Money": { correct: 3, total: 3 },
                "Time": { correct: 1, total: 3 },
                "Measurement": { correct: 2, total: 3 },
                "Space": { correct: 2, total: 3 },
                "Coordinates, Ratio & Proportion": { correct: 3, total: 3 },
                "Data Handling & Likelihood": { correct: 2, total: 3 }
            }
        },
        {
            studentId: "demo_s2",
            studentName: "Nur Aisyah",
            pin: "482910",
            testTitle: "Standard 6 Math Full-Syllabus Paper",
            subject: "Mathematics",
            score: 22,
            totalQuestions: 24,
            percentage: 92,
            isDemo: true,
            tagScores: {
                "Whole Numbers & Operations": { correct: 3, total: 3 },
                "Fractions, Decimals & Percentages": { correct: 3, total: 3 },
                "Money": { correct: 3, total: 3 },
                "Time": { correct: 2, total: 3 },
                "Measurement": { correct: 3, total: 3 },
                "Space": { correct: 2, total: 3 },
                "Coordinates, Ratio & Proportion": { correct: 3, total: 3 },
                "Data Handling & Likelihood": { correct: 3, total: 3 }
            }
        },
        {
            studentId: "demo_s3",
            studentName: "Tan Wei Ming",
            pin: "482910",
            testTitle: "Standard 6 Math Full-Syllabus Paper",
            subject: "Mathematics",
            score: 12,
            totalQuestions: 24,
            percentage: 50,
            isDemo: true,
            tagScores: {
                "Whole Numbers & Operations": { correct: 3, total: 3 },
                "Fractions, Decimals & Percentages": { correct: 1, total: 3 },
                "Money": { correct: 2, total: 3 },
                "Time": { correct: 0, total: 3 },
                "Measurement": { correct: 1, total: 3 },
                "Space": { correct: 1, total: 3 },
                "Coordinates, Ratio & Proportion": { correct: 2, total: 3 },
                "Data Handling & Likelihood": { correct: 2, total: 3 }
            }
        },
        {
            studentId: "demo_s4",
            studentName: "Kavitha Nair",
            pin: "482910",
            testTitle: "Standard 6 Math Full-Syllabus Paper",
            subject: "Mathematics",
            score: 16,
            totalQuestions: 24,
            percentage: 67,
            isDemo: true,
            tagScores: {
                "Whole Numbers & Operations": { correct: 3, total: 3 },
                "Fractions, Decimals & Percentages": { correct: 1, total: 3 },
                "Money": { correct: 3, total: 3 },
                "Time": { correct: 1, total: 3 },
                "Measurement": { correct: 2, total: 3 },
                "Space": { correct: 1, total: 3 },
                "Coordinates, Ratio & Proportion": { correct: 3, total: 3 },
                "Data Handling & Likelihood": { correct: 2, total: 3 }
            }
        },
        {
            studentId: "demo_s5",
            studentName: "Daniel Lim",
            pin: "719305",
            testTitle: "Standard 6 Science Screening",
            subject: "Science",
            score: 17,
            totalQuestions: 24,
            percentage: 71,
            isDemo: true,
            tagScores: {
                "Microorganisms": { correct: 3, total: 3 },
                "Force": { correct: 1, total: 3 },
                "Speed": { correct: 2, total: 3 },
                "Food Preservation": { correct: 3, total: 3 },
                "Waste Material": { correct: 3, total: 3 },
                "Eclipses": { correct: 1, total: 3 },
                "Galaxies": { correct: 2, total: 3 },
                "Stability & Strength": { correct: 2, total: 3 }
            }
        },
        {
            studentId: "demo_s6",
            studentName: "Siti Hajar",
            pin: "719305",
            testTitle: "Standard 6 Science Screening",
            subject: "Science",
            score: 14,
            totalQuestions: 24,
            percentage: 58,
            isDemo: true,
            tagScores: {
                "Microorganisms": { correct: 3, total: 3 },
                "Force": { correct: 1, total: 3 },
                "Speed": { correct: 1, total: 3 },
                "Food Preservation": { correct: 2, total: 3 },
                "Waste Material": { correct: 2, total: 3 },
                "Eclipses": { correct: 1, total: 3 },
                "Galaxies": { correct: 2, total: 3 },
                "Stability & Strength": { correct: 2, total: 3 }
            }
        },
        {
            studentId: "demo_s7",
            studentName: "Marcus Wong",
            pin: "719305",
            testTitle: "Standard 6 Science Screening",
            subject: "Science",
            score: 21,
            totalQuestions: 24,
            percentage: 88,
            isDemo: true,
            tagScores: {
                "Microorganisms": { correct: 3, total: 3 },
                "Force": { correct: 2, total: 3 },
                "Speed": { correct: 3, total: 3 },
                "Food Preservation": { correct: 3, total: 3 },
                "Waste Material": { correct: 3, total: 3 },
                "Eclipses": { correct: 2, total: 3 },
                "Galaxies": { correct: 2, total: 3 },
                "Stability & Strength": { correct: 3, total: 3 }
            }
        }
    ];

    try {
        for (const rec of demoRecords) {
            await DB.saveResult(rec);
        }
        await refreshCloudData();
        alert("✅ 7 demo student results loaded! Try toggling 'Weakest 5 Focus' vs 'All Tested Tags' and click any student to assign their PBD grade.");
    } catch (err) {
        alert("❌ Failed to load demo results: " + err.message);
    } finally {
        seedDemoResultsBtn.disabled = false;
        seedDemoResultsBtn.textContent = "⚡ Load Demo Class Results";
    }
});

clearDemoResultsBtn.addEventListener("click", async () => {
    const demoOnes = allResultsCache.filter((r) => r.isDemo === true);
    if (demoOnes.length === 0) {
        alert("No demo records found to clear.");
        return;
    }
    if (!confirm(`Delete ${demoOnes.length} demo student result(s)? Real student submissions will NOT be touched.`)) return;

    clearDemoResultsBtn.disabled = true;
    try {
        for (const r of demoOnes) {
            await DB.deleteResult(r.id);
        }
        await refreshCloudData();
        alert("🗑️ Demo results cleared.");
    } catch (err) {
        alert("❌ Clear failed: " + err.message);
    } finally {
        clearDemoResultsBtn.disabled = false;
    }
});

// ================= 8. 界面升级联动：滑出抽屉 + Auto-Pick 弹窗 + 双标签 + 3步引导 + 数字动效 =================
function animateMetricValue(el, targetNum, suffix = "") {
    if (!el) return;
    const end = Number(targetNum) || 0;
    const duration = 420;
    const startTime = performance.now();

    function step(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(eased * end);
        el.textContent = `${current}${suffix}`;
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

function syncWorkflowBar(viewId) {
    const steps = document.querySelectorAll(".wf-step");
    steps.forEach((btn) => {
        const stepNum = btn.dataset.wfStep;
        const isActive =
            (stepNum === "1" && (viewId === "view-bank" || viewId === "view-ai-gen" || viewId === "view-custom")) ||
            (stepNum === "3" && viewId === "view-analytics");
        btn.classList.toggle("active", isActive);
    });
}

// 题库页内部双标签切换 (Cloud Question Bank | Published PINs)
function switchBankTab(tabName) {
    const tabsWrap = document.getElementById("bank-tabs-bar");
    tabsWrap?.querySelectorAll(".bank-tab").forEach((t) => {
        t.classList.toggle("active", t.dataset.bankTab === tabName);
    });
    document.getElementById("bank-pane-list")?.classList.toggle("active", tabName === "list");
    document.getElementById("bank-pane-pins")?.classList.toggle("active", tabName === "pins");
}

document.getElementById("bank-tabs-bar")?.addEventListener("click", (e) => {
    const tab = e.target.closest(".bank-tab");
    if (!tab) return;
    switchBankTab(tab.dataset.bankTab);
});

// 顶部 3 步引导条点击跳转
document.querySelectorAll(".wf-step").forEach((btn) => {
    btn.addEventListener("click", () => {
        const target = btn.dataset.wfTarget;
        if (target === "pins") {
            switchActiveView("view-bank");
            switchBankTab("pins");
            document.querySelectorAll(".wf-step").forEach((s) => s.classList.toggle("active", s.dataset.wfStep === "2"));
        } else if (target === "view-bank") {
            switchActiveView("view-bank");
            switchBankTab("list");
        } else if (target) {
            switchActiveView(target);
        }
    });
});

document.getElementById("hide-workflow-btn")?.addEventListener("click", () => {
    document.getElementById("workflow-guide-bar")?.classList.add("hidden");
});

// 右侧滑出试卷抽屉 (Slide-over Drawer) 开关
const paperDrawerOverlay = document.getElementById("paper-drawer-overlay");
const openPaperDrawerBtn = document.getElementById("open-paper-drawer-btn");
const closePaperDrawerBtn = document.getElementById("close-paper-drawer-btn");

function openPaperDrawer() {
    paperDrawerOverlay?.classList.add("open");
}

function closePaperDrawer() {
    paperDrawerOverlay?.classList.remove("open");
}

openPaperDrawerBtn?.addEventListener("click", openPaperDrawer);
closePaperDrawerBtn?.addEventListener("click", closePaperDrawer);
paperDrawerOverlay?.addEventListener("click", (e) => {
    if (e.target === paperDrawerOverlay) closePaperDrawer();
});

// Auto-Pick 弹窗开关
const autopickModal = document.getElementById("autopick-modal");
const openAutopickBtn = document.getElementById("open-autopick-btn");
const closeAutopickModalBtn = document.getElementById("close-autopick-modal-btn");

openAutopickBtn?.addEventListener("click", () => autopickModal?.classList.add("show"));
document.getElementById("drawer-autopick-shortcut")?.addEventListener("click", () => {
    closePaperDrawer();
    autopickModal?.classList.add("show");
});
closeAutopickModalBtn?.addEventListener("click", () => autopickModal?.classList.remove("show"));
autopickModal?.addEventListener("click", (e) => {
    if (e.target === autopickModal) autopickModal.classList.remove("show");
});

// 按 Esc 键顺手关抽屉或 Auto-Pick 弹窗
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        closePaperDrawer();
        autopickModal?.classList.remove("show");
    }
});

// 自动同步右上角 Test Paper 数量角标（带跳动微动效）
const drawerCartBadgeEl = document.getElementById("drawer-cart-badge");
if (cartCountEl && drawerCartBadgeEl) {
    const syncCartBadge = () => {
        const num = parseInt(cartCountEl.textContent, 10) || 0;
        drawerCartBadgeEl.textContent = num;
        if (openPaperDrawerBtn) {
            openPaperDrawerBtn.classList.remove("badge-pop");
            void openPaperDrawerBtn.offsetWidth;
            openPaperDrawerBtn.classList.add("badge-pop");
        }
    };
    new MutationObserver(syncCartBadge).observe(cartCountEl, { childList: true, characterData: true, subtree: true });
}

// 自动同步 Published PINs 标签上的数量
const publishedPinsCountEl = document.getElementById("published-pins-count");
if (publishedTestsListEl && publishedPinsCountEl) {
    const syncPinsCount = () => {
        publishedPinsCountEl.textContent = publishedTestsListEl.querySelectorAll(".pin-card").length;
    };
    new MutationObserver(syncPinsCount).observe(publishedTestsListEl, { childList: true, subtree: true });
}

// 弹出 PIN 成功框时自动收起滑出抽屉
if (pinModal) {
    new MutationObserver(() => {
        if (pinModal.classList.contains("show")) closePaperDrawer();
    }).observe(pinModal, { attributes: true, attributeFilter: ["class"] });
}

// 点完 Tools 下拉菜单里的按钮后自动收起菜单
const bankToolsDropdown = document.getElementById("bank-tools-dropdown");
bankToolsDropdown?.querySelectorAll(".dropdown-item").forEach((item) => {
    item.addEventListener("click", () => bankToolsDropdown.removeAttribute("open"));
});

// 科目分段胶囊 (Mathematics | Science) 与原 select 同步
const subjectPillWrap = document.getElementById("analytics-subject-pills");
subjectPillWrap?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    const chosenSub = btn.dataset.subjectTab;
    subjectPillWrap.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
    });
    if (analyticsSubjectFilterEl && analyticsSubjectFilterEl.value !== chosenSub) {
        analyticsSubjectFilterEl.value = chosenSub;
        analyticsSubjectFilterEl.dispatchEvent(new Event("change"));
    }
});

// 右侧诊断面板标签页切换 (Radar | All Topics)
const diagTabWrap = document.getElementById("diag-panel-tabs");
diagTabWrap?.addEventListener("click", (e) => {
    const tab = e.target.closest(".panel-tab");
    if (!tab) return;
    const mode = tab.dataset.diagTab;

    diagTabWrap.querySelectorAll(".panel-tab").forEach((t) => t.classList.toggle("active", t === tab));
    document.getElementById("diag-pane-radar")?.classList.toggle("active", mode === "radar");
    document.getElementById("diag-pane-topics")?.classList.toggle("active", mode === "topics");

    if (mode === "radar" && radarChartInstance) {
        requestAnimationFrame(() => radarChartInstance.resize());
    }
});

// 点完 Demo Tools 下拉菜单中的按钮后自动收起菜单
const analyticsToolsDropdown = document.getElementById("analytics-tools-dropdown");
analyticsToolsDropdown?.querySelectorAll(".dropdown-item").forEach((item) => {
    item.addEventListener("click", () => analyticsToolsDropdown.removeAttribute("open"));
});

// ================= 9. Dual-AI 弹窗联动 & Custom Question 实时预览 =================
const aiConfigModal = document.getElementById("ai-config-modal");
const aiPublishModal = document.getElementById("ai-publish-modal");

document.getElementById("open-ai-config-btn")?.addEventListener("click", () => aiConfigModal?.classList.add("show"));
document.getElementById("close-ai-config-btn")?.addEventListener("click", () => aiConfigModal?.classList.remove("show"));
aiConfigModal?.addEventListener("click", (e) => {
    if (e.target === aiConfigModal) aiConfigModal.classList.remove("show");
});

document.getElementById("open-ai-publish-btn")?.addEventListener("click", () => aiPublishModal?.classList.add("show"));
document.getElementById("close-ai-publish-btn")?.addEventListener("click", () => aiPublishModal?.classList.remove("show"));
aiPublishModal?.addEventListener("click", (e) => {
    if (e.target === aiPublishModal) aiPublishModal.classList.remove("show");
});

// 同步 Dual-AI 右上角按钮上的勾选数量角标
const aiSelectedBadgeEl = document.getElementById("ai-selected-badge");
if (aiSelectedCountEl && aiSelectedBadgeEl) {
    const syncAiBadge = () => {
        aiSelectedBadgeEl.textContent = aiSelectedCountEl.textContent || "0";
    };
    new MutationObserver(syncAiBadge).observe(aiSelectedCountEl, { childList: true, characterData: true, subtree: true });
}

// 生成完成或发布完成后自动收起对应弹窗
if (aiGenBtn) {
    new MutationObserver(() => {
        if (!aiGenBtn.disabled && aiConfigModal?.classList.contains("show")) {
            aiConfigModal.classList.remove("show");
        }
    }).observe(aiGenBtn, { attributes: true, attributeFilter: ["disabled"] });
}

[approveAddCartBtn, approveAndPublishBtn, approveOnlyBtn].forEach((btn) => {
    btn?.addEventListener("click", () => {
        setTimeout(() => aiPublishModal?.classList.remove("show"), 300);
    });
});

// Custom Question 实时预览联动
function updateCustomLivePreview() {
    const prevSub = document.getElementById("prev-subject");
    const prevDiff = document.getElementById("prev-diff");
    const prevQ = document.getElementById("prev-question");
    const prevExp = document.getElementById("prev-exp");
    if (!prevQ) return;

    prevSub.textContent = document.getElementById("q-subject")?.value || "Mathematics";
    prevDiff.textContent = document.getElementById("q-difficulty")?.value || "Medium";

    const qTextVal = document.getElementById("q-text")?.value.trim();
    prevQ.textContent = qTextVal || "Your question text will appear here as you type...";

    const correctIdx = parseInt(document.getElementById("q-correct")?.value || "0", 10);
    ["opt-A", "opt-B", "opt-C", "opt-D"].forEach((id, idx) => {
        const optEl = document.getElementById(`prev-opt-${idx}`);
        if (!optEl) return;
        const val = document.getElementById(id)?.value.trim();
        const letters = ["Option A", "Option B", "Option C", "Option D"];
        optEl.querySelector(".opt-val").textContent = val || letters[idx];
        optEl.classList.toggle("is-correct", idx === correctIdx);
    });

    const expVal = document.getElementById("q-explanation")?.value.trim();
    prevExp.textContent = expVal || "Students will see your step-by-step explanation after submitting.";
}

["q-subject", "q-difficulty", "q-text", "opt-A", "opt-B", "opt-C", "opt-D", "q-correct", "q-explanation"].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener("input", updateCustomLivePreview);
    el?.addEventListener("change", updateCustomLivePreview);
});
createForm?.addEventListener("reset", () => setTimeout(updateCustomLivePreview, 50));
updateCustomLivePreview();

// ================= 10. 系统设置 (EN/BM 双语 + 深浅/系统主题 + PDF 抬头) & 一键导出 A4 PDF =================
const SETTINGS_KEY = "edusphere_teacher_settings";
let teacherSettings = {
    lang: "en",
    theme: "light",
    showGuide: true,
    schoolName: "EduSphere Primary STEM School",
    deptName: "KSSR Standard 6 Diagnostic & PBD Assessment Unit"
};

try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (saved) teacherSettings = { ...teacherSettings, ...saved };
} catch {}

// EN / BM 双语词典（覆盖导航、标题、按钮与核心标签）
const I18N_MAP = {
    en: {
        navBank: "Question Bank & Build",
        navAi: "Dual-AI Generator",
        navCustom: "Custom Question",
        navAnalytics: "Class Analytics",
        settingsBtn: "⚙️ Settings",
        logoutBtn: "Sign Out",
        wfLabel: "Quick Guide",
        wf1: "Build or AI Generate Test",
        wf2: "Share 6-Digit PIN",
        wf3: "Diagnose & PBD Grade",
        bankTitle: "Question Bank & Assessment Builder",
        aiTitle: "Dual-AI Test Generator & Teacher Review",
        customTitle: "Create Teacher Custom Question",
        analyticsTitle: "Class Diagnostic & PBD Grading",
        exportClassPdf: "📄 Export Class PDF",
        exportStudentPdf: "📄 Export PDF",
        tableTitle: "🎓 Student PBD Grading Table",
        diagTitle: "Class Diagnostic Overview",
        kpiSub: "Submissions Analyzed",
        kpiAvg: "Class Average",
        kpiWeak: "Weakest KSSR Topic",
        kpiStrong: "Strongest KSSR Topic"
    },
    bm: {
        navBank: "Bank Soalan & Bina Ujian",
        navAi: "Penjana Dual-AI",
        navCustom: "Soalan Tersuai Guru",
        navAnalytics: "Analisis Kelas & PBD",
        settingsBtn: "⚙️ Tetapan",
        logoutBtn: "Log Keluar",
        wfLabel: "Panduan Ringkas",
        wf1: "Bina / Jana Soalan AI",
        wf2: "Kongsi PIN 6-Digit",
        wf3: "Diagnosis & Tahap PBD",
        bankTitle: "Bank Soalan & Pembina Penilaian",
        aiTitle: "Penjana Ujian Dual-AI & Semakan Guru",
        customTitle: "Cipta Soalan Tersuai Guru",
        analyticsTitle: "Diagnosis Kelas & Penilaian PBD",
        exportClassPdf: "📄 Eksport PDF Kelas",
        exportStudentPdf: "📄 Eksport PDF",
        tableTitle: "🎓 Rekod & Penilaian PBD Murid",
        diagTitle: "Ringkasan Diagnosis Kelas",
        kpiSub: "Penyerahan Dianalisis",
        kpiAvg: "Purata Kelas",
        kpiWeak: "Topik KSSR Terlemah",
        kpiStrong: "Topik KSSR Terbaik"
    }
};

function applyThemeSetting(mode) {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = mode === "dark" || (mode === "system" && prefersDark);
    document.body.classList.toggle("theme-dark", isDark);
}

window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (teacherSettings.theme === "system") applyThemeSetting("system");
});

function applyLanguageSetting(lang) {
    const t = I18N_MAP[lang] || I18N_MAP.en;
    const setNav = (view, icon, text) => {
        const el = document.querySelector(`.nav-item[data-view="${view}"] .nav-text`);
        if (el) el.innerHTML = `<span class="nav-icon">${icon}</span> ${text}`;
    };
    setNav("view-bank", "📚", t.navBank);
    setNav("view-ai-gen", "✨", t.navAi);
    setNav("view-custom", "✏️", t.navCustom);
    setNav("view-analytics", "📊", t.navAnalytics);

    const setText = (sel, txt) => {
        const el = document.querySelector(sel);
        if (el) el.textContent = txt;
    };
    setText("#open-settings-btn", t.settingsBtn);
    setText("#logout-btn", t.logoutBtn);
    setText(".workflow-label span:last-child", t.wfLabel);
    setText('#view-bank h1', t.bankTitle);
    setText('#view-ai-gen h1', t.aiTitle);
    setText('#view-custom h1', t.customTitle);
    setText('#view-analytics h1', t.analyticsTitle);
    setText("#export-class-pdf-btn", t.exportClassPdf);
    setText("#export-student-pdf-btn", t.exportStudentPdf);
    setText(".split-table-card .card-title", t.tableTitle);
    setText(".split-diag-card .card-title", t.diagTitle);

    const wfSteps = document.querySelectorAll(".wf-step");
    if (wfSteps[0]) wfSteps[0].innerHTML = `<span class="wf-num">1</span> ${t.wf1}`;
    if (wfSteps[1]) wfSteps[1].innerHTML = `<span class="wf-num">2</span> ${t.wf2}`;
    if (wfSteps[2]) wfSteps[2].innerHTML = `<span class="wf-num">3</span> ${t.wf3}`;

    const kpiLabels = document.querySelectorAll("#view-analytics .kpi-label");
    if (kpiLabels[0]) kpiLabels[0].textContent = t.kpiSub;
    if (kpiLabels[1]) kpiLabels[1].textContent = t.kpiAvg;
    if (kpiLabels[2]) kpiLabels[2].textContent = t.kpiWeak;
    if (kpiLabels[3]) kpiLabels[3].textContent = t.kpiStrong;
}

function applyAllSettings() {
    applyThemeSetting(teacherSettings.theme);
    applyLanguageSetting(teacherSettings.lang);
    document.getElementById("workflow-guide-bar")?.classList.toggle("hidden", !teacherSettings.showGuide);
}

// Settings 弹窗交互
const settingsModal = document.getElementById("settings-modal");
let draftLang = teacherSettings.lang;
let draftTheme = teacherSettings.theme;

function syncSettingsModalUI() {
    draftLang = teacherSettings.lang;
    draftTheme = teacherSettings.theme;
    document.querySelectorAll("#setting-lang-group .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.lang === draftLang);
    });
    document.querySelectorAll("#setting-theme-group .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.theme === draftTheme);
    });
    const guideChk = document.getElementById("setting-show-guide");
    if (guideChk) guideChk.checked = Boolean(teacherSettings.showGuide);
    const schoolIn = document.getElementById("setting-school-name");
    if (schoolIn) schoolIn.value = teacherSettings.schoolName || "";
    const deptIn = document.getElementById("setting-dept-name");
    if (deptIn) deptIn.value = teacherSettings.deptName || "";
}

document.getElementById("open-settings-btn")?.addEventListener("click", () => {
    syncSettingsModalUI();
    settingsModal?.classList.add("show");
});
document.getElementById("close-settings-btn")?.addEventListener("click", () => settingsModal?.classList.remove("show"));
settingsModal?.addEventListener("click", (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove("show");
});

document.getElementById("setting-lang-group")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    draftLang = btn.dataset.lang;
    document.querySelectorAll("#setting-lang-group .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
});

document.getElementById("setting-theme-group")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    draftTheme = btn.dataset.theme;
    document.querySelectorAll("#setting-theme-group .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    applyThemeSetting(draftTheme);
});

document.getElementById("save-settings-btn")?.addEventListener("click", () => {
    teacherSettings = {
        lang: draftLang,
        theme: draftTheme,
        showGuide: Boolean(document.getElementById("setting-show-guide")?.checked),
        schoolName: document.getElementById("setting-school-name")?.value.trim() || "EduSphere Primary STEM School",
        deptName: document.getElementById("setting-dept-name")?.value.trim() || "KSSR Standard 6 Diagnostic & PBD Assessment Unit"
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(teacherSettings));
    applyAllSettings();
    settingsModal?.classList.remove("show");
});

// 点顶部引导条的 ✕ 时同步更新设置状态
document.getElementById("hide-workflow-btn")?.addEventListener("click", () => {
    teacherSettings.showGuide = false;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(teacherSettings));
});

// 初始化应用保存的设置
applyAllSettings();

// -------------------- 一键导出 A4 PDF 通用打印引擎 --------------------
function openPrintReportWindow(docTitle, bodyHtml) {
    const win = window.open("", "_blank", "width=960,height=840");
    if (!win) {
        alert("⚠️ Please allow pop-ups in your browser to export the PDF report.");
        return;
    }
    const printedAt = new Date().toLocaleString("en-MY", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
    win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(docTitle)}</title>
<style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; background: #e2e8f0; color: #0f172a; font-size: 11.5px; line-height: 1.45; }
    .a4-sheet { max-width: 820px; margin: 20px auto; background: #ffffff; padding: 26px 30px; border-radius: 10px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14); }
    @media print {
        body { background: #ffffff; }
        .a4-sheet { max-width: none; margin: 0; padding: 0; border-radius: 0; box-shadow: none; }
    }
    .pdf-header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
    .school-name { font-size: 17px; font-weight: 700; color: #0f172a; }
    .dept-name { font-size: 11px; color: #475569; margin-top: 2px; }
    .doc-badge { font-size: 10.5px; font-weight: 700; color: #4338ca; background: #eef2ff; border: 1px solid #c7d2fe; padding: 4px 10px; border-radius: 99px; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 13px; margin-bottom: 14px; font-size: 11px; }
    .kpi-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
    .kpi-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 11px; background: #ffffff; }
    .kpi-box.alert { background: #fef2f2; border-color: #fecaca; }
    .kpi-box.good { background: #ecfdf5; border-color: #a7f3d0; }
    .kpi-t { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.4px; }
    .kpi-v { font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .kpi-s { font-size: 10px; color: #64748b; margin-top: 1px; }
    .section-title { font-size: 12.5px; font-weight: 700; color: #0f172a; margin: 14px 0 8px; border-left: 3.5px solid #4f46e5; padding-left: 8px; }
    .diag-grid { display: grid; grid-template-columns: 1fr 1.15fr; gap: 14px; align-items: start; margin-bottom: 12px; }
    .radar-box { text-align: center; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #ffffff; }
    .radar-box img { max-width: 100%; max-height: 235px; height: auto; }
    .bar-row { margin-bottom: 7px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 600; margin-bottom: 3px; }
    .bar-bg { width: 100%; height: 7px; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .bar-fg { height: 100%; border-radius: 99px; }
    .tp-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 12px; }
    .tp-cell { border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 6px; text-align: center; background: #f8fafc; }
    .tp-cell.has-val { background: #eef2ff; border-color: #a5b4fc; }
    .tp-name { font-size: 10px; font-weight: 700; color: #475569; }
    .tp-cnt { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .action-box { background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 10px 13px; margin-bottom: 12px; font-size: 11px; color: #78350f; }
    .action-box strong { color: #92400e; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
    .pill { display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 10px; font-weight: 700; }
    .pill-good { background: #dcfce7; color: #166534; }
    .pill-warn { background: #fef3c7; color: #92400e; }
    .pill-bad { background: #fee2e2; color: #991b1b; }
    .pbd-box { background: #ecfdf5; border: 1.5px solid #6ee7b7; border-radius: 8px; padding: 11px 14px; margin-top: 12px; }
    .weak { color: #dc2626; font-weight: 700; }
    .good { color: #059669; font-weight: 700; }
    .footer-sign { margin-top: 24px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 10.5px; color: #475569; page-break-inside: avoid; }
    .sign-line { border-top: 1px solid #64748b; width: 210px; padding-top: 4px; text-align: center; }
</style>
</head>
<body>
    <div class="a4-sheet">
        <div class="pdf-header">
            <div>
                <div class="school-name">${escapeHtml(teacherSettings.schoolName)}</div>
                <div class="dept-name">${escapeHtml(teacherSettings.deptName)}</div>
            </div>
            <div class="doc-badge">KSSR PBD Diagnostic Report</div>
        </div>
        ${bodyHtml}
        <div class="footer-sign">
            <div>Generated via EduSphere • ${escapeHtml(printedAt)}</div>
            <div class="sign-line">Teacher Signature (${escapeHtml(currentUserProfile?.name || "Teacher")})</div>
        </div>
    </div>
    <script>window.onload = () => { setTimeout(() => { window.print(); }, 300); };<\/script>
</body>
</html>`);
    win.document.close();
}

// 入口 A：导出单个学生 PBD 个人诊断报告（含雷达图）
document.getElementById("export-student-pdf-btn")?.addEventListener("click", () => {
    const rec = allResultsCache.find((r) => r.id === activeEvalResultId);
    if (!rec) return;

    const pct = Math.round(Number(rec.percentage) || 0);
    const refPbd = getSuggestedPbd(pct);
    const finalTp = selectedEvalTp || rec.teacherPbd || `${refPbd.tp} (System Ref)`;
    const remark = evalTeacherRemarkEl?.value.trim() || rec.teacherRemark || "Keep up the consistent effort and review weaker KSSR topics.";
    const radarImgUrl = studentRadarCanvasEl ? studentRadarCanvasEl.toDataURL("image/png") : "";

    const tagRows = Object.entries(rec.tagScores || {})
        .filter(([, s]) => (Number(s.total) || 0) > 0)
        .map(([tag, s]) => {
            const p = Math.round((s.correct / s.total) * 100);
            const clsAvg = currentClassAvgByTag[tag] !== undefined ? `${currentClassAvgByTag[tag]}%` : "—";
            const status = p < 65 ? '<span class="weak">Needs Focus</span>' : p >= 80 ? '<span class="good">Mastered</span>' : "Developing";
            return `<tr><td>${escapeHtml(tag)}</td><td>${s.correct}/${s.total}</td><td><strong>${p}%</strong></td><td>${clsAvg}</td><td>${status}</td></tr>`;
        })
        .join("");

    const bodyHtml = `
        <div class="meta-grid">
            <div class="meta-item"><strong>Student Name:</strong> ${escapeHtml(rec.studentName || "Student")}</div>
            <div class="meta-item"><strong>Class:</strong> ${escapeHtml(rec.studentClass || "Standard 6")}</div>
            <div class="meta-item"><strong>Assessment:</strong> ${escapeHtml(rec.testTitle || "Diagnostic Test")} (#${escapeHtml(rec.pin || "N/A")})</div>
            <div class="meta-item"><strong>Subject & Score:</strong> ${escapeHtml(rec.subject)} — <strong>${rec.score ?? 0}/${rec.totalQuestions ?? 0} (${pct}%)</strong></div>
        </div>
        ${radarImgUrl ? `<div class="section-title">Individual Competency Radar (Student vs. Class Average)</div><div class="radar-box"><img src="${radarImgUrl}" alt="Student Radar Chart"></div>` : ""}
        <div class="section-title">KSSR Topic Mastery Breakdown</div>
        <table>
            <thead><tr><th>KSSR Topic</th><th>Correct</th><th>Accuracy</th><th>Class Avg</th><th>Status</th></tr></thead>
            <tbody>${tagRows || '<tr><td colspan="5">No topic breakdown recorded.</td></tr>'}</tbody>
        </table>
        <div class="pbd-box">
            <div style="font-size:13px; font-weight:700; color:#065f46; margin-bottom:4px;">
                Official PBD Tahap Penguasaan: ${escapeHtml(finalTp)} ${getPbdLabel(finalTp) ? `(${escapeHtml(getPbdLabel(finalTp))})` : ""}
            </div>
            <div><strong>Teacher Remark:</strong> ${escapeHtml(remark)}</div>
        </div>
    `;
    openPrintReportWindow(`PBD_Report_${rec.studentName || "Student"}`, bodyHtml);
});

// 入口 B：导出当前筛选结果（班级 / 单次测验）的完整诊断分析报告 PDF
document.getElementById("export-class-pdf-btn")?.addEventListener("click", () => {
    const subject = analyticsSubjectFilterEl.value;
    const selectedClass = analyticsClassFilterEl?.value || "ALL";
    const selectedTestKey = analyticsTestFilterEl.value;
    const selectedTestLabel = analyticsTestFilterEl.options[analyticsTestFilterEl.selectedIndex]?.text || "All Assessments";

    const filtered = allResultsCache.filter((r) => {
        if (r.subject !== subject) return false;
        if (selectedClass !== "ALL" && (r.studentClass || "Unassigned") !== selectedClass) return false;
        if (selectedTestKey !== "ALL" && (r.pin || r.testTitle || "General") !== selectedTestKey) return false;
        return true;
    });

    if (filtered.length === 0) {
        alert("⚠️ No student records in the current filter to export.");
        return;
    }

    const totalStudents = filtered.length;
    const avgPct = Math.round(filtered.reduce((s, r) => s + (Number(r.percentage) || 0), 0) / totalStudents);
    const passCount = filtered.filter((r) => (Number(r.percentage) || 0) >= 50).length;
    const passRate = Math.round((passCount / totalStudents) * 100);
    const needHelpList = filtered.filter((r) => (Number(r.percentage) || 0) < 60);

    // 1. 统计 PBD 等级分布 (TP 1 - TP 6)
    const tpCounts = { "TP 1": 0, "TP 2": 0, "TP 3": 0, "TP 4": 0, "TP 5": 0, "TP 6": 0 };
    filtered.forEach((r) => {
        const tp = r.teacherPbd || getSuggestedPbd(Math.round(Number(r.percentage) || 0)).tp;
        if (tpCounts[tp] !== undefined) tpCounts[tp]++;
    });
    const tpGridHtml = Object.entries(tpCounts)
        .map(([tp, cnt]) => `<div class="tp-cell ${cnt > 0 ? "has-val" : ""}"><div class="tp-name">${tp}</div><div class="tp-cnt">${cnt}</div></div>`)
        .join("");

    // 2. 统计各 KSSR 单元全班掌握率（由低到高排序）
    const tagAgg = {};
    filtered.forEach((r) => {
        Object.entries(r.tagScores || {}).forEach(([tag, st]) => {
            if (!tagAgg[tag]) tagAgg[tag] = { correct: 0, total: 0 };
            tagAgg[tag].correct += Number(st.correct) || 0;
            tagAgg[tag].total += Number(st.total) || 0;
        });
    });
    const topicStats = Object.entries(tagAgg)
        .filter(([, s]) => s.total > 0)
        .map(([tag, s]) => ({ tag, correct: s.correct, total: s.total, pct: Math.round((s.correct / s.total) * 100) }))
        .sort((a, b) => a.pct - b.pct);

    const topicBarsHtml = topicStats
        .map((t) => {
            const color = t.pct < 65 ? "#dc2626" : t.pct >= 80 ? "#059669" : "#d97706";
            return `
                <div class="bar-row">
                    <div class="bar-head">
                        <span>${t.pct < 65 ? "⚠️ " : ""}${escapeHtml(t.tag)}</span>
                        <span style="color:${color};">${t.pct}% (${t.correct}/${t.total})</span>
                    </div>
                    <div class="bar-bg"><div class="bar-fg" style="width:${t.pct}%; background:${color};"></div></div>
                </div>`;
        })
        .join("");

    // 抓取当前全班雷达图图片
    const classRadarImg = radarCanvasEl && radarCanvasEl.style.display !== "none" ? radarCanvasEl.toDataURL("image/png") : "";

    // 3. 教学行动建议与补习预警名单
    const priorityTopics = topicStats.filter((t) => t.pct < 65).slice(0, 3).map((t) => `${t.tag} (${t.pct}%)`);
    const helpNames = needHelpList.map((r) => `${r.studentName || "Student"} (${Math.round(Number(r.percentage) || 0)}%)`);
    const actionBoxHtml = `
        <div class="action-box">
            <div><strong>🎯 Priority Topics to Re-teach (&lt; 65%):</strong> ${priorityTopics.length ? escapeHtml(priorityTopics.join(", ")) : "None — all tested topics are above 65%!"}</div>
            <div style="margin-top:4px;"><strong>🚨 Students Requiring Remedial Support (&lt; 60%):</strong> ${helpNames.length ? escapeHtml(helpNames.join(", ")) : "None — all students scored 60% and above."}</div>
        </div>`;

    // 4. 学生明细表（按分数从低到高排，方便老师优先关注需要帮扶的学生）
    const sortedStudents = [...filtered].sort((a, b) => (Number(a.percentage) || 0) - (Number(b.percentage) || 0));
    const rowsHtml = sortedStudents
        .map((r, idx) => {
            const pct = Math.round(Number(r.percentage) || 0);
            const ref = getSuggestedPbd(pct);
            const scoreCls = pct < 50 ? "pill-bad" : pct >= 80 ? "pill-good" : "pill-warn";
            const entries = Object.entries(r.tagScores || {}).filter(([, s]) => (s.total || 0) > 0);
            let weakest = "—";
            if (entries.length) {
                entries.sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total);
                weakest = `${entries[0][0]} (${Math.round((entries[0][1].correct / entries[0][1].total) * 100)}%)`;
            }
            const pbdHtml = r.teacherPbd
                ? `<span class="pill pill-good">${escapeHtml(r.teacherPbd)}</span>`
                : `<span class="pill pill-warn">Ref: ${ref.tp}</span>`;

            return `<tr>
                <td>${idx + 1}</td>
                <td><strong>${escapeHtml(r.studentName || "Student")}</strong></td>
                <td><span class="pill ${scoreCls}">${r.score ?? 0}/${r.totalQuestions ?? 0} (${pct}%)</span></td>
                <td class="weak">${escapeHtml(weakest)}</td>
                <td>${pbdHtml}</td>
            </tr>`;
        })
        .join("");

    const bodyHtml = `
        <div class="meta-grid">
            <div><strong>Subject:</strong> ${escapeHtml(subject)} (Standard 6 KSSR)</div>
            <div><strong>Class:</strong> ${selectedClass === "ALL" ? "All Classes" : "Class " + escapeHtml(selectedClass)}</div>
            <div><strong>Assessment:</strong> ${escapeHtml(selectedTestLabel)}</div>
            <div><strong>Class Avg Ref Band:</strong> ${getSuggestedPbd(avgPct).tp} (${getSuggestedPbd(avgPct).label})</div>
        </div>

        <div class="kpi-strip">
            <div class="kpi-box"><div class="kpi-t">Students Tested</div><div class="kpi-v">${totalStudents}</div><div class="kpi-s">Records analyzed</div></div>
            <div class="kpi-box"><div class="kpi-t">Class Average</div><div class="kpi-v">${avgPct}%</div><div class="kpi-s">Ref: ${getSuggestedPbd(avgPct).tp}</div></div>
            <div class="kpi-box good"><div class="kpi-t">Pass Rate (≥50%)</div><div class="kpi-v" style="color:#059669;">${passRate}%</div><div class="kpi-s">${passCount}/${totalStudents} passed</div></div>
            <div class="kpi-box alert"><div class="kpi-t">Need Support (&lt;60%)</div><div class="kpi-v" style="color:#dc2626;">${needHelpList.length}</div><div class="kpi-s">Remedial priority</div></div>
        </div>

        <div class="section-title">1. Class Competency Overview (Radar & KSSR Topic Mastery)</div>
        <div class="diag-grid">
            <div class="radar-box">
                <div style="font-size:10.5px; font-weight:700; color:#475569; margin-bottom:4px;">Class Average Radar</div>
                ${classRadarImg ? `<img src="${classRadarImg}" alt="Class Radar">` : '<div style="padding:30px; color:#94a3b8;">Radar chart unavailable</div>'}
            </div>
            <div>${topicBarsHtml || '<div style="color:#94a3b8;">No topic breakdown available.</div>'}</div>
        </div>

        <div class="section-title">2. PBD Band Distribution (TP 1 – TP 6) & Teaching Action Plan</div>
        <div class="tp-grid">${tpGridHtml}</div>
        ${actionBoxHtml}

        <div class="section-title">3. Student Performance Roster (Sorted: Lowest to Highest)</div>
        <table>
            <thead><tr><th style="width:32px;">#</th><th>Student Name</th><th style="width:110px;">Score</th><th>Weakest KSSR Topic</th><th style="width:95px;">PBD Band</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
        </table>
    `;
    openPrintReportWindow(`Class_Diagnostic_Report_${subject}`, bodyHtml);
});

// ==================== UX 升级：智能箭头引导（首访 + 无操作提醒）+ 底部悬浮组卷条 ====================
const BANK_GUIDE_SEEN_KEY = "edusphere_bank_guide_seen_v1";
const bankUxState = {
    prevCartCount: 0,
    lastCartCount: 0,
    lastLockedSubject: "",
    idleTimer: null,
    idleZeroShownThisSession: false,
    idlePaperShownForCount: 0,
    coachmarkMode: "both",
    autoPickBtn: null,
    testPaperBtn: null
};

function getBankActionButtons() {
    const bankView = document.getElementById("view-bank");
    if (!bankView) return { autoPickBtn: null, testPaperBtn: null };

    if (!bankUxState.autoPickBtn || !document.body.contains(bankUxState.autoPickBtn)) {
        const btns = Array.from(bankView.querySelectorAll("button"));
        bankUxState.autoPickBtn =
            bankView.querySelector('[id*="autopick" i], [id*="auto-pick" i], .btn-autopick-trigger') ||
            btns.find((b) => /auto-?pick/i.test(b.textContent)) ||
            null;
    }

    if (!bankUxState.testPaperBtn || !document.body.contains(bankUxState.testPaperBtn)) {
        const btns = Array.from(bankView.querySelectorAll("button"));
        bankUxState.testPaperBtn =
            bankView.querySelector('[id*="open-cart" i], [id*="test-paper" i], [id*="paper-btn" i], [id*="cart-btn" i]') ||
            btns.find((b) => /(test|math|science).*paper|kertas/i.test(b.textContent) && !b.dataset.removeCart) ||
            null;
    }

    if (bankUxState.autoPickBtn) {
        bankUxState.autoPickBtn.classList.add("ux-autopick-enhanced");
    }
    return {
        autoPickBtn: bankUxState.autoPickBtn,
        testPaperBtn: bankUxState.testPaperBtn
    };
}

function isBankViewActiveAndClear() {
    const bankView = document.getElementById("view-bank");
    if (!bankView) return false;
    const isVisible = window.getComputedStyle(bankView).display !== "none";
    const hasOpenModal = Boolean(
        document.querySelector(".modal-overlay.show, .modal-overlay.open, .drawer-overlay.open, .drawer-overlay.show")
    );
    return isVisible && !hasOpenModal;
}

function positionBankCoachmark(mode = "both") {
    const card = document.getElementById("bank-ux-coachmark");
    if (!card) return false;
    const { autoPickBtn, testPaperBtn } = getBankActionButtons();
    const targetA = mode === "paper" ? testPaperBtn || autoPickBtn : autoPickBtn || testPaperBtn;
    const targetB = mode === "paper" ? targetA : testPaperBtn || targetA;
    if (!targetA) return false;

    const r1 = targetA.getBoundingClientRect();
    const r2 = (targetB || targetA).getBoundingClientRect();
    if (r1.width === 0 && r2.width === 0) return false;

    const anchorX = (Math.min(r1.left, r2.left) + Math.max(r1.right, r2.right)) / 2;
    const topPos = Math.max(r1.bottom, r2.bottom) + 15;
    const cardWidth = Math.min(325, window.innerWidth - 24);
    const cardLeft = Math.min(window.innerWidth - cardWidth - 16, Math.max(16, anchorX - cardWidth / 2));
    const arrowLeft = Math.min(cardWidth - 24, Math.max(24, anchorX - cardLeft));

    card.style.top = `${Math.round(topPos)}px`;
    card.style.left = `${Math.round(cardLeft)}px`;
    card.style.setProperty("--arrow-left", `${Math.round(arrowLeft)}px`);
    return true;
}

function hideBankCoachmark(markSeen = false) {
    const card = document.getElementById("bank-ux-coachmark");
    if (card) card.classList.remove("show");
    if (markSeen) {
        try { localStorage.setItem(BANK_GUIDE_SEEN_KEY, "1"); } catch (_) {}
    }
}

function flashBankActionSpotlight(mode = "both") {
    const { autoPickBtn, testPaperBtn } = getBankActionButtons();
    const targets = mode === "paper" ? [testPaperBtn] : [autoPickBtn, testPaperBtn];
    targets.filter(Boolean).forEach((btn) => {
        btn.classList.remove("ux-spotlight-ring");
        void btn.offsetWidth;
        btn.classList.add("ux-spotlight-ring");
        setTimeout(() => btn.classList.remove("ux-spotlight-ring"), 2600);
    });
}

function showBankCoachmark({ mode = "both", count = 0 } = {}) {
    if (!isBankViewActiveAndClear()) return;
    const card = document.getElementById("bank-ux-coachmark");
    const titleEl = document.getElementById("bank-ux-coachmark-title");
    const bodyEl = document.getElementById("bank-ux-coachmark-body");
    if (!card || !titleEl || !bodyEl) return;

    bankUxState.coachmarkMode = mode;
    if (mode === "paper" && count > 0) {
        titleEl.textContent = `Ready to Publish (${count} Q${count > 1 ? "s" : ""})`;
        bodyEl.innerHTML = `Your test paper has <strong>${count} question${count > 1 ? "s" : ""}</strong>. Click <strong>Test Paper</strong> above (or the bar at the bottom) to review and generate a 6-digit PIN.`;
    } else {
        titleEl.textContent = "Start Building Your Test Here";
        bodyEl.innerHTML = `Use <strong>Auto-Pick</strong> to assemble questions in 1 click, or click <strong>+ Add to Test</strong> below — then open <strong>Test Paper</strong> to publish a 6-digit PIN.`;
    }

    if (positionBankCoachmark(mode)) {
        card.classList.add("show");
        flashBankActionSpotlight(mode);
    }
}

function scheduleBankIdleNudge() {
    clearTimeout(bankUxState.idleTimer);
    if (!isBankViewActiveAndClear()) return;

    const count = bankUxState.lastCartCount;
    if (count === 0) {
        if (bankUxState.idleZeroShownThisSession) return;
        bankUxState.idleTimer = setTimeout(() => {
            if (!isBankViewActiveAndClear() || bankUxState.lastCartCount !== 0) return;
            bankUxState.idleZeroShownThisSession = true;
            showBankCoachmark({ mode: "both", count: 0 });
        }, 25000); // 0 题且 25 秒无操作，温和提醒一次
    } else {
        if (bankUxState.idlePaperShownForCount === count) return;
        bankUxState.idleTimer = setTimeout(() => {
            if (!isBankViewActiveAndClear() || bankUxState.lastCartCount !== count) return;
            bankUxState.idlePaperShownForCount = count;
            showBankCoachmark({ mode: "paper", count });
        }, 10000); // 已选题但 10 秒未发布，指向 Test Paper 提醒
    }
}

function updateFloatingPaperBar() {
    const bar = document.getElementById("floating-paper-bar");
    const textEl = document.getElementById("fpb-text");
    if (!bar || !textEl) return;

    const count = bankUxState.lastCartCount;
    const sub = bankUxState.lastLockedSubject;
    const shouldShow = count > 0 && isBankViewActiveAndClear();

    if (shouldShow) {
        textEl.textContent = `${count} ${sub ? `${sub} ` : ""}Question${count > 1 ? "s" : ""} Selected`;
        bar.classList.add("show");
    } else {
        bar.classList.remove("show");
    }
}

function syncBankUxHelpers(cartCount, lockedSubject = "") {
    const { testPaperBtn } = getBankActionButtons();
    const prev = bankUxState.prevCartCount;
    bankUxState.lastCartCount = cartCount;
    bankUxState.lastLockedSubject = lockedSubject || "";

    // 加题时：隐藏旧引导 + 触发右上角 Test Paper 回弹动画
    if (cartCount > prev) {
        hideBankCoachmark(true);
        if (testPaperBtn) {
            testPaperBtn.classList.remove("ux-pop-pulse");
            void testPaperBtn.offsetWidth;
            testPaperBtn.classList.add("ux-pop-pulse");
        }
    }
    if (cartCount === 0) {
        bankUxState.idlePaperShownForCount = 0;
    }

    bankUxState.prevCartCount = cartCount;
    updateFloatingPaperBar();
    scheduleBankIdleNudge();
}

(function initBankUxOnboarding() {
    const closeBtn = document.getElementById("bank-ux-coachmark-close");
    const okBtn = document.getElementById("bank-ux-coachmark-ok");
    const fpbClearBtn = document.getElementById("fpb-clear-btn");
    const fpbOpenBtn = document.getElementById("fpb-open-btn");

    closeBtn?.addEventListener("click", () => hideBankCoachmark(true));
    okBtn?.addEventListener("click", () => hideBankCoachmark(true));

    fpbClearBtn?.addEventListener("click", () => {
        hideBankCoachmark(false);
        clearCartBtn?.click();
    });

    fpbOpenBtn?.addEventListener("click", () => {
        hideBankCoachmark(true);
        const { testPaperBtn } = getBankActionButtons();
        testPaperBtn?.click();
    });

    // 点 Quick Guide 的第 1 步可随时重新弹出箭头引导
    document.querySelector('.wf-step[data-wf-step="1"]')?.addEventListener("click", () => {
        setTimeout(() => {
            showBankCoachmark({
                mode: bankUxState.lastCartCount > 0 ? "paper" : "both",
                count: bankUxState.lastCartCount
            });
        }, 140);
    });

    // 监听交互：点任何动作按钮立即关闭气泡、重置无操作计时器，并同步悬浮条显隐
    document.addEventListener("click", (e) => {
        const { autoPickBtn, testPaperBtn } = getBankActionButtons();
        if (autoPickBtn?.contains(e.target) || testPaperBtn?.contains(e.target)) {
            hideBankCoachmark(true);
        } else if (!e.target.closest("#bank-ux-coachmark") && !e.target.closest('.wf-step[data-wf-step="1"]')) {
            hideBankCoachmark(false);
        }
        setTimeout(() => {
            if (!isBankViewActiveAndClear()) hideBankCoachmark(false);
            updateFloatingPaperBar();
            scheduleBankIdleNudge();
        }, 60);
    });

    document.addEventListener("keydown", () => {
        if (isBankViewActiveAndClear()) scheduleBankIdleNudge();
    });

    window.addEventListener("resize", () => {
        const card = document.getElementById("bank-ux-coachmark");
        if (card?.classList.contains("show")) {
            positionBankCoachmark(bankUxState.coachmarkMode);
        }
    });

    // 首次初始化样式 & 新用户 1.8 秒后弹出首访引导
    setTimeout(() => {
        getBankActionButtons();
        updateFloatingPaperBar();
        let seen = false;
        try { seen = localStorage.getItem(BANK_GUIDE_SEEN_KEY) === "1"; } catch (_) {}
        if (!seen && isBankViewActiveAndClear()) {
            bankUxState.idleZeroShownThisSession = true;
            showBankCoachmark({ mode: "both", count: 0 });
        } else {
            scheduleBankIdleNudge();
        }
    }, 1800);
})();