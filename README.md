🛡️ EduSphere — Upper Primary KSSR STEM Diagnostic & PBD Platform

EduSphere is a full-stack diagnostic assessment and Classroom-Based Assessment (PBD) web platform built for **Malaysian Upper Primary (KSSR) Mathematics and Science**. It combines Dual-AI question verification, adaptive competency analytics, and personalized AI misconception coaching into one unified workspace for teachers and students.

---

## ✨ Key Features

### 👩‍🏫 Teacher Workspace
* **Dual-AI Question Generator (Human-in-the-Loop):** Uses **Gemini 3.5 Flash-Lite** to draft syllabus-aligned KSSR questions and **GPT-OSS 120B (via Groq)** to independently cross-verify calculations and syllabus accuracy before teacher approval.
* **Hybrid Cloud Question Bank & Protected FIFO:** Mixes System Bank, Teacher Custom, and Dual-AI Verified questions with bulk CSV/JSON import, one-click deduplication, and automated FIFO quota management that protects custom items and active exams.
* **6-Digit PIN Publishing & Exam Integrity:** Launches assessments with an optional countdown timer and optional **Strict Exam Mode** (3-strike tab-switch auto-submission).
* **Adaptive Class & Individual Diagnostics:**
  * **Single-Chapter Quizzes:** Auto-switches to a **Difficulty Breakdown Bar Chart** (`Easy → Medium → Hard → KBAT`).
  * **Full-Syllabus Exams:** Auto-groups Science chapters into the **6 Official KSSR DSKP Themes** or focuses on a student's **Weakest 6** topics to prevent radar clutter.
  * **Class Mastery Heatmap Matrix:** Color-coded Student × Chapter matrix (`<65%` red, `65–79%` amber, `≥80%` green) for rapid remedial grouping.
* **Official PBD Grading & A4 PDF Export:** Assigns **Tahap Penguasaan (TP 1–TP 6)** with teacher remarks and generates print-ready A4 PDF reports for both individual students and whole classes.

### 🧑‍🎓 Student Portal
* **Zero-Friction Access:** Name + Class authentication (no email required) and instant **6-Digit PIN** exam entry.
* **Distraction-Free Focus Mode & Self-Practice:** Supports formal teacher assessments as well as independent KSSR topic practice (kept separate from teacher class analytics).
* **Interactive Diagnostic Report & AI Remedial:** Displays personal mastery charts, teacher PBD feedback, and on-demand **AI Misconception Analysis** explaining *why* a wrong option was chosen and how to solve it step-by-step (available in **EN / BM / 中文**).
* **Personalization:** Supports Light, Dark, and System Auto themes across portals.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES Modules), Chart.js |
| **Backend API** | PHP (AI orchestration & server-side key protection) |
| **Database & Auth** | Firebase Authentication, Cloud Firestore |
| **AI Pipeline** | Google Gemini API (`Gemini 3.5 Flash-Lite`), Groq API (`GPT-OSS 120B`) |
| **Environment** | Docker / GitHub Codespaces |

---

## 📂 Project Structure

```text
├── api/
│   ├── ai_handler.php       # Dual-AI question drafting & cross-verification endpoint
│   ├── ai_remedial.php      # Multilingual AI misconception remedial endpoint
│   └── secrets.php          # API keys (ignored by Git for security)
├── css/                     # Modular stylesheets per page (with Light/Dark mode)
├── html/                    # Portal views (index, login, teacher, student, quiz, report)
├── js/                      # ES modules for Firebase, DB layer, charts & UI logic
├── Dockerfile               # Container configuration
└── index.php                # Root entry redirect

---

## 🚀 Setup & How to Run

### 1. Configure API Keys
`api/secrets.php` is excluded via `.gitignore` to prevent credential leaks. Create `api/secrets.php` locally with your API keys:

```php
<?php
// Replace with your actual API keys
define('GEMINI_API_KEY', 'your_gemini_api_key_here');
define('GROQ_API_KEY', 'your_groq_api_key_here');
```

### 2. Run Locally / GitHub Codespaces
Start the built-in PHP server from the project root:

```bash
php -S 0.0.0.0:8000
```

Then open `http://localhost:8000` (or the forwarded Port `8000` link in Codespaces).

---

## 🧪 Demo Accounts (Quick Testing)

All demo accounts share the password **`123456`** (clickable auto-fill pills are also available on the Sign In page):

| Role | Name | Class |
| :--- | :--- | :--- |
| **Teacher** | `Cikgu Tan` | — |
| **Student** | `Ali bin Abu` | `6A` |
| **Student** | `Siti Aminah` | `6B` |

---

## 🗺️ Future Roadmap

* Expand the pilot question bank from Standard 6 to full **Standard 4 and Standard 5** KSSR Mathematics & Science coverage.
* Support full Bahasa Melayu and Mandarin question banks for non-DLP national and vernacular schools.