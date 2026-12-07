"""数据库层：支持 SQLite（本地）和 PostgreSQL（云端）。

用环境变量 DATABASE_URL 自动区分：
- 空 / sqlite://...  → 本地 SQLite（database/resume.db）
- postgres://...     → 云端 PostgreSQL
"""
import csv
import json
import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DB_PATH = ROOT / "database" / "resume.db"
DATA_DIR = ROOT / "data" / "岗位库" / "csv"

DATABASE_URL = os.getenv("DATABASE_URL", "")
IS_PG = DATABASE_URL.startswith("postgres") or DATABASE_URL.startswith("postgresql")

DOMAIN_ORDER = [
    "Finance", "Accounting", "Marketing",
    "Consulting & Advisory", "Cross-Functional Business", "Public Sector & Social Impact",
]

_initialized = False


# ---------- 底层连接 / 占位符 ----------

def _connect():
    if IS_PG:
        import psycopg2
        import psycopg2.extras
        conn = psycopg2.connect(DATABASE_URL)
        conn.cursor_factory = psycopg2.extras.RealDictCursor
        return conn
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _q(sql: str) -> str:
    """代码里统一写 ? 占位符；PostgreSQL 需要 %s，这里按需转换。"""
    return sql.replace("?", "%s") if IS_PG else sql


def _execute(conn, sql, params=()):
    cur = conn.cursor()
    cur.execute(_q(sql), params)
    return cur


def _all(conn, sql, params=()):
    return [dict(r) for r in _execute(conn, sql, params).fetchall()]


def _one(conn, sql, params=()):
    row = _execute(conn, sql, params).fetchone()
    return dict(row) if row else None


def _count(conn, sql, params=()):
    return _execute(conn, sql, params).fetchone()["n"]


def _run(conn, sql, params=()):
    _execute(conn, sql, params)


def _insert(conn, sql, params=()):
    """INSERT 并返回新行 id（PG 用 RETURNING，SQLite 用 lastrowid）。"""
    if IS_PG:
        cur = conn.cursor()
        cur.execute(_q(sql) + " RETURNING id", params)
        return cur.fetchone()["id"]
    cur = conn.cursor()
    cur.execute(sql, params)
    return cur.lastrowid


# ---------- 建表 ----------

def _schema():
    id_col = "SERIAL PRIMARY KEY" if IS_PG else "INTEGER PRIMARY KEY AUTOINCREMENT"
    ts = "TIMESTAMP" if IS_PG else "DATETIME"
    return [
        f"CREATE TABLE IF NOT EXISTS users (id {id_col}, username TEXT UNIQUE, password_hash TEXT, email TEXT, name TEXT, city TEXT, phone TEXT, linkedin TEXT, role TEXT DEFAULT 'user', disabled INTEGER DEFAULT 0, created_at {ts} DEFAULT CURRENT_TIMESTAMP)",
        f"CREATE TABLE IF NOT EXISTS job_categories (id {id_col}, name TEXT, parent_id INTEGER, sort_order INTEGER DEFAULT 0)",
        f"CREATE TABLE IF NOT EXISTS jobs (id {id_col}, job_id TEXT UNIQUE, category_id INTEGER, title TEXT, brief TEXT, domain TEXT, function_family TEXT, engagement_levels TEXT, key_behaviours_top3 TEXT, key_skills_top3 TEXT, behaviour_profile TEXT, tech_profile TEXT, jd_signals TEXT, core_deliverables TEXT, entry_difficulty INTEGER, competition INTEGER, conversion TEXT, base_jd TEXT, parsed_requirements TEXT, updated_at {ts} DEFAULT CURRENT_TIMESTAMP)",
        f"CREATE TABLE IF NOT EXISTS behaviours (code TEXT PRIMARY KEY, name TEXT, level_1_baseline TEXT, level_2_important TEXT, level_3_critical TEXT, how_to_prove TEXT)",
        f"CREATE TABLE IF NOT EXISTS skills (code TEXT PRIMARY KEY, type TEXT, name TEXT, level_1_baseline TEXT, level_2_important TEXT, level_3_critical TEXT, how_to_prove TEXT)",
        f"CREATE TABLE IF NOT EXISTS experience_types (category_id TEXT PRIMARY KEY, level_1 TEXT, level_2 TEXT, examples TEXT, what_counts TEXT, what_does_not_count TEXT, resume_section_no_internship TEXT, resume_section_with_internship TEXT, ai_ask TEXT, ai_evidence TEXT, ai_metric TEXT, priority TEXT, typical_entries TEXT)",
        f"CREATE TABLE IF NOT EXISTS classification_rules (rule_id TEXT PRIMARY KEY, situation TEXT, decision TEXT, example TEXT, why_it_matters TEXT)",
        f"CREATE TABLE IF NOT EXISTS jd_keywords (keyword_id TEXT PRIMARY KEY, phrase_in_jd TEXT, mapped_job_ids TEXT, match_weight INTEGER, disambiguation_rule TEXT)",
        f"CREATE TABLE IF NOT EXISTS experiences (id {id_col}, user_id INTEGER, type TEXT, category_id TEXT, start_date TEXT, end_date TEXT, org_name TEXT, role TEXT, description TEXT, skills TEXT, sort_order INTEGER DEFAULT 0, created_at {ts} DEFAULT CURRENT_TIMESTAMP)",
        f"CREATE TABLE IF NOT EXISTS resumes (id {id_col}, user_id INTEGER, job_id TEXT, title TEXT, content TEXT, source TEXT, status TEXT DEFAULT 'draft', template TEXT, created_at {ts} DEFAULT CURRENT_TIMESTAMP, updated_at {ts} DEFAULT CURRENT_TIMESTAMP)",
        f"CREATE TABLE IF NOT EXISTS job_applications (id {id_col}, user_id INTEGER, job_id TEXT, resume_id INTEGER, applied_at {ts} DEFAULT CURRENT_TIMESTAMP)",
        f"CREATE TABLE IF NOT EXISTS ai_records (id {id_col}, user_id INTEGER, task_type TEXT, input TEXT, output TEXT, model TEXT, status TEXT, error TEXT, created_at {ts} DEFAULT CURRENT_TIMESTAMP)",
    ]


