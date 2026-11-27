"""加载 prompts/*.md 与 data/岗位库/csv/*.csv，供提示词注入使用。"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent  # 仓库根目录
PROMPTS_DIR = ROOT / "prompts"
DATA_DIR = ROOT / "data" / "岗位库" / "csv"

_cache = {}


def load_prompt(name: str) -> str:
    return (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")


def _load_csv(filename: str):
    with open(DATA_DIR / filename, encoding="utf-8-sig") as f:
        return [dict(r) for r in csv.DictReader(f)]


def get_knowledge(key: str) -> str:
    """返回某个知识库表的 JSON 字符串（缓存，供替换 {{变量}} 用）。"""
    if key in _cache:
        return _cache[key]

    if key == "job_library":
        rows = _load_csv("01_Job_Library.csv")
        val = json.dumps([
            {
                "job_id": r["job_id"], "title": r["role_title"],
                "domain": r["domain"], "function": r["function_family"],
                "behaviour_profile": r["behaviour_profile"],
                "tech_profile": r["tech_profile"],
                "jd_signals": r["jd_signals"],
                "entry_difficulty": r["entry_difficulty"],
                "competition": r["competition"],
            }
            for r in rows
        ], ensure_ascii=False)
    elif key == "scoring_standards":
        val = json.dumps(_load_csv("02_Scoring_Standards.csv"), ensure_ascii=False)
    elif key == "experience_taxonomy":
        val = json.dumps(_load_csv("03_Experience_Taxonomy.csv"), ensure_ascii=False)
    elif key == "classification_rules":
        val = json.dumps(_load_csv("04_Classification_Rules.csv"), ensure_ascii=False)
    elif key == "keyword_rules":
        val = json.dumps(_load_csv("05_Keyword_Rules.csv"), ensure_ascii=False)
    elif key == "writing_guide":
        val = (PROMPTS_DIR / "_writing_guide.md").read_text(encoding="utf-8")
    else:
        val = "[]"

    _cache[key] = val
    return val
