# AI 简历制作 / 修改网站 —「简历修改」模块

面向商科求职者的 AI 简历生成与修改工具：把零散的个人经历，自动整理、筛选、润色成匹配目标岗位的简历。

> 当前阶段：**编码前准备**（文档 + 目录结构）。业务代码后续再写。

## 一句话功能

- 没有简历 → 选岗位 / 传 JD → 填经历 → AI 生成一份完整简历
- 有简历草稿 → 上传 → AI 输出「优化方案 + 修改稿」

## 技术栈（已定）

| 层 | 选型 | 为什么选它 |
|---|---|---|
| 前端 | 原生 HTML / CSS / JS | 起步最简单，无需 node / webpack，双击可开 |
| 后端 | Python + FastAPI | 语法友好、教程多，自动生成 `/docs` API 调试页 |
| 数据库 | SQLite | 零安装、单文件、肉眼可见，后续可换 PostgreSQL |
| 文件存储 | 本地 `uploads/` | 存用户上传的简历文件 |
| AI | 通用 AI 层（provider 可换） | 详见 `docs/AI接入方案.md` |

## 目录结构

```
简历修改/
├── README.md                  ← 你在这里
├── .gitignore                 # 忽略数据库、上传文件、.env 等
├── docs/                      # 所有设计文档
│   ├── UI交互设计.md           # ★ 先看这个：页面 / 流程 / 交互
│   ├── 数据模型设计.md         # 数据库表结构
│   └── AI接入方案.md           # 怎么调 AI、提示词放哪
├── frontend/                  # 前端页面
│   ├── index.html             # 占位首页
│   ├── css/  js/  assets/     # 样式 / 脚本 / 静态资源（暂空）
├── backend/                   # 后端
│   ├── app/                   # FastAPI 代码（暂空）
│   ├── requirements.txt       # Python 依赖清单
│   └── .env.example           # 配置模板（复制成 .env 填 key）
├── prompts/                   # AI 提示词模板
├── data/                      # 源数据（手工维护，提交 git）
│   └── 岗位库/                 # 岗位 Excel / CSV（分类 + 岗位 + 基础 JD）
├── database/                  # SQLite 数据文件（自动生成，不提交）
└── uploads/                   # 用户上传的简历（不提交）
```

## 新手怎么开始（下一步）

1. **先读** `docs/UI交互设计.md` —— 这是核心文档，明白整个产品长什么样。
2. 再读 `docs/数据模型设计.md`（表怎么建）和 `docs/AI接入方案.md`（AI 怎么接）。
3. 装 Python（3.10+），执行 `pip install -r backend/requirements.txt`。
4. 复制 `backend/.env.example` 为 `backend/.env`，填入你们的 AI key。
5. 之后按 UI 文档逐页开发：先跑通「从零生成简历」这条主流程。

## 给队友的分工建议

| 角色 | 负责 | 主要产出 |
|---|---|---|
| 后端 | 数据库建表 + API 接口 + AI 调用 | `backend/app/`、`docs/数据模型设计.md` |
| 前端 | 页面 + 交互 | `frontend/`、按 `docs/UI交互设计.md` 实现 |
| AI/提示词 | 6 个 AI 功能的提示词打磨 | `prompts/` |

## 关键约定

- **绝不提交** `.env`（含真实 key）、`database/*.db`、`uploads/*`，它们已被 `.gitignore` 忽略。
- AI 提示词统一放 `prompts/`，不要散落在代码里，方便团队一起改词。
- 本次只做「准备」，不写业务代码；等文档确认无误后再开工。
