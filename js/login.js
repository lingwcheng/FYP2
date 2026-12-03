// === js/login.js (无邮箱零门槛版：姓名 + 班级 + 密码注册/登录，支持首页角色直达) ===
import { auth } from "./firebase-config.js";
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { DB } from "./db.js";

// 状态
let authMode = "login";       // "login" | "register"
let selectedRole = "student"; // "student" | "teacher"

// DOM 引用
const authSubtitleEl = document.getElementById("auth-subtitle");
const modeTabs = document.querySelectorAll(".mode-tab");
const roleBtns = document.querySelectorAll(".role-btn");
const nameLabelEl = document.getElementById("name-label");
const authNameEl = document.getElementById("auth-name");
const classGroupEl = document.getElementById("class-group");
const authClassEl = document.getElementById("auth-class");
const authPwdEl = document.getElementById("auth-pwd");
const loginForm = document.getElementById("login-form");
const submitBtn = document.getElementById("btn-submit");
const setupBtn = document.getElementById("setup-demo-btn");

// 将姓名或班级安全转换为 Firebase 合法的内部标识（支持英文、数字、马来文及中文）
function toSafeSlug(text) {
    const cleaned = (text || "").trim().toLowerCase().replace(/\s+/g, "");
    let slug = "";
    for (const ch of cleaned) {
        if (/[a-z0-9]/.test(ch)) {
            slug += ch;
        } else {
            slug += "u" + ch.codePointAt(0).toString(16);
        }
    }
    return slug || "user";
}

// 后台隐形生成 Firebase 内部邮箱（用户全程无感）
function buildInternalEmail(role, name, className = "") {
    const trimmed = name.trim();
    // 兼容旧版直接输入邮箱登录
    if (trimmed.includes("@")) {
        return trimmed.toLowerCase();
    }
    const nameSlug = toSafeSlug(trimmed);
    if (role === "student") {
        const classSlug = toSafeSlug(className);
        return `student_${classSlug}_${nameSlug}@edusphere.local`;
    }
    return `teacher_${nameSlug}@edusphere.local`;
}

// 规范化班级显示格式（如 "6a" -> "6A"）
function normalizeClassName(raw) {
    return (raw || "").trim().replace(/\s+/g, " ").toUpperCase();
}

function updateFormUI() {
    const isStudent = selectedRole === "student";

    classGroupEl.style.display = isStudent ? "block" : "none";
    authClassEl.required = isStudent;
    if (!isStudent) authClassEl.value = "";

    nameLabelEl.textContent = isStudent ? "Student Full Name" : "Teacher Name";
    authNameEl.placeholder = isStudent ? "e.g. Ali bin Abu" : "e.g. Cikgu Tan";

    if (authMode === "login") {
        authSubtitleEl.textContent = isStudent
            ? "Sign in with your Name & Class"
            : "Teacher Sign In";
        submitBtn.textContent = "Sign In ➔";
    } else {
        authSubtitleEl.textContent = isStudent
            ? "Create a Student Account (No Email Needed)"
            : "Create a Teacher Account";
        submitBtn.textContent = "Create Account & Enter ➔";
    }
}

modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
        authMode = tab.dataset.mode;
        modeTabs.forEach((t) => t.classList.toggle("active", t.dataset.mode === authMode));
        updateFormUI();
    });
});

roleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
        selectedRole = btn.dataset.role;
        roleBtns.forEach((b) => b.classList.toggle("active", b.dataset.role === selectedRole));
        updateFormUI();
    });
});

// 根据首页传来的 ?role=teacher 或 ?role=student 自动选中对应身份
const urlRole = new URLSearchParams(window.location.search).get("role");
if (urlRole === "teacher" || urlRole === "student") {
    selectedRole = urlRole;
    roleBtns.forEach((b) => b.classList.toggle("active", b.dataset.role === selectedRole));
}

updateFormUI();

