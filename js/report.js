// === js/report.js (云端真实报告：支持 EN/中文/BM 界面切换 + 多语言 AI 错因诊断 Remedial) ===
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

const REPORT_I18N = {
    en: {
        langLabel: "🌐 Language",
        filterMistakes: "Mistakes Only",
        filterAll: "All Questions",
        correctFrac: "Correct",
        practiceNotGraded: "📝 Practice Mode (Not Graded)",
        pendingPbd: "⏳ Pending Teacher PBD Grade",
        mistakesWord: (n) => `${n} Mistake${n === 1 ? "" : "s"}`,
        tabAlerts: (n) => `⚠️ ${n} tab-switch alert(s) logged`,
        radarTitle: (sub, isRadar) => `${sub} KSSR ${isRadar ? "Competency Radar" : "Topic Mastery"}`,
        radarSub: (n) => `${n} KSSR topic(s) assessed`,
        zeroMistakes: '🎉 Amazing job! You made 0 mistakes on this assessment. Click "All Questions" to review every answer.',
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
        remReasonTitle: "🧠 Why You Likely Picked That Option (AI Misconception Analysis)",
        remFixTitle: "✅ How to Solve It Correctly",
        remTipLabel: "💡 Quick Tip:",
        signOut: "🚪 Sign Out"
    },
    zh: {
        langLabel: "🌐 界面与解析语言",
        filterMistakes: "只看错题",
        filterAll: "全部题目",
        correctFrac: "题答对",
        practiceNotGraded: "📝 自主练习模式（不计 PBD）",
        pendingPbd: "⏳ 等待老师评定 PBD 等级",
        mistakesWord: (n) => `错 ${n} 题`,
        tabAlerts: (n) => `⚠️ 记录了 ${n} 次切屏提醒`,
        radarTitle: (sub, isRadar) => `${sub} KSSR ${isRadar ? "能力诊断雷达图" : "知识点掌握度"}`,
        radarSub: (n) => `共评估 ${n} 个 KSSR 知识点`,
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
        signOut: "🚪 退出登录"
    },
    ms: {
        langLabel: "🌐 Bahasa",
        filterMistakes: "Kesilapan Sahaja",
        filterAll: "Semua Soalan",
        correctFrac: "Betul",
        practiceNotGraded: "📝 Mod Latihan Kendiri (Tiada PBD)",
        pendingPbd: "⏳ Menunggu Tahap PBD Guru",
        mistakesWord: (n) => `${n} Kesilapan`,
        tabAlerts: (n) => `⚠️ ${n} amaran tukar tab direkodkan`,
        radarTitle: (sub, isRadar) => `${sub} KSSR ${isRadar ? "Radar Kompetensi" : "Penguasaan Topik"}`,
        radarSub: (n) => `${n} topik KSSR dinilai`,
        zeroMistakes: '🎉 Tahniah! Tiada kesilapan dalam ujian ini. Klik "Semua Soalan" untuk semakan penuh.',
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
        signOut: "🚪 Log Keluar"
    }
};

let currentLang = localStorage.getItem("edusphere_lang") || "en";
if (!REPORT_I18N[currentLang]) currentLang = "en";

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

function t() {
    return REPORT_I18N[currentLang] || REPORT_I18N.en;
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// 在侧边栏自动注入 EN / 中文 / BM 语言切换器
function mountLanguageSwitcher() {
    const sidebar = document.querySelector(".sidebar");
    if (!sidebar || document.getElementById("edusphere-lang-box")) return;

    const box = document.createElement("div");
    box.id = "edusphere-lang-box";
    box.style.cssText =
        "margin-bottom:10px; padding:10px; background:rgba(255,255,255,0.88); border:1px solid #e2e8f0; border-radius:12px;";
    box.innerHTML = `
        <div id="lang-box-title" style="font-size:0.74rem; font-weight:600; color:#64748b; margin-bottom:6px;">${t().langLabel}</div>
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:5px;">
            <button type="button" data-set-lang="en" style="padding:5px 0; border-radius:8px; border:1px solid #cbd5e1; font-size:0.75rem; font-weight:600; cursor:pointer;">EN</button>
            <button type="button" data-set-lang="zh" style="padding:5px 0; border-radius:8px; border:1px solid #cbd5e1; font-size:0.75rem; font-weight:600; cursor:pointer;">中文</button>
            <button type="button" data-set-lang="ms" style="padding:5px 0; border-radius:8px; border:1px solid #cbd5e1; font-size:0.75rem; font-weight:600; cursor:pointer;">BM</button>
        </div>
    `;

    if (logoutBtn && logoutBtn.parentNode === sidebar) {
        sidebar.insertBefore(box, logoutBtn);
    } else {
        sidebar.appendChild(box);
    }

    box.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-set-lang]");
        if (!btn) return;
        const lang = btn.dataset.setLang;
        if (lang === currentLang) return;
        currentLang = lang;
        localStorage.setItem("edusphere_lang", lang);
        applyLanguageUI();
    });

    updateLangButtons();
}

