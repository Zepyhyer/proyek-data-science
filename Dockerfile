FROM node:20-slim AS frontend-build
WORKDIR /build
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm ci --no-audit --no-fund
COPY frontend ./frontend
COPY scripts/check_frontend.mjs ./scripts/check_frontend.mjs
RUN cd frontend && npm run check

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

COPY requirements.txt requirements-postgres.txt ./
RUN pip install --upgrade pip && pip install -r requirements-postgres.txt

COPY app.py ./
COPY backend ./backend
COPY model ./model
COPY data ./data
COPY seed ./seed
COPY static ./static
COPY templates ./templates
COPY --from=frontend-build /build/frontend/dist ./frontend/dist

RUN mkdir -p /app/instance/uploads

EXPOSE 8000
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}"]
