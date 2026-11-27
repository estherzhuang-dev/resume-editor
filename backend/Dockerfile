FROM python:3.11-slim

# opencv 运行所需的系统库（RapidOCR 依赖）
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libgl1 libsm6 libxext6 libxrender1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./backend/
COPY prompts/ ./prompts/
COPY data/ ./data/
COPY frontend/ ./frontend/

WORKDIR /app/backend
ENV PYTHONUNBUFFERED=1

# 云平台会注入 PORT 环境变量，本地默认 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
