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