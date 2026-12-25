// === js/login.js (无邮箱零门槛版：姓名 + 班级 + 密码登录/注册 + 首页角色直达 + 演示账号一键填表) ===
import { auth } from "./firebase-config.js";
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { DB } from "./db.js";

// 状态
let authMode = "login";       // "login" | "register"
let selectedRole = "student"; // "student" | "teacher"

// DOM 引用
const authHeadingEl = document.getElementById("auth-heading");
const authSubtitleEl = document.getElementById("auth-subtitle");
const modeTabs = document.querySelectorAll(".mode-tab");
const roleBtns = document.querySelectorAll(".role-btn");
const nameLabelEl = document.getElementById("name-label");
const authNameEl = document.getElementById("auth-name");
const classGroupEl = document.getElementById("class-group");
const authClassEl = document.getElementById("auth-class");
const authPwdEl = document.getElementById("auth-pwd");
const togglePwdBtn = document.getElementById("toggle-pwd-btn");
const loginForm = document.getElementById("login-form");
const submitBtn = document.getElementById("btn-submit");
const demoChips = document.querySelectorAll(".demo-chip");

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

// 后台隐形生成 Firebase 内部邮箱（与现有已建账号 100% 兼容）
function buildInternalEmail(role, name, className = "") {
    const trimmed = name.trim();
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
        if (authHeadingEl) authHeadingEl.textContent = "Sign in to your account";
        authSubtitleEl.textContent = isStudent
            ? "Sign in with your Name & Class"
            : "Access your Teacher Diagnostic Workspace";
        submitBtn.textContent = "Sign In →";
    } else {
        if (authHeadingEl) authHeadingEl.textContent = "Create your account";
        authSubtitleEl.textContent = isStudent
            ? "Student Registration (No Email Needed)"
            : "Teacher Account Registration";
        submitBtn.textContent = "Create Account & Enter →";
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

// 显示 / 隐藏密码
togglePwdBtn?.addEventListener("click", () => {
    const isPwd = authPwdEl.type === "password";
    authPwdEl.type = isPwd ? "text" : "password";
    togglePwdBtn.textContent = isPwd ? "🙈" : "👁️";
});

// 点击演示账号胶囊：自动切回 Sign In、选对身份并填好姓名/班级/密码
demoChips.forEach((chip) => {
    chip.addEventListener("click", () => {
        authMode = "login";
        selectedRole = chip.dataset.demoRole || "student";

        modeTabs.forEach((t) => t.classList.toggle("active", t.dataset.mode === "login"));
        roleBtns.forEach((b) => b.classList.toggle("active", b.dataset.role === selectedRole));
        updateFormUI();

        authNameEl.value = chip.dataset.demoName || "";
        if (selectedRole === "student") {
            authClassEl.value = chip.dataset.demoClass || "";
        }
        authPwdEl.value = "123456";
        submitBtn.focus();
    });
});

// 根据首页传来的 ?role=teacher 或 ?role=student 自动选中对应身份
const urlRole = new URLSearchParams(window.location.search).get("role");
if (urlRole === "teacher" || urlRole === "student") {
    selectedRole = urlRole;
    roleBtns.forEach((b) => b.classList.toggle("active", b.dataset.role === selectedRole));
}

updateFormUI();

// ================= 登录 / 注册提交处理 =================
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