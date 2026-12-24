// === js/quiz.js (云端专注考场：纯净无标签做题 + 自动同步学生端三语 UI/深浅主题 + 可选倒计时 + 3-Strike 防作弊) ===
import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { DB } from "./db.js";

const ALL_KSSR_TOPIC_TAGS = new Set([
    "Whole Numbers & Operations",
    "Fractions, Decimals & Percentages",
    "Money",
    "Time",
    "Measurement",
    "Space",
    "Coordinates, Ratio & Proportion",
    "Data Handling & Likelihood",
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
]);

// 读取学生端在 student.html 保存的界面设置（仅翻译操作界面，题目与选项保持 DLP 英文）
const STUDENT_SETTINGS_KEY = "edusphere_student_settings";
let studentSettings = { lang: "en", theme: "light" };
try {
    const saved = JSON.parse(localStorage.getItem(STUDENT_SETTINGS_KEY) || "null");
    if (saved) studentSettings = { ...studentSettings, ...saved };
} catch {}

const QUIZ_I18N = {
    en: {
        questionWord: "Question",
        ofWord: "of",
        focusLabel: "Focus",
        focusOff: "Off",
        leaveBtn: "Leave",
        warnTitle: "Focus Warning",
        warnDesc: "Tab switch detected! Please stay on this page. This has been logged for your teacher.",
        navigatorTitle: "Question Navigator",
        legendAnswered: "Answered",
        legendCurrent: "Current",
        legendLeft: "Left",
        navigatorTip: "💡 Pick an answer for each question before moving to the next one. You can tap any answered number to review it.",
        prevBtn: "← Previous",
        nextBtn: "Next Question →",
        submitBtn: "Submit Assessment ✓",
        submittingBtn: "⏳ Submitting...",
        untimedPractice: "Untimed Practice",
        untimedExam: "Untimed",
        alertAnswerCurrent: "⚠️ Please select an answer before going to the next question.",
        alertAnswerBeforeJump: (n) => `⚠️ Please answer Question ${n} first before moving forward.`,
        alertUnansweredSubmit: (n) => `⚠️ Question ${n} is still unanswered. Please finish all questions before submitting.`,
        confirmSubmit: "Submit your answers now?",
        confirmLeave: "Leave this assessment? Your unsaved answers will be lost.",
        alertTimeout: "⏰ Time is up! Your assessment is being submitted automatically.",
        alertAntiCheat: (max) => `🚨 ${max} tab switches detected in Strict Exam Mode! Your assessment is being submitted automatically.`
    },
    bm: {
        questionWord: "Soalan",
        ofWord: "daripada",
        focusLabel: "Fokus",
        focusOff: "Tutup",
        leaveBtn: "Keluar",
        warnTitle: "Amaran Fokus",
        warnDesc: "Pertukaran tab dikesan! Sila kekal di halaman ini. Perkara ini telah direkodkan untuk guru anda.",
        navigatorTitle: "Navigasi Soalan",
        legendAnswered: "Dijawab",
        legendCurrent: "Semasa",
        legendLeft: "Belum",
        navigatorTip: "💡 Pilih jawapan bagi setiap soalan sebelum ke soalan seterusnya. Anda boleh tekan nombor yang telah dijawab untuk semakan.",
        prevBtn: "← Sebelum",
        nextBtn: "Soalan Seterusnya →",
        submitBtn: "Hantar Penilaian ✓",
        submittingBtn: "⏳ Menghantar...",
        untimedPractice: "Latihan Tanpa Masa",
        untimedExam: "Tanpa Masa",
        alertAnswerCurrent: "⚠️ Sila pilih satu jawapan sebelum ke soalan seterusnya.",
        alertAnswerBeforeJump: (n) => `⚠️ Sila jawab Soalan ${n} dahulu sebelum bergerak ke hadapan.`,
        alertUnansweredSubmit: (n) => `⚠️ Soalan ${n} masih belum dijawab. Sila lengkapkan semua soalan sebelum menghantar.`,
        confirmSubmit: "Hantar jawapan anda sekarang?",
        confirmLeave: "Keluar daripada penilaian ini? Jawapan yang belum dihantar akan hilang.",
        alertTimeout: "⏰ Masa tamat! Penilaian anda sedang dihantar secara automatik.",
        alertAntiCheat: (max) => `🚨 ${max} pertukaran tab dikesan dalam Mod Peperiksaan Ketat! Penilaian anda sedang dihantar secara automatik.`
    },
    zh: {
        questionWord: "第",
        ofWord: "题 / 共",
        focusLabel: "专注模式",
        focusOff: "关闭",
        leaveBtn: "退出",
        warnTitle: "切屏提醒",
        warnDesc: "检测到离开当前答题页面！请留在考场内，本次记录已同步给老师。",
        navigatorTitle: "题号导航",
        legendAnswered: "已答",
        legendCurrent: "当前",
        legendLeft: "未答",
        navigatorTip: "💡 请先选好当前题目的答案再进入下一题，点击已答的题号可以随时回头检查。",
        prevBtn: "← 上一题",
        nextBtn: "下一题 →",
        submitBtn: "提交试卷 ✓",
        submittingBtn: "⏳ 正在提交...",
        untimedPractice: "不限时练习",
        untimedExam: "不限时",
        alertAnswerCurrent: "⚠️ 请先选择一个答案，再进入下一题。",
        alertAnswerBeforeJump: (n) => `⚠️ 请先完成第 ${n} 题，再往后跳题。`,
        alertUnansweredSubmit: (n) => `⚠️ 第 ${n} 题还没有作答，请全部完成后再提交。`,
        confirmSubmit: "确定现在提交答案吗？",
        confirmLeave: "确定退出本次测验吗？未提交的作答记录将会丢失。",
        alertTimeout: "⏰ 时间到！系统正在自动为你提交试卷。",
        alertAntiCheat: (max) => `🚨 严格考试模式下已检测到 ${max} 次切屏！系统正在自动提交试卷。`
    }
};

