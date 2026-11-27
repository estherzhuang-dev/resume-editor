"""SQLite 数据库：建表、知识库 seed、AI 调用记录（ai_records）。

数据库文件：database/resume.db（已被 .gitignore 忽略，不提交）。
"""
import csv
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DB_PATH = ROOT / "database" / "resume.db"
DATA_DIR = ROOT / "data" / "岗位库" / "csv"

DOMAIN_ORDER = [
    "Finance", "Accounting", "Marketing",
    "Consulting & Advisory", "Cross-Functional Business", "Public Sector & Social Impact",
]

SCHEMA = [
    "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password_hash TEXT, email TEXT, role TEXT DEFAULT 'user', disabled INTEGER DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS job_categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, parent_id INTEGER, sort_order INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT UNIQUE, category_id INTEGER, title TEXT, brief TEXT, domain TEXT, function_family TEXT, engagement_levels TEXT, key_behaviours_top3 TEXT, key_skills_top3 TEXT, behaviour_profile TEXT, tech_profile TEXT, jd_signals TEXT, core_deliverables TEXT, entry_difficulty INTEGER, competition INTEGER, conversion TEXT, base_jd TEXT, parsed_requirements TEXT, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS behaviours (code TEXT PRIMARY KEY, name TEXT, level_1_baseline TEXT, level_2_important TEXT, level_3_critical TEXT, how_to_prove TEXT)",
    "CREATE TABLE IF NOT EXISTS skills (code TEXT PRIMARY KEY, type TEXT, name TEXT, level_1_baseline TEXT, level_2_important TEXT, level_3_critical TEXT, how_to_prove TEXT)",
    "CREATE TABLE IF NOT EXISTS experience_types (category_id TEXT PRIMARY KEY, level_1 TEXT, level_2 TEXT, examples TEXT, what_counts TEXT, what_does_not_count TEXT, resume_section_no_internship TEXT, resume_section_with_internship TEXT, ai_ask TEXT, ai_evidence TEXT, ai_metric TEXT, priority TEXT, typical_entries TEXT)",
    "CREATE TABLE IF NOT EXISTS classification_rules (rule_id TEXT PRIMARY KEY, situation TEXT, decision TEXT, example TEXT, why_it_matters TEXT)",
    "CREATE TABLE IF NOT EXISTS jd_keywords (keyword_id TEXT PRIMARY KEY, phrase_in_jd TEXT, mapped_job_ids TEXT, match_weight INTEGER, disambiguation_rule TEXT)",
    "CREATE TABLE IF NOT EXISTS experiences (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, type TEXT, category_id TEXT, start_date TEXT, end_date TEXT, org_name TEXT, role TEXT, description TEXT, skills TEXT, sort_order INTEGER DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS resumes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, job_id INTEGER, title TEXT, content TEXT, source TEXT, status TEXT DEFAULT 'draft', template TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS job_applications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, job_id INTEGER, resume_id INTEGER, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS ai_records (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, task_type TEXT, input TEXT, output TEXT, model TEXT, status TEXT, error TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
]

_initialized = False


