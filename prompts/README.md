# prompts — AI 提示词模板目录

这里统一存放所有 AI 功能的提示词，**不要散落在代码里**，方便团队一起改词、对比效果。

## 6 个提示词文件（已创建）

| 文件名 | 对应功能 | 输入 → 输出 | 注入的知识库 |
|---|---|---|---|
| `jd_parse.md` | ① JD 解读 | JD 原文 → 招聘方需求（硬性 / 软性 / 加分） | job_library / keyword_rules / scoring_standards |
| `career_profile.md` | ② 生成职业画像 | 大白话经历 → 分块画像 | experience_taxonomy / classification_rules |
| `experience_filter.md` | ② 经历筛选 | 画像 + JD 需求 → 匹配度标注 | scoring_standards |
| `experience_polish.md` | ② 经历美化 | 单条经历 + 公司需求 → 润色前后 | scoring_standards |
| `resume_generate.md` | ② 简历生成 | 筛选后经历 + JD → 完整简历 | experience_taxonomy |
| `resume_optimize.md` | ③ 简历优化 | 简历草稿 + JD → 问题清单 + 修改稿 | scoring_standards |

## 三个功能的流水线（对应 UI 文档 §6.1）

- ① 拆 JD：`jd_parse`
- ② 大白话 → 简历：`jd_parse` → `career_profile` → `experience_filter` → `experience_polish` → `resume_generate`
- ③ 简历优化：`jd_parse` → `resume_optimize`

## 约定

- 每个文件里写清楚：角色设定、输入占位符（`{{变量}}`）、输出格式要求（JSON）、规则、示例。
- 占位符统一用双花括号，如 `{{jd_text}}`、`{{experience}}`，方便代码替换。
- 知识库占位符（`{{job_library}}`、`{{scoring_standards}}` 等）由后端从 `data/岗位库/csv/` 读取后注入，改数据不动提示词。
- 改提示词不碰代码，改完直接看生成效果。
