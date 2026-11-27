# AI 接入方案 — AI 简历制作 / 修改

> 说明怎么接 AI、key 怎么配、提示词放哪、调用失败怎么兜底。
> 你们**已有 API key**，本方案把 AI 层做成「可换 provider」，写代码时告诉我 key 是哪家，我再把调用示例具体化。

---

## 1. 总体思路：业务代码与模型解耦

```
业务代码（FastAPI 路由）
      │  调用
      ▼
ai_client.py   ← 唯一接触模型的地方，provider 可换
      │  读取
      ▼
prompts/*.md   ← 所有提示词模板（团队可改词，不动代码）
      │
      ▼
模型（Claude / OpenAI 兼容 / DeepSeek 等）
```

**好处**：换模型、改提示词都不影响页面和业务逻辑，方便团队分工。

---

## 2. key 配置方式

- key 放在 `backend/.env`（从 `.env.example` 复制后填写）。
- 代码里用 `python-dotenv` 读取，**绝不把 key 写进代码**。
- `.env` 已被 `.gitignore` 忽略，不会被提交到仓库。

**支持两类接口（二选一）：**

| 接口类型 | 适用模型 | 环境变量 |
|---|---|---|
| OpenAI 兼容 | DeepSeek / Moonshot / GLM / OpenAI 等 | `OPENAI_API_KEY` + `OPENAI_BASE_URL` + `AI_MODEL` |
| Claude 官方 | Claude | `ANTHROPIC_API_KEY` + `AI_MODEL` |

---

## 3. 提示词文件（放 `prompts/`，命名已定）

| 文件 | 功能 | 输入占位符 |
|---|---|---|
| `jd_parse.md` | JD 解读 | `{{jd_text}}` |
| `career_profile.md` | 生成职业画像 | `{{experiences}}` |
| `experience_filter.md` | 经历筛选 | `{{profile}}` + `{{jd_requirements}}` |
| `experience_polish.md` | 经历美化 | `{{experience}}` + `{{company_requirements}}` |
| `resume_generate.md` | 简历生成 | `{{selected_experiences}}` + `{{jd_requirements}}` |
| `resume_optimize.md` | 简历优化 | `{{resume_text}}` + `{{jd_requirements}}` |

> 2026-11-27 更新：6 个提示词已写入 `prompts/`。除下表占位符外，还注入岗位知识库（`data/岗位库/` 的 5 张表）作为上下文变量：`{{job_library}}`、`{{scoring_standards}}`、`{{experience_taxonomy}}`、`{{keyword_rules}}`、`{{classification_rules}}`。

**每个提示词文件里写清楚：**
1. 角色设定（如「你是一名资深 HR / 简历专家」）。
2. 输入（用 `{{变量}}` 占位）。
3. 输出格式要求（**尽量要求 JSON**，方便前端结构化展示）。
4. 一个输入→输出示例（帮你们测试提示词效果）。

---

## 4. 调用流程

以「JD 解读」为例：

```
1. 前端把 JD 文本 POST 给后端 /ai/jd/parse
2. 后端读 prompts/jd_parse.md，替换 {{jd_text}}
3. ai_client.py 调模型，要求返回 JSON
4. 解析 JSON，写入 ai_records 表（记录本次调用）
5. 返回结构化「需求卡片」给前端展示
```

其余 5 个 AI 功能同理，只是提示词文件和输入输出不同。

---

## 5. 失败处理与兜底

| 情况 | 处理 |
|---|---|
| 模型超时 / 网络错误 | 后端返回错误码 + 友好提示，前端给「重试」按钮，**不丢用户已填数据** |
| 返回不是合法 JSON | 重试一次；仍失败则降级为纯文本展示 |
| 超出长度限制 | 长经历/JD 先做摘要截断，再喂给模型 |
| 内容不理想 | 前端提供「重新生成」，可带上「请更简洁 / 更量化」等二次指令 |

---

## 6. 成本与体验建议

- 每条经历「美化」单独调用，避免一次把整份简历丢给模型导致输出失控。
- JD 解读结果**缓存**到 `jobs.parsed_requirements`，同一岗位不用重复解读。
- 所有调用写入 `ai_records` 表，方便看花了多少钱、结果是否正常。

---

## 7. 下一步（写代码时告诉我）

- 你们的 key 是**哪一家**（DeepSeek / OpenAI / Claude / 其他）？
- 我会据此把 `ai_client.py` 的调用示例、`requirements.txt` 里要装的 SDK、以及 `.env.example` 里该保留的变量，具体写清楚。