def _rows(filename):
    with open(DATA_DIR / filename, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def _connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = _connect()
    for stmt in SCHEMA:
        conn.execute(stmt)
    # 迁移：老库补 disabled 字段
    try:
        conn.execute("ALTER TABLE users ADD COLUMN disabled INTEGER DEFAULT 0")
    except Exception:
        pass
    conn.commit()
    conn.close()


def seed():
    """把 5 张知识库 CSV + 岗位库导入 SQLite（幂等：只在空表时导入）。"""
    conn = _connect()
    c = conn.cursor()

    if c.execute("SELECT COUNT(*) FROM behaviours").fetchone()[0] == 0:
        for r in _rows("02_Scoring_Standards.csv"):
            code = r["id"]
            if code.startswith("B"):
                c.execute("INSERT OR IGNORE INTO behaviours VALUES (?,?,?,?,?,?)",
                          (code, r["name"], r["level_1_baseline"], r["level_2_important"],
                           r["level_3_critical"], r["how_to_prove"]))
            elif code.startswith("T"):
                c.execute("INSERT OR IGNORE INTO skills VALUES (?,?,?,?,?,?,?)",
                          (code, r["type"], r["name"], r["level_1_baseline"], r["level_2_important"],
                           r["level_3_critical"], r["how_to_prove"]))

    if c.execute("SELECT COUNT(*) FROM experience_types").fetchone()[0] == 0:
        for r in _rows("03_Experience_Taxonomy.csv"):
            c.execute("INSERT OR IGNORE INTO experience_types VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                      (r["category_id"], r["level_1"], r["level_2"], r["examples"],
                       r["what_counts"], r["what_does_not_count"],
                       r["resume_section_A_no_internship"], r["resume_section_B_with_internship"],
                       r["ai_ask"], r["ai_evidence"], r["ai_metric"], r["priority"], r["typical_entries"]))

    if c.execute("SELECT COUNT(*) FROM classification_rules").fetchone()[0] == 0:
        for r in _rows("04_Classification_Rules.csv"):
            c.execute("INSERT OR IGNORE INTO classification_rules VALUES (?,?,?,?,?)",
                      (r["rule_id"], r["situation"], r["decision"], r["example"], r["why_it_matters"]))

    if c.execute("SELECT COUNT(*) FROM jd_keywords").fetchone()[0] == 0:
        for r in _rows("05_Keyword_Rules.csv"):
            c.execute("INSERT OR IGNORE INTO jd_keywords VALUES (?,?,?,?,?)",
                      (r["keyword_id"], r["phrase_in_jd"], r["mapped_job_ids"],
                       int(r["match_weight"]), r["disambiguation_rule"]))

    if c.execute("SELECT COUNT(*) FROM job_categories").fetchone()[0] == 0:
        job_rows = _rows("01_Job_Library.csv")
        for d in DOMAIN_ORDER:
            c.execute("INSERT INTO job_categories (name, parent_id) VALUES (?, NULL)", (d,))
            dom_id = c.lastrowid
            funcs = sorted({r["function_family"] for r in job_rows if r["domain"] == d})
            for f in funcs:
                c.execute("INSERT INTO job_categories (name, parent_id) VALUES (?, ?)", (f, dom_id))
                func_id = c.lastrowid
                for r in job_rows:
                    if r["domain"] == d and r["function_family"] == f:
                        c.execute("""INSERT OR IGNORE INTO jobs
                            (job_id, category_id, title, domain, function_family, engagement_levels,
                             key_behaviours_top3, key_skills_top3, behaviour_profile, tech_profile,
                             jd_signals, core_deliverables, entry_difficulty, competition, conversion)
                            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                            (r["job_id"], func_id, r["role_title"], r["domain"], r["function_family"],
                             r["engagement_levels"], r["key_behaviours_top3"], r["key_skills_top3"],
                             r["behaviour_profile"], r["tech_profile"], r["jd_signals"],
                             r["core_deliverables"], int(r["entry_difficulty"]), int(r["competition"]),
                             r["conversion"]))
    conn.commit()
    conn.close()


def _ensure():
    global _initialized
    if not _initialized:
        init_db()
        seed()
        _initialized = True


def log_ai_record(task_type, input_data=None, output_data=None, model=None, status="success", error=None):
    _ensure()
    conn = _connect()
    conn.execute(
        "INSERT INTO ai_records (task_type, input, output, model, status, error) VALUES (?,?,?,?,?,?)",
        (task_type,
         json.dumps(input_data, ensure_ascii=False)[:10000] if input_data is not None else None,
         json.dumps(output_data, ensure_ascii=False)[:10000] if output_data is not None else None,
         model, status, error))
    conn.commit()
    conn.close()


def recent_records(limit=20):
    _ensure()
    conn = _connect()
    rows = conn.execute(
        "SELECT id, task_type, model, status, error, created_at FROM ai_records ORDER BY id DESC LIMIT ?",
        (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def create_user(username, password_hash, email=None):
    _ensure()
    conn = _connect()
    c = conn.cursor()
    c.execute("INSERT INTO users (username, password_hash, email) VALUES (?,?,?)",
              (username, password_hash, email))
    conn.commit()
    uid = c.lastrowid
    conn.close()
    return uid


def get_user_by_username(username):
    _ensure()
    conn = _connect()
    row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()
    return dict(row) if row else None


def get_user_by_id(user_id):
    _ensure()
    conn = _connect()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def save_resume(user_id, job_id, title, content, source, status="completed"):
    _ensure()
    conn = _connect()
    c = conn.cursor()
    c.execute("INSERT INTO resumes (user_id, job_id, title, content, source, status) VALUES (?,?,?,?,?,?)",
              (user_id, job_id, title, json.dumps(content, ensure_ascii=False), source, status))
    conn.commit()
    rid = c.lastrowid
    conn.close()
    return rid


def get_resumes(user_id):
    _ensure()
    conn = _connect()
    rows = conn.execute("""
        SELECT r.id, r.title, r.source, r.status, r.created_at, j.title AS job_title
        FROM resumes r LEFT JOIN jobs j ON r.job_id = j.job_id
        WHERE r.user_id = ? ORDER BY r.id DESC
    """, (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_resume(resume_id):
    _ensure()
    conn = _connect()
    row = conn.execute("SELECT * FROM resumes WHERE id = ?", (resume_id,)).fetchone()
    conn.close()
    if not row:
        return None
    d = dict(row)
    if d.get("content"):
        try:
            d["content"] = json.loads(d["content"])
        except Exception:
            pass
    return d


def mark_applied(user_id, job_id, resume_id):
    _ensure()
    conn = _connect()
    c = conn.cursor()
    c.execute("INSERT INTO job_applications (user_id, job_id, resume_id) VALUES (?,?,?)",
              (user_id, job_id, resume_id))
    conn.commit()
    aid = c.lastrowid
    conn.close()
    return aid


def get_applications(user_id):
    _ensure()
    conn = _connect()
    rows = conn.execute("""
        SELECT a.id, a.applied_at, j.title AS job_title
        FROM job_applications a LEFT JOIN jobs j ON a.job_id = j.job_id
        WHERE a.user_id = ? ORDER BY a.id DESC
    """, (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_user_stats(user_id):
    _ensure()
    conn = _connect()
    resumes = conn.execute("SELECT COUNT(*) FROM resumes WHERE user_id = ?", (user_id,)).fetchone()[0]
    applied = conn.execute("SELECT COUNT(*) FROM job_applications WHERE user_id = ?", (user_id,)).fetchone()[0]
    conn.close()
    return {"resumes": resumes, "applied": applied}


def list_categories():
    _ensure()
    conn = _connect()
    rows = conn.execute("""
        SELECT c.id, c.name, c.parent_id,
               (SELECT COUNT(*) FROM jobs j WHERE j.category_id = c.id) AS job_count
        FROM job_categories c ORDER BY c.id
    """).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def create_category(name, parent_id=None):
    _ensure()
    conn = _connect()
    c = conn.cursor()
    c.execute("INSERT INTO job_categories (name, parent_id) VALUES (?,?)", (name, parent_id))
    conn.commit()
    cid = c.lastrowid
    conn.close()
    return cid


def update_category(cat_id, name):
    _ensure()
    conn = _connect()
    conn.execute("UPDATE job_categories SET name = ? WHERE id = ?", (name, cat_id))
    conn.commit()
    conn.close()


def delete_category(cat_id):
    _ensure()
    conn = _connect()
    job_count = conn.execute("SELECT COUNT(*) FROM jobs WHERE category_id = ?", (cat_id,)).fetchone()[0]
    child_count = conn.execute("SELECT COUNT(*) FROM job_categories WHERE parent_id = ?", (cat_id,)).fetchone()[0]
    if job_count or child_count:
        conn.close()
        raise ValueError("has jobs or sub-categories")
    conn.execute("DELETE FROM job_categories WHERE id = ?", (cat_id,))
    conn.commit()
    conn.close()


def list_jobs():
    _ensure()
    conn = _connect()
    rows = conn.execute("""
        SELECT id, job_id, title, domain, function_family, base_jd, brief,
               entry_difficulty, competition, updated_at
        FROM jobs ORDER BY id
    """).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_job(job_pk):
    _ensure()
    conn = _connect()
    row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_pk,)).fetchone()
    conn.close()
    return dict(row) if row else None


def create_job(job_id, title, domain, function_family, category_id=None, base_jd=None):
    _ensure()
    conn = _connect()
    c = conn.cursor()
    c.execute("""INSERT INTO jobs (job_id, category_id, title, domain, function_family, base_jd)
                 VALUES (?,?,?,?,?,?)""", (job_id, category_id, title, domain, function_family, base_jd))
    conn.commit()
    jid = c.lastrowid
    conn.close()
    return jid


def update_job(job_pk, **fields):
    _ensure()
    conn = _connect()
    allowed = {"title", "domain", "function_family", "base_jd", "brief", "category_id", "entry_difficulty", "competition"}
    sets, vals = [], []
    for k, v in fields.items():
        if k in allowed:
            sets.append(f"{k} = ?")
            vals.append(v)
    if not sets:
        conn.close()
        return
    vals.append(job_pk)
    conn.execute(f"UPDATE jobs SET {', '.join(sets)}, updated_at = CURRENT_TIMESTAMP WHERE id = ?", vals)
    conn.commit()
    conn.close()


def delete_job(job_pk):
    _ensure()
    conn = _connect()
    conn.execute("DELETE FROM jobs WHERE id = ?", (job_pk,))
    conn.commit()
    conn.close()


def list_users():
    _ensure()
    conn = _connect()
    rows = conn.execute("SELECT id, username, email, role, disabled, created_at FROM users ORDER BY id").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def set_user_role(user_id, role):
    _ensure()
    conn = _connect()
    conn.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))
    conn.commit()
    conn.close()


def set_user_disabled(user_id, disabled):
    _ensure()
    conn = _connect()
    conn.execute("UPDATE users SET disabled = ? WHERE id = ?", (1 if disabled else 0, user_id))
    conn.commit()
    conn.close()
