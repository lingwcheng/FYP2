<p align="left">
  <img src="assets/logo.png" alt="EduSphere Logo" width="52" align="left" style="margin-right: 14px;" />
  <h1>EduSphere — Upper Primary KSSR STEM Diagnostic & PBD Platform</h1>
</p>

**EduSphere** is a full-stack diagnostic assessment and Classroom-Based Assessment (**PBD**) web platform built for **Malaysian Upper Primary (KSSR Standard 6) Mathematics and Science**. It combines a fault-tolerant Dual-AI question verification pipeline, adaptive competency analytics, and personalized multilingual AI misconception coaching into one unified workspace for teachers and students.

---

## Key Features

### Teacher Workspace
- **Fault-Tolerant Dual-AI Question Generator (Human-in-the-Loop):** Uses **Gemini 3.5 Flash-Lite** (with strict JSON Schema enforcement) to draft KSSR-aligned questions and **GPT-OSS 120B (via Groq)** to independently cross-verify calculations and syllabus accuracy before teacher approval. Includes automatic `503/429` retry and cross-provider fallback for uninterrupted reliability.
- **Hybrid Cloud Question Bank, Subject Lock & Protected FIFO:**
  - Combines **System Bank**, **Teacher Custom**, and **Dual-AI Verified** questions with bulk CSV/JSON import, one-click deduplication, and automated **Protected FIFO** quota management that safeguards custom items and active exams.
  - Built-in **Subject Lock Protection** across manual selection, Hybrid Auto-Pick, and Dual-AI approval prevents accidentally mixing Mathematics and Science questions into the same test paper.
  - Independent scrollable question list keeps filters and the `Test Paper` confirmation bar pinned in view at all times.
- **6-Digit PIN Publishing & Exam Integrity:** Launches assessments with an optional countdown timer and optional **Strict Exam Mode** (3-strike tab-switch auto-submission with violation tracking).
- **Adaptive Class & Individual Diagnostics:**
  - **Single-Chapter Quizzes:** Automatically switches to a **Difficulty Breakdown Bar Chart** (`Easy → Medium → Hard → KBAT`).
  - **Full-Syllabus Exams:** Automatically groups Science chapters into the **6 Official KSSR DSKP Themes** or focuses on a student's **Weakest 6** chapters to keep radar charts readable.
  - **Class Mastery Heatmap Matrix:** Color-coded Student × Chapter matrix (`< 65%` red, `65–79%` amber, `≥ 80%` green) for instant remedial grouping.
- **Streamlined PBD Grading & A4 PDF Reports:**
  - Individual evaluation modal features a 3-card summary strip (**Overall Score**, **Suggested PBD**, **Weakest Focus**), tabbed **Competency Radar / Chapter Mastery** views, official **Tahap Penguasaan (TP 1–TP 6)** grading, and one-click **Auto-Fill Remark**.
  - Generates print-ready **A4 PDF reports** (individual & whole-class) with customizable school headers, plus **English (DLP) / Bahasa Melayu** interface switching.

### Student Portal
- **Zero-Friction Access:** Name + Class authentication (no email required) and instant **6-Digit PIN** exam entry.
- **Focus Mode & Closed-Loop Weak-Topic Practice:** Supports formal teacher assessments as well as independent KSSR topic practice (kept isolated from teacher class analytics). Students can jump straight from their diagnostic report into targeted practice on their weakest chapters via **Practice Weak Topics Now**.
- **Interactive Diagnostic Report & Multilingual AI Remedial:** Displays personal mastery charts, official teacher PBD grades and remarks, and on-demand **AI Misconception Analysis** explaining *why* a wrong option was chosen and how to solve it step-by-step in **English, Bahasa Melayu, or 中文**.
- **Personalization:** Supports Light, Dark, and System Auto themes across portals.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES Modules), Chart.js |
| **Backend API** | PHP (Dual-AI orchestration, fallback handling & server-side key protection) |
| **Database & Auth** | Firebase Authentication, Cloud Firestore |
| **AI Pipeline** | Google Gemini API (`Gemini 3.5 Flash-Lite`), Groq API (`GPT-OSS 120B`) |
| **Deployment** | Docker, Render, GitHub Codespaces |

---

## Project Structure

```text
├── api/
│   ├── ai_handler.php       # Fault-tolerant Dual-AI drafting & cross-verification endpoint
│   ├── ai_remedial.php      # Multilingual AI misconception remedial endpoint
│   └── secrets.php          # API keys (ignored by Git for security)
├── assets/
│   └── logo.png             # Official EduSphere brand emblem & favicon
├── css/                     # Modular stylesheets per page (Light/Dark theme support)
├── html/                    # Portal views (index, login, teacher, student, quiz, report)
├── js/                      # ES modules for Firebase, DB layer, charts & UI logic
├── Dockerfile               # Container build configuration
└── index.php                # Root entry redirect
```

---

## Setup & How to Run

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

Then open `http://localhost:8000` (or the forwarded Port `8000` link in GitHub Codespaces).

---

## Demo Accounts (Quick Testing)

All demo accounts share the password **`123456`** (one-click auto-fill pills are also available on the Sign In page):

| Role | Name | Class |
| :--- | :--- | :--- |
| **Teacher** | `Cikgu Tan` | — |
| **Student** | `Ali bin Abu` | `6A` |
| **Student** | `Siti Aminah` | `6B` |

---

## Future Roadmap

- Expand the pilot question bank from Standard 6 to full **Standard 4 and Standard 5** KSSR Mathematics & Science coverage.
- Support full Bahasa Melayu and Mandarin question banks for non-DLP national and vernacular schools.