function t(key) {
    const dict = QUIZ_I18N[studentSettings.lang] || QUIZ_I18N.en;
    return dict[key] !== undefined ? dict[key] : QUIZ_I18N.en[key];
}

function applyStudentPreferences() {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = studentSettings.theme === "dark" || (studentSettings.theme === "system" && prefersDark);
    document.body.classList.toggle("theme-dark", isDark);

    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        const val = t(key);
        if (typeof val === "string") el.textContent = val;
    });
}

window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (studentSettings.theme === "system") applyStudentPreferences();
});

// 立即应用主题和界面语言
applyStudentPreferences();

// 全局考试状态
let currentUser = null;
let currentProfile = null;
let quizMode = "assessment"; // "assessment" | "practice"
let activeAssessment = null;
let quizQuestions = [];
let userAnswers = [];
let currentIndex = 0;

let timerInterval = null;
let remainingSeconds = 0;
let tabSwitchCount = 0;
let lastCheatTimestamp = 0;
let isSubmitting = false;
let isStrictExam = false;
const MAX_TAB_SWITCHES = 3;

// DOM 引用
const sidebarStudentNameEl = document.getElementById("sidebar-student-name");
const sidebarTitleEl = document.getElementById("sidebar-title");
const sidebarMetaEl = document.getElementById("sidebar-meta");
const totalQEl = document.getElementById("total-q");
const totalQTopEl = document.getElementById("total-q-top");
const attemptedQEl = document.getElementById("attempted-q");
const tabSwitchCountEl = document.getElementById("tab-switch-count");
const focusStatusPillEl = document.getElementById("focus-status-pill");
const qNavGridEl = document.getElementById("q-nav-grid");
const leaveQuizBtn = document.getElementById("leave-quiz-btn");

const cheatWarningEl = document.getElementById("cheat-warning");
const warnNumEl = document.getElementById("warn-num");
const closeWarnBtn = document.getElementById("close-warn-btn");

const currentQNumEl = document.getElementById("current-q-num");
const qCardNumEl = document.getElementById("q-card-num");
const progressFillEl = document.getElementById("progress-fill");
const progressTextEl = document.getElementById("progress-text");
const timerBoxEl = document.getElementById("timer-box");
const timerDisplayEl = document.getElementById("timer-display");

const topicTagEl = document.getElementById("topic-tag");
const diffTagEl = document.getElementById("diff-tag");
const questionTextEl = document.getElementById("question-text");
const optionsGridEl = document.getElementById("options-grid");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// 从题目 tags 中提取真正的 KSSR 知识点标签（供交卷后写入诊断雷达与报告使用）
function getQuestionTopicTag(q) {
    const tags = q.tags || [];
    const matched = tags.find((tag) => ALL_KSSR_TOPIC_TAGS.has(tag));
    if (matched) return matched;
    const ignored = new Set(["Standard 6", "Mathematics", "Science", "Easy", "Medium", "Hard", "KBAT", "Teacher Custom"]);
    return tags.find((tag) => !ignored.has(tag)) || "General KSSR";
}