// ================= 1. 登录 / 注册提交处理 =================
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = authNameEl.value.trim();
    const className = selectedRole === "student" ? normalizeClassName(authClassEl.value) : "";
    const pwd = authPwdEl.value.trim();

    if (!name) {
        alert("⚠️ Please enter your name.");
        return;
    }
    if (selectedRole === "student" && !className) {
        alert("⚠️ Please enter your class (e.g. 6A).");
        return;
    }
    if (pwd.length < 6) {
        alert("⚠️ Password must be at least 6 characters.");
        return;
    }

    const internalEmail = buildInternalEmail(selectedRole, name, className);

    submitBtn.disabled = true;
    submitBtn.textContent = authMode === "login" ? "Signing in..." : "Creating account...";

    try {
        if (authMode === "register") {
            const cred = await createUserWithEmailAndPassword(auth, internalEmail, pwd);
            const profileData = {
                name,
                email: internalEmail,
                role: selectedRole,
                grade: selectedRole === "student" ? "Standard 6" : "",
                className
            };
            await DB.saveUserProfile(cred.user.uid, profileData);
            localStorage.setItem("currentUser", JSON.stringify({ uid: cred.user.uid, ...profileData }));

            alert(
                selectedRole === "student"
                    ? `🎉 Welcome, ${name} (${className})!\nYour account is ready.`
                    : `🎉 Welcome, ${name}!\nYour teacher account is ready.`
            );

            window.location.href = selectedRole === "teacher" ? "teacher.html" : "student.html";
            return;
        }

        // 登录流程
        const userCredential = await signInWithEmailAndPassword(auth, internalEmail, pwd);
        const uid = userCredential.user.uid;
        const userProfile = await DB.getUserProfile(uid);

        if (!userProfile) {
            alert("⚠️ Account found, but profile data is missing. Please register again.");
            return;
        }

        localStorage.setItem("currentUser", JSON.stringify(userProfile));

        const role = (userProfile.role || selectedRole).toLowerCase();
        window.location.href = role === "teacher" ? "teacher.html" : "student.html";
    } catch (error) {
        console.error("Auth Error:", error);
        if (error.code === "auth/email-already-in-use") {
            alert("⚠️ This Name & Class is already registered! Please switch to 'Sign In' instead.");
        } else if (
            error.code === "auth/invalid-credential" ||
            error.code === "auth/user-not-found" ||
            error.code === "auth/wrong-password"
        ) {
            alert("❌ Account not found or wrong password.\nCheck your Name, Class, Role (Student/Teacher), and Password.");
        } else {
            alert("❌ Authentication failed: " + error.message);
        }
    } finally {
        submitBtn.disabled = false;
        updateFormUI();
    }
});

// ================= 2. 一键初始化 Demo 测试账号（含 6A / 6B 学生） =================
setupBtn.addEventListener("click", async () => {
    setupBtn.disabled = true;
    setupBtn.textContent = "正在创建账号...";

    const demoAccounts = [
        { role: "teacher", name: "Cikgu Tan", className: "", pwd: "123456" },
        { role: "student", name: "Ali bin Abu", className: "6A", pwd: "123456" },
        { role: "student", name: "Siti Aminah", className: "6B", pwd: "123456" }
    ];

    let createdCount = 0;

    for (const acc of demoAccounts) {
        const internalEmail = buildInternalEmail(acc.role, acc.name, acc.className);
        try {
            const cred = await createUserWithEmailAndPassword(auth, internalEmail, acc.pwd);
            await DB.saveUserProfile(cred.user.uid, {
                name: acc.name,
                email: internalEmail,
                role: acc.role,
                grade: acc.role === "student" ? "Standard 6" : "",
                className: acc.className
            });
            createdCount++;
        } catch (err) {
            if (err.code === "auth/email-already-in-use") {
                console.log(`${acc.name} 已存在，跳过。`);
            } else {
                console.error("创建失败:", err);
                alert("创建出错：" + err.message);
            }
        }
    }

    await signOut(auth);
    alert(
        `🎉 完成！新创建了 ${createdCount} 个测试账号。\n` +
        `• Teacher: Cikgu Tan (密码 123456)\n` +
        `• Student 1: Ali bin Abu / 6A (密码 123456)\n` +
        `• Student 2: Siti Aminah / 6B (密码 123456)`
    );
    setupBtn.disabled = false;
    setupBtn.textContent = "✅ 测试账号已就绪";
});