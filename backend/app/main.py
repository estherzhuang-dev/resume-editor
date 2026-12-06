"""ResumeUp 后端入口：FastAPI + AI 功能路由 + 流水线 + 文件上传 + 前端托管。

运行：cd backend && uvicorn app.main:app --port 8000
"""
import io
import json
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, UploadFile, File, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pypdf import PdfReader

from . import ai_client, knowledge, db, auth, ocr

ROOT = Path(__file__).resolve().parent.parent.parent
FRONTEND_DIR = ROOT / "frontend"

app = FastAPI(title="ResumeUp API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

SYSTEM = (
    "You are an expert resume and JD assistant. "
    "Return ONLY valid JSON — no markdown fences, no commentary outside the JSON."
)

# 6 个 AI 功能：prompt 文件名 + 输入占位符 + 要注入的知识库表
TASKS = {
    "jd_parse": {"prompt": "jd_parse", "inputs": ["jd_text"], "knowledge": ["job_library", "keyword_rules", "scoring_standards"]},
    "career_profile": {"prompt": "career_profile", "inputs": ["experiences"], "knowledge": ["experience_taxonomy", "classification_rules"]},
    "classify_experiences": {"prompt": "classify_experiences", "inputs": ["experiences"], "knowledge": ["experience_taxonomy", "classification_rules"]},
    "experience_filter": {"prompt": "experience_filter", "inputs": ["profile", "jd_requirements"], "knowledge": ["scoring_standards"]},
    "experience_polish": {"prompt": "experience_polish", "inputs": ["experience", "company_requirements"], "knowledge": ["scoring_standards", "writing_guide"]},
    "resume_generate": {"prompt": "resume_generate", "inputs": ["selected_experiences", "jd_requirements"], "knowledge": ["experience_taxonomy", "writing_guide"]},
    "resume_optimize": {"prompt": "resume_optimize", "inputs": ["resume_text", "jd_requirements"], "knowledge": ["scoring_standards", "writing_guide"]},
}


def build_prompt(task: str, data: dict) -> str:
    cfg = TASKS[task]
    template = knowledge.load_prompt(cfg["prompt"])
    for k in cfg["knowledge"]:
        template = template.replace("{{" + k + "}}", knowledge.get_knowledge(k))
    for k in cfg["inputs"]:
        v = data.get(k, "")
        if not isinstance(v, str):
            v = json.dumps(v, ensure_ascii=False)
        template = template.replace("{{" + k + "}}", v)
    return template


def run_single(task: str, data: dict):
    prompt = build_prompt(task, data)
    model = os.getenv("AI_MODEL", "deepseek-chat")
    try:
        raw = ai_client.chat_text(SYSTEM, prompt)
    except Exception as e:
        db.log_ai_record(task_type=task, input_data=data, model=model, status="failed", error=str(e))
        raise HTTPException(status_code=502, detail=f"AI call failed ({task}): {e}")
    parsed = ai_client.extract_json(raw)
    if parsed is None:
        db.log_ai_record(task_type=task, input_data=data, output_data={"raw": raw[:500]}, model=model, status="failed", error="non_json")
        raise HTTPException(status_code=502, detail=f"AI returned non-JSON ({task}): {raw[:200]}")
    db.log_ai_record(task_type=task, input_data=data, output_data=parsed, model=model, status="success")
    return parsed


def _jd_context(jd_text: str) -> str:
    """拆 JD 并把需求整理成后续步骤要用的上下文 JSON 字符串。"""
    jd = run_single("jd_parse", {"jd_text": jd_text})
    ctx = {"summary": jd.get("summary"), "requirements": jd.get("requirements")}
    return json.dumps(ctx, ensure_ascii=False)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/records")
def records(limit: int = 20, authorization: str = Header(default="")):
    require_admin(authorization)
    return db.recent_records(limit)


@app.post("/api/auth/register")
async def register(request: Request):
    body = await request.json()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    email = body.get("email") or None
    if not username or not password:
        raise HTTPException(status_code=400, detail="username and password are required")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="password must be at least 6 characters")
    if db.get_user_by_username(username):
        raise HTTPException(status_code=409, detail="username already taken")
    uid = db.create_user(username, auth.hash_password(password), email)
    return {"token": auth.create_token(uid), "user_id": uid, "username": username}


@app.post("/api/auth/login")
async def login(request: Request):
    body = await request.json()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    user = db.get_user_by_username(username)
    if not user or not auth.verify_password(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="invalid username or password")
    return {"token": auth.create_token(user["id"]), "user_id": user["id"], "username": user["username"]}