function updateLangButtons() {
    const titleEl = document.getElementById("lang-box-title");
    if (titleEl) titleEl.textContent = t().langLabel;

    document.querySelectorAll("[data-set-lang]").forEach((btn) => {
        const active = btn.dataset.setLang === currentLang;
        btn.style.background = active ? "#4318FF" : "#ffffff";
        btn.style.color = active ? "#ffffff" : "#475569";
        btn.style.borderColor = active ? "#4318FF" : "#cbd5e1";
    });
}

function applyLanguageUI() {
    updateLangButtons();
    if (filterMistakesBtn) filterMistakesBtn.textContent = t().filterMistakes;
    if (filterAllBtn) filterAllBtn.textContent = t().filterAll;
    if (logoutBtn) logoutBtn.textContent = t().signOut;

    if (currentReport) {
        renderOverview(currentReport);
        renderCompetencyChart(currentReport);
        renderReviewList();
    }
}

// ================= 1. 认证并加载 Firestore 最新成绩 =================
mountLanguageSwitcher();

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    const profile = await DB.getUserProfile(user.uid);
    sidebarStudentNameEl.textContent = profile?.name || user.email.split("@")[0];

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

// ================= 2. 渲染顶部总览卡片与老师 PBD 评分 =================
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
    accuracyRingEl.style.stroke = pct >= 80 ? "#16a34a" : pct >= 60 ? "#f59e0b" : "#ef4444";

    if (rec.completedAt?.seconds) {
        submittedTimeTextEl.textContent = new Date(rec.completedAt.seconds * 1000).toLocaleString("en-MY", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    if (isPractice) {
        pbdCardEl.className = "mini-card";
        pbdGradeValEl.textContent = t().practiceNotGraded;
        pbdRemarkBoxEl.style.display = "none";
    } else if (rec.teacherPbd) {
        pbdCardEl.className = "mini-card pbd-banner";
        const lbl = PBD_LABELS[rec.teacherPbd] || "";
        pbdGradeValEl.textContent = `✅ ${rec.teacherPbd}${lbl ? " • " + lbl : ""}`;
        if (rec.teacherRemark) {
            pbdRemarkBoxEl.style.display = "block";
            pbdRemarkBoxEl.innerHTML = `💬 <strong>${escapeHtml(rec.gradedBy || "Teacher")}:</strong> ${escapeHtml(rec.teacherRemark)}`;
        } else {
            pbdRemarkBoxEl.style.display = "none";
        }
    } else {
        pbdCardEl.className = "mini-card pbd-banner pending";
        pbdGradeValEl.textContent = t().pendingPbd;
        pbdRemarkBoxEl.style.display = "none";
    }

    statSubjectEl.textContent = isPractice ? `${rec.subject} (Practice)` : `${rec.subject} • PIN #${rec.pin || "—"}`;
    statMistakesEl.textContent = t().mistakesWord(mistakes);
    statMistakesEl.style.color = mistakes === 0 ? "#16a34a" : "#dc2626";

    if (!isPractice && Number(rec.tabSwitches) > 0) {
        statTabAlertsEl.style.display = "block";
        statTabAlertsEl.textContent = t().tabAlerts(rec.tabSwitches);
    } else {
        statTabAlertsEl.style.display = "none";
    }

    const tagEntries = Object.entries(rec.tagScores || {})
        .filter(([, s]) => (Number(s.total) || 0) > 0)
        .map(([tag, s]) => ({
            tag,
            pct: Math.round(((Number(s.correct) || 0) / Number(s.total)) * 100)
        }))
        .sort((a, b) => a.pct - b.pct);

    if (tagEntries.length > 0) {
        const weakest = tagEntries[0];
        const strongest = tagEntries[tagEntries.length - 1];
        statWeakestEl.textContent = `${weakest.tag} (${weakest.pct}%)`;
        statStrongestEl.textContent = `${strongest.tag} (${strongest.pct}%)`;
    }
}

// ================= 3. 绘制 KSSR 个人能力图 =================
function renderCompetencyChart(rec) {
    const entries = Object.entries(rec.tagScores || {})
        .filter(([, s]) => (Number(s.total) || 0) > 0)
        .map(([tag, s]) => ({
            tag,
            correct: Number(s.correct) || 0,
            total: Number(s.total) || 0,
            pct: Math.round(((Number(s.correct) || 0) / Number(s.total)) * 100)
        }));

    if (reportChartInstance) reportChartInstance.destroy();
    if (entries.length === 0) return;

    const labels = entries.map((e) => (e.tag.length > 20 ? e.tag.slice(0, 18) + "…" : e.tag));
    const values = entries.map((e) => e.pct);
    const useRadar = entries.length >= 3;

    chartTitleEl.textContent = t().radarTitle(rec.subject, useRadar);
    chartSubtitleEl.textContent = t().radarSub(entries.length);

    reportChartInstance = new Chart(reportChartCanvasEl.getContext("2d"), {
        type: useRadar ? "radar" : "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Accuracy (%)",
                    data: values,
                    backgroundColor: useRadar
                        ? "rgba(67, 24, 255, 0.2)"
                        : values.map((v) => (v < 65 ? "rgba(239,68,68,0.75)" : v >= 80 ? "rgba(22,163,74,0.75)" : "rgba(245,158,11,0.75)")),
                    borderColor: useRadar ? "#4318FF" : "transparent",
                    borderWidth: 2.5,
                    borderRadius: useRadar ? 0 : 10,
                    pointBackgroundColor: values.map((v) => (v < 65 ? "#ef4444" : v >= 80 ? "#16a34a" : "#f59e0b")),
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
                          ticks: { stepSize: 20, backdropColor: "transparent", font: { size: 10 } },
                          pointLabels: { font: { size: 11, weight: "600" }, color: "#1e1b4b" }
                      }
                  }
                : {
                      y: { min: 0, max: 100, ticks: { stepSize: 20 } },
                      x: { ticks: { font: { size: 11, weight: "600" } } }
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
        reviewListEl.innerHTML = `<div class="empty-state" style="color:#16a34a; font-style:normal; font-weight:600;">${escapeHtml(t().zeroMistakes)}</div>`;
        return;
    }

    reviewListEl.innerHTML = visible
        .map(({ item, idx }) => {
            const isCorrect = Boolean(item.isCorrect);
            const cacheKey = `${idx}_${currentLang}`;
            const cachedRem = remedialCache.get(cacheKey);
            const remedialHtml = cachedRem ? buildRemedialContentHtml(cachedRem) : "";

            return `
                <div class="review-item ${isCorrect ? "correct" : "wrong"}">
                    <div class="item-top">
                        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                            <strong style="color:#1e1b4b;">${escapeHtml(t().qLabel(idx + 1))}</strong>
                            <span class="pill pill-tag">${escapeHtml(item.tag || "KSSR")}</span>
                            ${item.difficulty ? `<span class="pill" style="background:#fae8ff; color:#86198f;">${escapeHtml(item.difficulty)}</span>` : ""}
                        </div>
                        <span class="pill ${isCorrect ? "pill-ok" : "pill-err"}">
                            ${isCorrect ? t().badgeCorrect : t().badgeWrong}
                        </span>
                    </div>

                    <div class="q-stem">${escapeHtml(item.questionText || item.question || "")}</div>

                    <div class="ans-compare">
                        <div class="ans-box ${isCorrect ? "student-right" : "student-wrong"}">
                            <div style="font-size:0.74rem; opacity:0.8; font-weight:600;">${escapeHtml(t().yourAns)}</div>
                            <div style="font-weight:700; margin-top:2px;">${escapeHtml(item.studentAnswer || "Unanswered")}</div>
                        </div>
                        <div class="ans-box correct-ref">
                            <div style="font-size:0.74rem; opacity:0.8; font-weight:600;">${escapeHtml(t().correctAns)}</div>
                            <div style="font-weight:700; margin-top:2px;">${escapeHtml(item.correctAnswer || "")}</div>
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

// 点击错题旁的 AI Remedial 按钮，按当前所选语言实时调用 Gemini 3.5 Flash-Lite
reviewListEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-remedial-idx]");
    if (!btn) return;

    const idx = parseInt(btn.dataset.remedialIdx, 10);
    const panel = document.getElementById(`remedial-panel-${idx}`);
    const item = currentReport?.reviewLog?.[idx];
    if (!item || !panel) return;

    const cacheKey = `${idx}_${currentLang}`;
    if (remedialCache.has(cacheKey)) {
        panel.classList.toggle("show");
        return;
    }

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = t().aiLoading;
    panel.classList.add("show");
    panel.innerHTML = `<div style="font-size:0.86rem; color:#5b21b6; font-weight:600;">${escapeHtml(t().aiAnalyzingText(item.studentAnswer))}</div>`;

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
                language: currentLang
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