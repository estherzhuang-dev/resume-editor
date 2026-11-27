"""ResumeUp 后端入口：FastAPI + 6 个 AI 功能路由 + 前端静态托管。

运行：cd backend && uvicorn app.main:app --reload --port 8000
然后浏览器打开 http://localhost:8000
"""
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import ai_client, knowledge

ROOT = Path(__file__).resolve().parent.parent.parent
FRONTEND_DIR = ROOT / "frontend"

app = FastAPI(title="ResumeUp API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SYSTEM = (
    "You are an expert resume and JD assistant. "
    "Return ONLY valid JSON — no markdown fences, no commentary outside the JSON."
)

# 6 个 AI 功能：prompt 文件名 + 输入占位符 + 要注入的知识库表
TASKS = {
    "jd_parse": {
        "prompt": "jd_parse",
        "inputs": ["jd_text"],
        "knowledge": ["job_library", "keyword_rules", "scoring_standards"],
    },
    "career_profile": {
        "prompt": "career_profile",
        "inputs": ["experiences"],
        "knowledge": ["experience_taxonomy", "classification_rules"],
    },
    "experience_filter": {
        "prompt": "experience_filter",
        "inputs": ["profile", "jd_requirements"],
        "knowledge": ["scoring_standards"],
    },
    "experience_polish": {
        "prompt": "experience_polish",
        "inputs": ["experience", "company_requirements"],
        "knowledge": ["scoring_standards"],
    },
    "resume_generate": {
        "prompt": "resume_generate",
        "inputs": ["selected_experiences", "jd_requirements"],
        "knowledge": ["experience_taxonomy"],
    },
    "resume_optimize": {
        "prompt": "resume_optimize",
        "inputs": ["resume_text", "jd_requirements"],
        "knowledge": ["scoring_standards"],
    },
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


@app.get("/api/health")
def health():
    return {"ok": True, "model": __import__("os").getenv("AI_MODEL", "deepseek-chat")}


@app.post("/api/ai/{task}")
async def run_task(task: str, request: Request):
    if task not in TASKS:
        raise HTTPException(status_code=404, detail=f"unknown task: {task}")
    body = await request.json()
    prompt = build_prompt(task, body)
    try:
        raw = ai_client.chat_text(SYSTEM, prompt)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI call failed: {e}")
    parsed = ai_client.extract_json(raw)
    if parsed is None:
        return {"error": "non_json", "raw": raw}
    return parsed


# 托管前端（放在 API 路由之后）
app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