@app.get("/api/auth/me")
def me(authorization: str = Header(default="")):
    token = (authorization or "").removeprefix("Bearer ").strip()
    uid = auth.verify_token(token) if token else None
    if not uid:
        raise HTTPException(status_code=401, detail="not authenticated")
    user = db.get_user_by_id(uid)
    if not user:
        raise HTTPException(status_code=401, detail="user not found")
    return {"user_id": user["id"], "username": user["username"], "email": user["email"], "role": user["role"],
            "name": user.get("name"), "city": user.get("city"), "phone": user.get("phone"), "linkedin": user.get("linkedin")}


@app.put("/api/profile")
async def update_profile(request: Request, authorization: str = Header(default="")):
    user = current_user(authorization)
    body = await request.json()
    db.update_user_profile(
        user["id"],
        body.get("name"), body.get("city"), body.get("phone"), body.get("linkedin"),
    )
    return {"ok": True}


def current_user(authorization: str):
    token = (authorization or "").removeprefix("Bearer ").strip()
    uid = auth.verify_token(token) if token else None
    if not uid:
        raise HTTPException(status_code=401, detail="not authenticated")
    user = db.get_user_by_id(uid)
    if not user:
        raise HTTPException(status_code=401, detail="user not found")
    return user


_admin_ensured = False


def ensure_admin():
    global _admin_ensured
    if _admin_ensured:
        return
    _admin_ensured = True
    username = os.getenv("ADMIN_USERNAME", "admin").strip()
    password = os.getenv("ADMIN_PASSWORD", "admin123")
    if not username or not password:
        return
    user = db.get_user_by_username(username)
    if not user:
        db.create_user(username, auth.hash_password(password), None)
        user = db.get_user_by_username(username)
    if user and user.get("role") != "admin":
        db.set_user_role(user["id"], "admin")


def require_admin(authorization: str):
    ensure_admin()
    user = current_user(authorization)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="admin only")
    return user


ensure_admin()


@app.post("/api/resumes")
async def save_resume(request: Request, authorization: str = Header(default="")):
    user = current_user(authorization)
    body = await request.json()
    content = body.get("content")
    if not isinstance(content, (dict, list)):
        raise HTTPException(status_code=400, detail="content must be a JSON object")
    rid = db.save_resume(
        user["id"],
        body.get("job_id"),
        str(body.get("title") or "Untitled resume"),
        content,
        body.get("source") or "generated",
    )
    return {"id": rid}


@app.get("/api/resumes")
def list_resumes(authorization: str = Header(default="")):
    user = current_user(authorization)
    return db.get_resumes(user["id"])