// ================= 1. 初始化并从 Firestore 拉取考卷 =================
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }
    currentUser = user;
    const profile = await DB.getUserProfile(user.uid);
    currentProfile = profile || { uid: user.uid, name: user.email.split("@")[0], role: "student" };
    sidebarStudentNameEl.textContent = currentProfile.className
        ? `${currentProfile.name} (${currentProfile.className})`
        : (currentProfile.name || "Student");

    await loadQuizFromCloud();
});

async function loadQuizFromCloud() {
    try {
        const params = new URLSearchParams(window.location.search);
        const sessionRaw = sessionStorage.getItem("activeQuizSession");
        const sessionData = sessionRaw ? JSON.parse(sessionRaw) : {};

        quizMode = params.get("mode") || sessionData.mode || "assessment";
        const allQuestions = await DB.getAllQuestions();
        const qMap = new Map(allQuestions.map((q) => [q.id, q]));

        if (quizMode === "assessment") {
            const pin = params.get("pin") || sessionData.pin;
            if (!pin) {
                alert("⚠️ Missing Assessment PIN. Returning to Student Dashboard.");
                window.location.href = "student.html";
                return;
            }

            const assessment = await DB.getAssessmentByPin(pin);
            if (!assessment) {
                alert(`❌ Assessment PIN "${pin}" not found or has been removed.`);
                window.location.href = "student.html";
                return;
            }

            activeAssessment = assessment;
            quizQuestions = (assessment.questionIds || [])
                .map((id) => qMap.get(id))
                .filter(Boolean);

            sidebarTitleEl.textContent = assessment.title || "Teacher Assessment";
            sidebarMetaEl.textContent = `${assessment.subject} • PIN #${assessment.pin}`;
        } else {
            // 云端自测练习模式（严格隔离：仅抽取 System Bank）
            const subject = sessionData.subject || "Mathematics";
            const chosenTags = sessionData.tags || [];
            const desiredCount = sessionData.count || 5;

            const pool = allQuestions.filter(
                (q) =>
                    q.status === "approved" &&
                    q.source === "System Bank" &&
                    q.subject === subject &&
                    (chosenTags.length === 0 || (q.tags || []).some((tag) => chosenTags.includes(tag)))
            );

            // 随机洗牌抽取
            for (let i = pool.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [pool[i], pool[j]] = [pool[j], pool[i]];
            }

            quizQuestions = pool.slice(0, Math.min(desiredCount, pool.length));
            activeAssessment = {
                pin: "PRACTICE",
                title: `Custom Practice (${subject})`,
                subject,
                timeLimitMinutes: 0,
                strictAntiCheat: false
            };
            sidebarTitleEl.textContent = `Custom Practice (${subject})`;
            sidebarMetaEl.textContent = `${chosenTags.slice(0, 2).join(", ")}${chosenTags.length > 2 ? "…" : ""}`;
        }

        if (quizQuestions.length === 0) {
            alert("⚠️ No questions available in this assessment. Returning to dashboard.");
            window.location.href = "student.html";
            return;
        }

        userAnswers = new Array(quizQuestions.length).fill(null);
        totalQEl.textContent = quizQuestions.length;
        totalQTopEl.textContent = quizQuestions.length;

        // 1. 决定是否开启大考防作弊（仅老师勾选 Strict Exam Mode 的正式测验开启）
        isStrictExam = quizMode === "assessment" && Boolean(activeAssessment?.strictAntiCheat);
        if (tabSwitchCountEl) {
            tabSwitchCountEl.textContent = isStrictExam ? `0 / ${MAX_TAB_SWITCHES}` : t("focusOff");
        }

        // 2. 决定是否开启倒计时
        const configuredMins = quizMode === "assessment" ? (Number(activeAssessment?.timeLimitMinutes) || 0) : 0;
        if (configuredMins > 0) {
            remainingSeconds = configuredMins * 60;
            startTimer();
        } else {
            timerBoxEl.classList.remove("urgent");
            timerDisplayEl.textContent = quizMode === "practice" ? t("untimedPractice") : t("untimedExam");
        }

        renderQuestion();
    } catch (err) {
        console.error("Load quiz failed:", err);
        alert("❌ Failed to load quiz from Firestore: " + err.message);
        window.location.href = "student.html";
    }
}

