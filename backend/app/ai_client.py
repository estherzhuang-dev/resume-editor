"""AI 客户端 —— 走 OpenAI 兼容接口（当前接 DeepSeek，换 provider 只改 .env）。

key 配置在 backend/.env（从 .env.example 复制），本文件只负责调用与 JSON 解析。
"""
import os
import json
from pathlib import Path

from dotenv import load_dotenv
from openai import OpenAI

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def get_client():
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key:
        raise RuntimeError("OPENAI_API_KEY 未配置：请在 backend/.env 填入 DeepSeek 的 key")
    return OpenAI(
        api_key=key,
        base_url=os.getenv("OPENAI_BASE_URL", "https://api.deepseek.com"),
    )


def chat_text(system: str, user: str, temperature: float = 0.2) -> str:
    """调用模型，返回原始文本。"""
    client = get_client()
    model = os.getenv("AI_MODEL", "deepseek-chat")
    resp = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        temperature=temperature,
    )
    return resp.choices[0].message.content


def extract_json(text: str):
    """尽力从模型输出里解析 JSON（剥掉 ``` 围栏、定位 { }）。失败返回 None。"""
    t = (text or "").strip()
    if t.startswith("```"):
        lines = t.split("\n")
        if len(lines) > 1:
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        t = "\n".join(lines).strip()
    try:
        return json.loads(t)
    except Exception:
        pass
    s = t.find("{")
    e = t.rfind("}")
    if s != -1 and e > s:
        try:
            return json.loads(t[s:e + 1])
        except Exception:
            pass
    return None
