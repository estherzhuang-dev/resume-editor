# 部署 / 分享（让异地朋友也能访问）

本地跑在 `http://localhost:8000`，只有同一 WiFi 能访问。想让异地朋友也能用，有两条路。

---

## 方式一：国内内网穿透（natapp，最快，适合试用）

natapp 把你本地的 `8000` 端口映射成一个公网网址（`xxx.natappfree.cc`），国内访问快、免费、几分钟搞定。

### 步骤

1. 注册 **https://natapp.cn**（手机号）
2. 登录 →「我的隧道」→ 购买一个**免费隧道**，本地端口填 `8000`、协议选 `web`
3. 复制你的 **authtoken**
4. 从 natapp 官网「下载」页下载 `natapp.exe`，放到 `backend/` 目录
5. 双击 `backend/start_natapp.bat`，粘贴 authtoken，回车
6. 终端会显示一个 `http://xxxx.natappfree.cc` 网址 —— **把这个网址发给朋友**即可

### 注意

- 免费隧道带宽有限、**网址每次重启可能变**（重连后要重发新网址）
- 你电脑要保持开机、`uvicorn` 服务保持运行
- 朋友用的是**你本机的 DeepSeek key**（费用算你的），试用没问题

---

## 方式二：云部署（Render，永久固定网址）

把项目部署到 Render，得到固定网址，随时随地访问（适合长期/正式用）。

### 前置：代码已在 GitHub

本项目已经有一个 GitHub 仓库（`git remote -v` 可查）。注意 `.gitignore` 已排除 `.env`、`database/`、`uploads/`，所以 **key 和数据不会被推上去**，可以放心 push。

### 步骤

1. 确保最新代码已推送：`git push origin main`
2. 注册 **https://render.com**（可用 GitHub 登录）
3. Render 控制台 → New → **Blueprint** → 选择你的 GitHub 仓库（仓库里已有 `render.yaml`）
4. 在 Render 的 Environment 里配置这几个变量：
   - `OPENAI_API_KEY`（你的 DeepSeek key）
   - `OPENAI_BASE_URL=https://api.deepseek.com`
   - `AI_MODEL=deepseek-chat`
   - `SESSION_SECRET`（随便一串长随机字符）
   - `ADMIN_USERNAME=admin`、`ADMIN_PASSWORD`（自定义）
5. 部署完成后，得到 `https://xxx.onrender.com`

### 云部署的注意点

- 云上的 SQLite 是**临时磁盘**，重启会清空数据（试用够用；正式用需换 PostgreSQL）
- 图片 OCR（RapidOCR）在云上首次会下载模型，可能较慢
- 冷启动（免费版空闲后首次访问）可能要等几十秒

---

## 上线前安全收尾（务必做）

1. 改掉默认管理员密码（`ADMIN_PASSWORD`）
2. 改掉 `SESSION_SECRET`
3. 确认 `backend/.env` 没被提交到 git（`.gitignore` 已忽略，再 `git status` 确认一下）