// ================= 2. 题目渲染、题号导航与切换 =================
function renderQuestion() {
    const q = quizQuestions[currentIndex];

    // 做题界面保持纯净，隐藏知识点与难度标签（交卷后在 report.html 展示）
    if (topicTagEl) topicTagEl.style.display = "none";
    if (diffTagEl) diffTagEl.style.display = "none";

    // 题目正文保持原汁原味 DLP 英文
    questionTextEl.textContent = q.questionText;
    currentQNumEl.textContent = currentIndex + 1;
    if (qCardNumEl) qCardNumEl.textContent = currentIndex + 1;

    const answeredCount = userAnswers.filter((a) => a !== null).length;
    attemptedQEl.textContent = answeredCount;

    const pct = Math.round(((currentIndex + 1) / quizQuestions.length) * 100);
    progressFillEl.style.width = `${pct}%`;
    progressTextEl.textContent = `${pct}%`;

    const letters = ["A", "B", "C", "D"];
    optionsGridEl.innerHTML = (q.options || [])
        .map((opt, idx) => {
            const isSelected = userAnswers[currentIndex] === idx;
            return `
                <div class="option ${isSelected ? "selected" : ""}" data-opt-index="${idx}" role="button" tabindex="0">
                    <div class="option-label">${letters[idx]}</div>
                    <div class="option-text">${escapeHtml(opt)}</div>
                    <div class="option-check">✓</div>
                </div>
            `;
        })
        .join("");

    prevBtn.textContent = t("prevBtn");
    prevBtn.style.visibility = currentIndex === 0 ? "hidden" : "visible";

    if (currentIndex === quizQuestions.length - 1) {
        nextBtn.textContent = t("submitBtn");
        nextBtn.className = "btn btn-submit";
    } else {
        nextBtn.textContent = t("nextBtn");
        nextBtn.className = "btn btn-next";
    }

    renderNavDots();
}

function renderNavDots() {
    qNavGridEl.innerHTML = quizQuestions
        .map((_, idx) => {
            const cls = [
                "q-dot",
                userAnswers[idx] !== null ? "answered" : "",
                idx === currentIndex ? "current" : ""
            ]
                .filter(Boolean)
                .join(" ");
            return `<button type="button" class="${cls}" data-jump="${idx}">${idx + 1}</button>`;
        })
        .join("");
}

optionsGridEl.addEventListener("click", (e) => {
    const optEl = e.target.closest(".option");
    if (!optEl) return;
    const chosenIdx = parseInt(optEl.dataset.optIndex, 10);
    userAnswers[currentIndex] = chosenIdx;
    renderQuestion();
});

qNavGridEl.addEventListener("click", (e) => {
    const jumpIdx = e.target.dataset.jump;
    if (jumpIdx === undefined) return;
    const targetIdx = parseInt(jumpIdx, 10);

    // 允许自由回看已答过的题，但禁止跳过前面未作答的题目
    if (targetIdx > currentIndex) {
        const firstUnanswered = userAnswers.findIndex((a) => a === null);
        if (firstUnanswered !== -1 && targetIdx > firstUnanswered) {
            alert(t("alertAnswerBeforeJump")(firstUnanswered + 1));
            return;
        }
    }

    currentIndex = targetIdx;
    renderQuestion();
});

prevBtn.addEventListener("click", () => {
    if (currentIndex > 0) {
        currentIndex--;
        renderQuestion();
    }
});

nextBtn.addEventListener("click", async () => {
    // 强制当前题目必须作答，才能进入下一题或交卷
    if (userAnswers[currentIndex] === null) {
        alert(t("alertAnswerCurrent"));
        return;
    }

    if (currentIndex < quizQuestions.length - 1) {
        currentIndex++;
        renderQuestion();
        return;
    }

    const firstUnanswered = userAnswers.findIndex((a) => a === null);
    if (firstUnanswered !== -1) {
        alert(t("alertUnansweredSubmit")(firstUnanswered + 1));
        currentIndex = firstUnanswered;
        renderQuestion();
        return;
    }

    if (!confirm(t("confirmSubmit"))) return;
    await submitAssessment(false, "manual");
});

leaveQuizBtn.addEventListener("click", () => {
    if (confirm(t("confirmLeave"))) {
        window.location.href = "student.html";
    }
});

// ================= 3. 倒计时与防作弊切屏监测 =================
function startTimer() {
    updateTimerDisplay();
    timerInterval = setInterval(() => {
        remainingSeconds--;
        updateTimerDisplay();
        if (remainingSeconds <= 0) {
            clearInterval(timerInterval);
            alert(t("alertTimeout"));
            submitAssessment(true, "timeout");
        }
    }, 1000);
}

function updateTimerDisplay() {
    const mins = Math.floor(Math.max(0, remainingSeconds) / 60);
    const secs = Math.max(0, remainingSeconds) % 60;
    timerDisplayEl.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    timerBoxEl.classList.toggle("urgent", remainingSeconds <= 60);
}

