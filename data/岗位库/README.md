# 岗位库源数据（data/岗位库）

存放「JD 拆解」功能的知识库源数据。原始文件：`MIS2011_Data_Book(1).xlsx`（英文，5 个 Sheet）。

> 已整理：Excel → `csv/` 目录下 5 个 UTF-8 CSV（一行一记录），后端可直接导入，无需解析 Excel。

## 这套数据是干嘛的

它不是简单的「岗位列表」，而是**功能① 拆 JD 的完整知识库**，解决三件事：

1. **JD → 岗位**：根据 JD 里的信号词（`jd_signals` + 消歧规则），把一段招聘 JD 匹配到 49 个预设岗位之一。
2. **岗位 → 需求画像**：每个岗位对应一套「行为 + 技能」要求（含 1/2/3 等级），用于输出「招聘方需求」（硬性 / 软性 / 加分）。
3. **大白话经历 → 结构化**：93 类经历分类 + 14 条归类规则，把用户零散经历归好类（为功能②③打底）。

## 5 个 Sheet 数据字典

### 01_Job_Library —— 49 个岗位（核心表）

| 列 | 含义 |
|---|---|
| job_id | 岗位编号，如 `FIN-IB-01`（前缀 = 领域） |
| role_title | 岗位英文名 |
| domain | 领域：Finance / Accounting / Marketing / Consulting & Advisory / Cross-Functional Business / Public Sector & Social Impact |
| function_family | 职能族，如 Investment Banking / M&A |
| engagement_levels | 实习形式（暑期 / 日常 / 远程…） |
| key_behaviours_top3 | 最看重的 3 项行为（文字） |
| key_skills_top3 | 最看重的 3 项技能（文字） |
| behaviour_profile | 行为画像，如 `B01=3;B02=3;…`（引用 02 表） |
| tech_profile | 技能画像，如 `T01=3;T02=2;…`（引用 02 表） |
| jd_signals | 该岗位 JD 里常见的关键词（用于 JD 匹配） |
| core_deliverables | 该岗位典型产出（如 pitch book、working paper） |
| entry_difficulty | 准入门槛 1–5 |
| competition | 竞争激烈度 1–5 |
| conversion | 转正 / 求职转化难度（文字） |

### 02_Scoring_Standards —— 等级打分标准（49 条）

`B01–B16`（16 项行为）+ `T01–T33`（33 项技能/工具/方法）。每条给 level 1/2/3 的定义 + 怎么证明。

| 列 | 含义 |
|---|---|
| id | `Bxx`（行为）或 `Txx`（技能） |
| type | behavioural / software / method / language |
| name | 名称，如 Attention to Detail & Accuracy |
| level_1_baseline / level_2_important / level_3_critical | 三个等级的定义 |
| how_to_prove | 简历里怎么证明（提示词用） |

### 03_Experience_Taxonomy —— 经历分类（93 类）

`A` 教育 → `N` 背景说明，共 93 种经历类型。含「算 / 不算」「放简历哪个板块」「AI 追问什么」等。

| 列 | 含义 |
|---|---|
| category_id / level_1 / level_2 | 分类编号 + 两级分类名 |
| examples | 举例 |
| what_counts / what_does_not_count | 什么算、什么不算 |
| resume_section_A_no_internship / resume_section_B_with_internship | 有/无实习时放在简历哪个板块 |
| ai_ask / ai_evidence / ai_metric | AI 追问点 / 要什么证据 / 要什么量化指标 |
| priority | 重要度（High / Medium / Low） |
| typical_entries | 典型条数 |

### 04_Classification_Rules —— 归类规则（14 条）

两类经历分不清时（如实习 vs 项目、竞赛 vs 奖项）怎么判。

| 列 | 含义 |
|---|---|
| rule_id | 规则编号 R01–R14 |
| situation / decision | 什么情况 / 怎么判 |
| example | 例子 |
| why_it_matters | 为什么重要 |

### 05_Keyword_Rules —— JD 关键词消歧（34 条）

JD 里「一个词对应多个岗位」时怎么消歧（如 `due diligence` → 金融尽调还是咨询尽调）。

| 列 | 含义 |
|---|---|
| keyword_id / phrase_in_jd | 关键词编号 + JD 里的短语 |
| mapped_job_ids | 可能匹配到的岗位 |
| match_weight | 权重 0–3（3 = 强信号，0 = 忽略） |
| disambiguation_rule | 消歧规则 |

## 怎么对接「拆 JD」功能

功能① 的流水线可以这样串（对应 `docs/UI交互设计.md` §6.1 的 `jd_parse`）：

```
用户传 JD
  → 用 05 表（关键词消歧）在 JD 里找信号词
  → 用 01 表 jd_signals 匹配到最像的岗位
  → 读该岗位 behaviour_profile / tech_profile，套 02 表解释等级
  → 输出「招聘方需求」卡片：硬性(等级3技能) / 软性(行为) / 加分(竞争度+稀有项)
```

`prompts/jd_parse.md` 写提示词时，直接把这些表作为「岗位知识」注入即可。

## 与现有岗位分类的关系（需注意）

这套数据有 **6 个领域**：Finance、Accounting、Marketing、Consulting & Advisory、Cross-Functional Business、Public Sector & Social Impact。

而 UI 文档工作台右栏目前是「会计 / 金融 / 市场营销 / 其他」。建议把「其他」展开为：咨询 / 跨职能 / 公共部门，或后续对齐。**这是待确认的设计点。**

## 对数据模型的影响（需补表）

现有 `jobs` 表（title + base_jd）装不下这套数据的丰富度。后续要新增：

- `jobs` 扩展：domain / function_family / behaviour_profile / tech_profile / jd_signals / entry_difficulty / competition 等列
- 新表 `behaviours`（B01–B16）、`skills`（T01–T33）、`experience_types`（93 类）、`jd_keywords`（34 条消歧）

需要时我可以据此更新 `docs/数据模型设计.md`。

## 文件清单

| 文件 | 说明 |
|---|---|
| `MIS2011_Data_Book(1).xlsx` | 原始 Excel（只读参考，勿手改后冲突） |
| `csv/01_Job_Library.csv` | 49 个岗位 |
| `csv/02_Scoring_Standards.csv` | 49 条打分标准 |
| `csv/03_Experience_Taxonomy.csv` | 93 类经历 |
| `csv/04_Classification_Rules.csv` | 14 条归类规则 |
| `csv/05_Keyword_Rules.csv` | 34 条关键词消歧 |