def init_db():
    conn = _connect()
    for stmt in _schema():
        conn.cursor().execute(stmt)
    for col in ["disabled INTEGER DEFAULT 0", "name TEXT", "city TEXT", "phone TEXT", "linkedin TEXT"]:
        try:
            if IS_PG:
                conn.cursor().execute(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {col}")
            else:
                conn.cursor().execute(f"ALTER TABLE users ADD COLUMN {col}")
        except Exception:
            pass
    conn.commit()
    conn.close()


def _rows(filename):
    with open(DATA_DIR / filename, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def seed():
    conn = _connect()

    if _count(conn, "SELECT COUNT(*) AS n FROM behaviours") == 0:
        for r in _rows("02_Scoring_Standards.csv"):
            code = r["id"]
            if code.startswith("B"):
                _run(conn, "INSERT INTO behaviours VALUES (?,?,?,?,?,?)",
                     (code, r["name"], r["level_1_baseline"], r["level_2_important"], r["level_3_critical"], r["how_to_prove"]))
            elif code.startswith("T"):
                _run(conn, "INSERT INTO skills VALUES (?,?,?,?,?,?,?)",
                     (code, r["type"], r["name"], r["level_1_baseline"], r["level_2_important"], r["level_3_critical"], r["how_to_prove"]))

    if _count(conn, "SELECT COUNT(*) AS n FROM experience_types") == 0:
        for r in _rows("03_Experience_Taxonomy.csv"):
            _run(conn, "INSERT INTO experience_types VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                 (r["category_id"], r["level_1"], r["level_2"], r["examples"], r["what_counts"], r["what_does_not_count"],
                  r["resume_section_A_no_internship"], r["resume_section_B_with_internship"],
                  r["ai_ask"], r["ai_evidence"], r["ai_metric"], r["priority"], r["typical_entries"]))

    if _count(conn, "SELECT COUNT(*) AS n FROM classification_rules") == 0:
        for r in _rows("04_Classification_Rules.csv"):
            _run(conn, "INSERT INTO classification_rules VALUES (?,?,?,?,?)",
                 (r["rule_id"], r["situation"], r["decision"], r["example"], r["why_it_matters"]))

    if _count(conn, "SELECT COUNT(*) AS n FROM jd_keywords") == 0:
        for r in _rows("05_Keyword_Rules.csv"):
            _run(conn, "INSERT INTO jd_keywords VALUES (?,?,?,?,?)",
                 (r["keyword_id"], r["phrase_in_jd"], r["mapped_job_ids"], int(r["match_weight"]), r["disambiguation_rule"]))

    if _count(conn, "SELECT COUNT(*) AS n FROM job_categories") == 0:
        job_rows = _rows("01_Job_Library.csv")
        for d in DOMAIN_ORDER:
            dom_id = _insert(conn, "INSERT INTO job_categories (name, parent_id) VALUES (?, NULL)", (d,))
            funcs = sorted({r["function_family"] for r in job_rows if r["domain"] == d})
            for f in funcs:
                func_id = _insert(conn, "INSERT INTO job_categories (name, parent_id) VALUES (?, ?)", (f, dom_id))
                for r in job_rows:
                    if r["domain"] == d and r["function_family"] == f:
                        _run(conn, """INSERT INTO jobs (job_id, category_id, title, domain, function_family, engagement_levels,
                                     key_behaviours_top3, key_skills_top3, behaviour_profile, tech_profile,
                                     jd_signals, core_deliverables, entry_difficulty, competition, conversion)
                                     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                             (r["job_id"], func_id, r["role_title"], r["domain"], r["function_family"],
                              r["engagement_levels"], r["key_behaviours_top3"], r["key_skills_top3"],
                              r["behaviour_profile"], r["tech_profile"], r["jd_signals"], r["core_deliverables"],
                              int(r["entry_difficulty"]), int(r["competition"]), r["conversion"]))
    conn.commit()
    conn.close()


def _ensure():
    global _initialized
    if not _initialized:
        init_db()
        seed()
        _initialized = True


# ---------- 记录 ----------

def log_ai_record(task_type, input_data=None, output_data=None, model=None, status="success", error=None):
    _ensure()
    conn = _connect()
    _run(conn, "INSERT INTO ai_records (task_type, input, output, model, status, error) VALUES (?,?,?,?,?,?)",
         (task_type,
          json.dumps(input_data, ensure_ascii=False)[:10000] if input_data is not None else None,
          json.dumps(output_data, ensure_ascii=False)[:10000] if output_data is not None else None,
          model, status, error))
    conn.commit()
    conn.close()


def recent_records(limit=20):
    _ensure()
    conn = _connect()
    rows = _all(conn, "SELECT id, task_type, model, status, error, created_at FROM ai_records ORDER BY id DESC LIMIT ?", (limit,))
    conn.close()
    return rows


# ---------- 用户 ----------

def create_user(username, password_hash, email=None):
    _ensure()
    conn = _connect()
    uid = _insert(conn, "INSERT INTO users (username, password_hash, email) VALUES (?,?,?)", (username, password_hash, email))
    conn.commit()
    conn.close()
    return uid


def get_user_by_username(username):
    _ensure()
    conn = _connect()
    row = _one(conn, "SELECT * FROM users WHERE username = ?", (username,))
    conn.close()
    return row


def get_user_by_id(user_id):
    _ensure()
    conn = _connect()
    row = _one(conn, "SELECT * FROM users WHERE id = ?", (user_id,))
    conn.close()
    return row


def list_users():
    _ensure()
    conn = _connect()
    rows = _all(conn, "SELECT id, username, email, role, disabled, created_at FROM users ORDER BY id")
    conn.close()
    return rows


def set_user_role(user_id, role):
    _ensure()
    conn = _connect()
    _run(conn, "UPDATE users SET role = ? WHERE id = ?", (role, user_id))
    conn.commit()
    conn.close()


def set_user_disabled(user_id, disabled):
    _ensure()
    conn = _connect()
    _run(conn, "UPDATE users SET disabled = ? WHERE id = ?", (1 if disabled else 0, user_id))
    conn.commit()
    conn.close()


def update_user_profile(user_id, name=None, city=None, phone=None, linkedin=None):
    _ensure()
    conn = _connect()
    _run(conn, "UPDATE users SET name = ?, city = ?, phone = ?, linkedin = ? WHERE id = ?",
         (name, city, phone, linkedin, user_id))
    conn.commit()
    conn.close()


# ---------- 简历 / 投递 ----------

def save_resume(user_id, job_id, title, content, source, status="completed"):
    _ensure()
    conn = _connect()
    rid = _insert(conn, "INSERT INTO resumes (user_id, job_id, title, content, source, status) VALUES (?,?,?,?,?,?)",
                  (user_id, job_id, title, json.dumps(content, ensure_ascii=False), source, status))
    conn.commit()
    conn.close()
    return rid


def get_resumes(user_id):
    _ensure()
    conn = _connect()
    rows = _all(conn, """SELECT r.id, r.title, r.source, r.status, r.created_at, j.title AS job_title
                         FROM resumes r LEFT JOIN jobs j ON r.job_id = j.job_id
                         WHERE r.user_id = ? ORDER BY r.id DESC""", (user_id,))
    conn.close()
    return rows


def get_resume(resume_id):
    _ensure()
    conn = _connect()
    d = _one(conn, "SELECT * FROM resumes WHERE id = ?", (resume_id,))
    conn.close()
    if d and d.get("content"):
        try:
            d["content"] = json.loads(d["content"])
        except Exception:
            pass
    return d


def mark_applied(user_id, job_id, resume_id):
    _ensure()
    conn = _connect()
    aid = _insert(conn, "INSERT INTO job_applications (user_id, job_id, resume_id) VALUES (?,?,?)", (user_id, job_id, resume_id))
    conn.commit()
    conn.close()
    return aid


def get_applications(user_id):
    _ensure()
    conn = _connect()
    rows = _all(conn, """SELECT a.id, a.job_id, a.applied_at, j.title AS job_title
                         FROM job_applications a LEFT JOIN jobs j ON a.job_id = j.job_id
                         WHERE a.user_id = ? ORDER BY a.id DESC""", (user_id,))
    conn.close()
    return rows


def get_user_stats(user_id):
    _ensure()
    conn = _connect()
    resumes = _count(conn, "SELECT COUNT(*) AS n FROM resumes WHERE user_id = ?", (user_id,))
    applied = _count(conn, "SELECT COUNT(*) AS n FROM job_applications WHERE user_id = ?", (user_id,))
    conn.close()
    return {"resumes": resumes, "applied": applied}


# ---------- 岗位分类 ----------

def list_categories():
    _ensure()
    conn = _connect()
    rows = _all(conn, """SELECT c.id, c.name, c.parent_id,
                         (SELECT COUNT(*) FROM jobs j WHERE j.category_id = c.id) AS job_count
                         FROM job_categories c ORDER BY c.id""")
    conn.close()
    return rows


def create_category(name, parent_id=None):
    _ensure()
    conn = _connect()
    cid = _insert(conn, "INSERT INTO job_categories (name, parent_id) VALUES (?,?)", (name, parent_id))
    conn.commit()
    conn.close()
    return cid


def update_category(cat_id, name):
    _ensure()
    conn = _connect()
    _run(conn, "UPDATE job_categories SET name = ? WHERE id = ?", (name, cat_id))
    conn.commit()
    conn.close()


def delete_category(cat_id):
    _ensure()
    conn = _connect()
    job_count = _count(conn, "SELECT COUNT(*) AS n FROM jobs WHERE category_id = ?", (cat_id,))
    child_count = _count(conn, "SELECT COUNT(*) AS n FROM job_categories WHERE parent_id = ?", (cat_id,))
    if job_count or child_count:
        conn.close()
        raise ValueError("has jobs or sub-categories")
    _run(conn, "DELETE FROM job_categories WHERE id = ?", (cat_id,))
    conn.commit()
    conn.close()


# ---------- 岗位（JD 库） ----------

def list_jobs():
    _ensure()
    conn = _connect()
    rows = _all(conn, """SELECT id, job_id, title, domain, function_family, base_jd, brief,
                         entry_difficulty, competition, updated_at FROM jobs ORDER BY id""")
    conn.close()
    return rows


def get_job(job_pk):
    _ensure()
    conn = _connect()
    row = _one(conn, "SELECT * FROM jobs WHERE id = ?", (job_pk,))
    conn.close()
    return row


def get_job_by_code(job_code):
    _ensure()
    conn = _connect()
    row = _one(conn, "SELECT * FROM jobs WHERE job_id = ?", (job_code,))
    conn.close()
    return row


def create_job(job_id, title, domain, function_family, category_id=None, base_jd=None):
    _ensure()
    conn = _connect()
    jid = _insert(conn, "INSERT INTO jobs (job_id, category_id, title, domain, function_family, base_jd) VALUES (?,?,?,?,?,?)",
                  (job_id, category_id, title, domain, function_family, base_jd))
    conn.commit()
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
    if sets:
        vals.append(job_pk)
        _run(conn, f"UPDATE jobs SET {', '.join(sets)}, updated_at = CURRENT_TIMESTAMP WHERE id = ?", vals)
        conn.commit()
    conn.close()


def delete_job(job_pk):
    _ensure()
    conn = _connect()
    _run(conn, "DELETE FROM jobs WHERE id = ?", (job_pk,))
    conn.commit()
    conn.close()