@app.get("/api/resumes/{resume_id}")
def get_resume(resume_id: int, authorization: str = Header(default="")):
    user = current_user(authorization)
    resume = db.get_resume(resume_id)
    if not resume or resume["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="resume not found")
    return resume


@app.post("/api/applications")
async def mark_applied(request: Request, authorization: str = Header(default="")):
    user = current_user(authorization)
    body = await request.json()
    aid = db.mark_applied(user["id"], body.get("job_id"), body.get("resume_id"))
    return {"id": aid}


@app.get("/api/applications")
def list_applications(authorization: str = Header(default="")):
    user = current_user(authorization)
    return db.get_applications(user["id"])


@app.get("/api/stats")
def stats(authorization: str = Header(default="")):
    user = current_user(authorization)
    return db.get_user_stats(user["id"])


@app.get("/api/jobs/{job_code}")
def get_job(job_code: str):
    job = db.get_job_by_code(job_code)
    if not job:
        raise HTTPException(status_code=404, detail="job not found")
    return job


@app.get("/api/admin/categories")
def admin_categories(authorization: str = Header(default="")):
    require_admin(authorization)
    return db.list_categories()


@app.post("/api/admin/categories")
async def admin_create_category(request: Request, authorization: str = Header(default="")):
    require_admin(authorization)
    body = await request.json()
    name = str(body.get("name", "")).strip()
    if not name:
        raise HTTPException(status_code=400, detail="name is required")
    return {"id": db.create_category(name, body.get("parent_id"))}


@app.put("/api/admin/categories/{cat_id}")
async def admin_update_category(cat_id: int, request: Request, authorization: str = Header(default="")):
    require_admin(authorization)
    body = await request.json()
    name = str(body.get("name", "")).strip()
    if not name:
        raise HTTPException(status_code=400, detail="name is required")
    db.update_category(cat_id, name)
    return {"ok": True}


@app.delete("/api/admin/categories/{cat_id}")
def admin_delete_category(cat_id: int, authorization: str = Header(default="")):
    require_admin(authorization)
    try:
        db.delete_category(cat_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"ok": True}


@app.get("/api/admin/jobs")
def admin_jobs(authorization: str = Header(default="")):
    require_admin(authorization)
    return db.list_jobs()


@app.post("/api/admin/jobs")
async def admin_create_job(request: Request, authorization: str = Header(default="")):
    require_admin(authorization)
    body = await request.json()
    jid = db.create_job(
        str(body.get("job_id", "")).strip(),
        str(body.get("title", "")).strip(),
        str(body.get("domain", "")).strip(),
        str(body.get("function_family", "")).strip(),
        body.get("category_id"),
        body.get("base_jd"),
    )
    return {"id": jid}


@app.put("/api/admin/jobs/{job_pk}")
async def admin_update_job(job_pk: int, request: Request, authorization: str = Header(default="")):
    require_admin(authorization)
    body = await request.json()
    db.update_job(job_pk, **body)
    return {"ok": True}


@app.delete("/api/admin/jobs/{job_pk}")
def admin_delete_job(job_pk: int, authorization: str = Header(default="")):
    require_admin(authorization)
    db.delete_job(job_pk)
    return {"ok": True}


@app.get("/api/admin/users")
def admin_users(authorization: str = Header(default="")):
    require_admin(authorization)
    return db.list_users()


@app.put("/api/admin/users/{user_id}")
async def admin_update_user(user_id: int, request: Request, authorization: str = Header(default="")):
    require_admin(authorization)
    body = await request.json()
    if "disabled" in body:
        db.set_user_disabled(user_id, body["disabled"])
    if "role" in body:
        db.set_user_role(user_id, body["role"])
    return {"ok": True}


@app.post("/api/ai/{task}")
async def run_task(task: str, request: Request):
    if task not in TASKS:
        raise HTTPException(status_code=404, detail=f"unknown task: {task}")
    body = await request.json()
    return run_single(task, body)


@app.post("/api/resume/generate")
async def generate_resume(request: Request):
    """功能②：大白话经历 + JD → 完整简历（内部跑 jd_parse → career_profile → resume_generate）。"""
    body = await request.json()
    experiences = str(body.get("experiences", "")).strip()
    jd_text = str(body.get("jd_text", "")).strip()
    if not experiences or not jd_text:
        raise HTTPException(status_code=400, detail="experiences and jd_text are required")
    jd_req = _jd_context(jd_text)
    profile = run_single("career_profile", {"experiences": experiences})
    return run_single("resume_generate", {
        "selected_experiences": json.dumps(profile, ensure_ascii=False),
        "jd_requirements": jd_req,
    })


@app.post("/api/resume/optimize")
async def optimize_resume(request: Request):
    """功能③：已有简历 + JD → 问题清单 + 不足 + 修改稿（内部跑 jd_parse → resume_optimize）。"""
    body = await request.json()
    resume_text = str(body.get("resume_text", "")).strip()
    jd_text = str(body.get("jd_text", "")).strip()
    if not resume_text or not jd_text:
        raise HTTPException(status_code=400, detail="resume_text and jd_text are required")
    jd_req = _jd_context(jd_text)
    return run_single("resume_optimize", {"resume_text": resume_text, "jd_requirements": jd_req})


IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}


@app.post("/api/upload/extract")
async def upload_extract(file: UploadFile = File(...)):
    """上传 PDF / TXT / 图片，提取纯文本返回（JD、经历、简历都走这里）。"""
    filename = (file.filename or "").lower()
    content = await file.read()
    if filename.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(content))
            text = "\n".join((p.extract_text() or "") for p in reader.pages)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Could not read PDF: {e}")
    elif filename.endswith((".txt", ".md")):
        text = content.decode("utf-8", errors="replace")
    elif any(filename.endswith(e) for e in IMAGE_EXTS):
        try:
            text = ocr.image_to_text(content)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"OCR failed: {e}")
    else:
        raise HTTPException(status_code=400, detail="Only PDF, TXT, or image files are supported")
    return {"text": text.strip(), "filename": file.filename}


# 托管前端（放在 API 路由之后）
app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