function recordTabSwitch() {
    if (!isStrictExam || isSubmitting || quizQuestions.length === 0) return;

    const now = Date.now();
    // 1.5 秒内防抖，防止一次切屏同时触发 blur 和 visibilitychange
    if (now - lastCheatTimestamp < 1500) return;
    lastCheatTimestamp = now;

    tabSwitchCount++;
    tabSwitchCountEl.textContent = `${tabSwitchCount} / ${MAX_TAB_SWITCHES}`;
    warnNumEl.textContent = `${tabSwitchCount} / ${MAX_TAB_SWITCHES}`;
    focusStatusPillEl?.classList.add("has-alert");

    if (tabSwitchCount >= MAX_TAB_SWITCHES) {
        cheatWarningEl.classList.remove("show");
        alert(t("alertAntiCheat")(MAX_TAB_SWITCHES));
        submitAssessment(true, "anti_cheat");
        return;
    }

    cheatWarningEl.classList.add("show");
}

document.addEventListener("visibilitychange", () => {
    if (document.hidden) recordTabSwitch();
});

window.addEventListener("blur", () => {
    recordTabSwitch();
});

closeWarnBtn.addEventListener("click", () => {
    cheatWarningEl.classList.remove("show");
});

// ================= 4. 自动阅卷、计算标签雷达数据并写入 Firestore =================
async function submitAssessment(isAutoSubmit = false, submitReason = "manual") {
    if (isSubmitting) return;
    isSubmitting = true;
    clearInterval(timerInterval);

    nextBtn.disabled = true;
    nextBtn.textContent = t("submittingBtn");

    try {
        let correctCount = 0;
        const tagScores = {};
        const reviewLog = [];
        const subjectCounter = {};

        quizQuestions.forEach((q, idx) => {
            const topic = getQuestionTopicTag(q);
            const studentIdx = userAnswers[idx];
            const isCorrect = studentIdx !== null && studentIdx === q.correctIndex;

            if (isCorrect) correctCount++;

            if (!tagScores[topic]) tagScores[topic] = { correct: 0, total: 0 };
            tagScores[topic].total++;
            if (isCorrect) tagScores[topic].correct++;

            const qSub = q.subject || "Mathematics";
            subjectCounter[qSub] = (subjectCounter[qSub] || 0) + 1;

            reviewLog.push({
                questionId: q.id,
                tag: topic,
                subject: qSub,
                difficulty: q.difficulty || "Medium",
                questionText: q.questionText,
                options: q.options || [],
                studentIndex: studentIdx,
                correctIndex: q.correctIndex,
                studentAnswer: studentIdx !== null ? (q.options?.[studentIdx] ?? "No Answer") : "Unanswered",
                correctAnswer: q.options?.[q.correctIndex] ?? q.correctAnswer ?? "",
                isCorrect,
                explanation: q.explanation || ""
            });
        });

        const totalQuestions = quizQuestions.length;
        const percentage = Math.round((correctCount / totalQuestions) * 100);
        const answeredCount = userAnswers.filter((a) => a !== null).length;
        const stoppedAtQuestion = currentIndex + 1;

        let resolvedSubject = activeAssessment?.subject || "Mathematics";
        if (resolvedSubject !== "Mathematics" && resolvedSubject !== "Science") {
            resolvedSubject = (subjectCounter.Science || 0) > (subjectCounter.Mathematics || 0)
                ? "Science"
                : "Mathematics";
        }

        const resultPayload = {
            studentId: currentUser.uid,
            studentName: currentProfile?.name || "Student",
            studentClass: currentProfile?.className || "Unassigned",
            mode: quizMode,
            pin: activeAssessment?.pin || "PRACTICE",
            testTitle: activeAssessment?.title || "Standard 6 Diagnostic Quiz",
            subject: resolvedSubject,
            score: correctCount,
            totalQuestions,
            percentage,
            tagScores,
            reviewLog,
            tabSwitches: tabSwitchCount,
            autoSubmitted: isAutoSubmit,
            submitReason,
            answeredCount,
            stoppedAtQuestion,
            teacherPbd: null,
            teacherRemark: "",
            isDemo: false
        };

        const savedResultId = await DB.saveResult(resultPayload);

        localStorage.setItem("latestResultId", savedResultId);
        localStorage.setItem("latestResultData", JSON.stringify({ id: savedResultId, ...resultPayload }));

        window.location.href = `report.html?id=${encodeURIComponent(savedResultId)}`;
    } catch (err) {
        console.error("Submit assessment error:", err);
        alert("❌ Failed to submit assessment: " + err.message);
        isSubmitting = false;
        nextBtn.disabled = false;
        nextBtn.textContent = t("submitBtn");
    }
}