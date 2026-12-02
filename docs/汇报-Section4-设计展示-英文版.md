# Section 4 — Show the Design

> **Project:** ResumeUp — an AI resume generator and optimizer for business-major students applying to internships.
> **Core idea:** turn a student's scattered, plain-language experiences into a professional, job-targeted, one-page English resume.

---

## 4.1 From Input to Output: The System at a Glance

ResumeUp is a web application with a clean client–server separation. The user works in a browser frontend built with native HTML, CSS, and JavaScript. That frontend sends HTTP requests to a Python backend (FastAPI), which has three responsibilities: orchestrating calls to a large language model, injecting a curated knowledge base into those calls, and reading and writing a database. The model is DeepSeek, accessed through an OpenAI-compatible interface so that the choice of provider can be swapped without rewriting code. Figure 1 shows this architecture.

**Figure 1 — System architecture.** (Paste the Mermaid code below into https://mermaid.live to render it, or keep the code as-is.)

```mermaid
flowchart LR
    User[User / browser] -->|JD + experiences| FE[Frontend<br/>HTML / CSS / JS]
    FE -->|HTTP JSON| API[FastAPI backend]
    API -->|1. load prompt + inject knowledge| KB[(Knowledge base<br/>5 tables + writing guide)]
    API -->|2. build prompt| LLM[DeepSeek<br/>OpenAI-compatible]
    LLM -->|structured JSON| API
    API -->|JSON| FE
    API <--> DB[(PostgreSQL / SQLite)]
    FE -->|render result| User
```

Reading the diagram from left to right: the user submits a job description and their experiences; the frontend posts them to the backend; the backend loads the relevant prompt template and injects the knowledge base; it sends the completed prompt to the model; the model returns structured JSON; the backend stores the record and hands the JSON back to the frontend, which renders it for the user.

The system exposes **three functions** that share a single entry point — landing page → workbench → choose a target role → workshop:

| Function | What the user provides | What the system returns |
|---|---|---|
| **① Parse JD** | a job description (pasted or uploaded) | the employer's requirements, split into *hard requirements*, *soft qualities*, and *bonus points* |
| **② Experiences → Resume** | plain-language experiences + a JD | a complete one-page English resume |
| **③ Optimize Resume** | an existing resume + a JD | an issue list, missing items, and a revised resume |

This section is about the *design* that sits behind those three functions. The next part explains the core AI design; the part after it explains one design decision we deliberately made; and the final part describes how AI itself participated in building the prototype.

---

## 4.2 The Core AI Design: A Modular Prompt Pipeline Over a Shared Knowledge Base

The most consequential design choice was *how we use the large language model*. A naive approach would be a single giant prompt — "write me a resume". We rejected that, and instead built the AI on two ideas.

### Idea 1 — Prompts as small, single-purpose building blocks

Instead of one prompt, we decomposed the work into **six focused prompts**, each with exactly one responsibility:

| Prompt file | Single responsibility |
|---|---|
| `jd_parse` | turn a JD into structured requirements |
| `career_profile` | classify plain-language experiences into sections |
| `experience_filter` | score each experience against the JD |
| `experience_polish` | rewrite one experience into strong bullets |
| `resume_generate` | assemble everything into a one-page resume |
| `resume_optimize` | diagnose and revise an existing resume |

Each of the three functions is then just a **fixed pipeline** that chains a subset of these blocks (Figure 2):

- **Parse JD** = `jd_parse`
- **Experiences → Resume** = `jd_parse` → `career_profile` → `resume_generate`
- **Optimize Resume** = `jd_parse` → `resume_optimize`

**Figure 2 — Prompt pipeline.**

```mermaid
flowchart TD
    F1[Function 1: Parse JD] --> P1[jd_parse]
    F2[Function 2: Experiences -> Resume] --> P1
    P1 --> P2[career_profile]
    P2 --> P3[resume_generate]
    F3[Function 3: Optimize Resume] --> P1
    P1 --> P4[resume_optimize]
```

The benefit of this decomposition is that **each step is small enough to reason about, test, and fix independently**. If the "polish" step produces weak bullets, we fix only that one prompt — we never have to re-tune the entire system.

### Idea 2 — Ground the model in a shared, curated knowledge base

A general-purpose model does not know what a Big-4 audit intern actually needs at "level 3", or how a strong bullet should be phrased. So we built a **knowledge base** from 49 real business-internship roles and injected it into every prompt:

- a **job library** — 49 roles, each carrying a behaviour profile (e.g. `B01=3; …`) and a skill profile (e.g. `T01=3; …`), plus the JD keywords that signal that role;
- **scoring standards** — 16 behaviours and 33 skills, each defined at three levels;
- an **experience taxonomy** — 93 ways a student might describe their experience;
- **classification rules** — 14 rules for ambiguous cases ("internship or project?");
- **JD keyword disambiguation** — 34 rules for when one phrase maps to several roles.

On top of this sits a **writing guide**, distilled from a corpus of 291 real "before → after" resume rewrites. It encodes rules such as *match the verb to the level of ownership* and *quantify, but never invent numbers*, together with a hard **one-A4-page** constraint.

These tables are injected as context into every prompt. The result is that the model reasons over concrete domain facts rather than guessing — which is the single biggest reason its output is *precise* rather than generic.

---

## 4.3 A Design Decision Worth Explaining

The decision we want to call out is the **separation of domain knowledge from model behaviour**: prompts are kept as thin templates, and the real knowledge lives in a maintainable knowledge base, rather than being hard-coded into the prompt or the code.

We made this decision for three reasons:

1. **Precision without hallucination.** Because the model is told exactly what each role requires (from the knowledge base) and exactly how to phrase it (from the writing guide), it produces grounded, quantified bullets — for example, *"Vouched 200+ vouchers and prepared 15 working papers…"* — instead of generic or invented claims. This targets the failure mode users care about most: a resume that looks professional but is subtly wrong.
2. **Editability.** The team can improve wording by editing one markdown prompt file, or add domain knowledge by editing one CSV — neither requires touching code. This is what allowed us to iterate on output quality through many small revisions.
3. **Provider independence.** Because the AI layer speaks an OpenAI-compatible interface, swapping DeepSeek for another model is a one-line environment-variable change.

Why does this difference matter to the user? A "resume AI" built with one big prompt produces resumes that are generic — and worse, sometimes quietly invent details. Our design is what makes the output *specific, accurate, and editable*: the qualities that turn a gimmick into something a student can genuinely trust and hand in.

---

## 4.4 How AI Participated in Building This Prototype

It is worth being transparent: this prototype was itself built **with** an AI coding assistant — **Claude Code**, a command-line AI agent. AI was not used only "somewhere inside" the tool; AI was the *co-builder* of the tool.

The assistant contributed in four concrete ways:

1. **Backend scaffolding.** It wrote the FastAPI routes, the twelve-table database layer, authentication, and file-upload/OCR handling — the kind of repetitive, mechanical boilerplate that would otherwise have taken days.
2. **Prompt engineering.** It drafted the six prompt templates and the writing guide, turning our ideas about "verb ownership" and "quantification" into concrete instructions the model can actually follow.
3. **Knowledge-base extraction.** It parsed the source data book — an Excel workbook with five sheets — into clean CSVs, and generated the frontend data file that powers the job picker.
4. **Frontend and deployment.** It built the pages, and later helped diagnose the cloud-deployment problems described below.

The working pattern we settled on was deliberately **human-in-the-loop: the AI drafts, a person checks, tests, and revises.** We never trusted the assistant's output blindly. Three concrete examples show why that check matters:

- **The prompt-language mistake.** The first draft of the prompt templates contained a line reading *"summary 用中文"* and used Chinese examples. On an English-language website, the "Parse JD" feature therefore returned Chinese text. We caught this during testing, rewrote all six templates to require English output with English examples, and re-ran the tests — the same audit JD then returned correct English, with a 95%-confidence match to the right role.
- **The Dockerfile-location mistake.** The first cloud deployment failed silently because the Dockerfile had been placed in the wrong directory. Diagnosing the "deployment failed" symptom and moving the file to the repository root fixed it.
- **A database-type mistake.** The assistant initially declared the `job_id` column as an integer. SQLite tolerated this because it is loosely typed, but PostgreSQL would have rejected the string values we actually store. We changed the column to text before the PostgreSQL migration, catching a bug that would otherwise have surfaced only in production.

The takeaway is *not* "AI replaced the developer". It is that **AI compressed the mechanical work — scaffolding, boilerplate, first drafts — while human judgment remained responsible for correctness and quality.** That division of labour is what allowed a small team to produce a working, deployed system in a short time.

---

## List of Figures

| Figure | Content | How to produce it |
|---|---|---|
| Figure 1 | System architecture | Render the Mermaid code in §4.1 (paste into https://mermaid.live) |
| Figure 2 | Prompt pipeline | Render the Mermaid code in §4.2 |
| Figure 3 | The product in action | Screenshot the workshop page (function ②) after generating a resume |
| Figure 4 | A prompt template | Screenshot the "Output format" section of `prompts/jd_parse.md` |
| Figure 5 | The knowledge base | Screenshot the "5 sheets" table in `data/岗位库/README.md` |
