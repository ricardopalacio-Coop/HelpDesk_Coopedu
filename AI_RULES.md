# 🤖 Project Guidelines & Architecture

## 1. Tech Stack
- **Frontend/Backend:** Node.js, TypeScript.
- **Scripts & Data:** Python.
- **Database:** MySQL.
- **Auth & Storage:** Supabase.
- **Infrastructure:** Docker (Local), Zeabur (Production).

## 2. Environment Rules (CRITICAL)
- **Local Database:** MySQL is running via Docker.
  - Host: `localhost`
  - Port: **3307** (Mapped to internal 3306).
  - User/Pass: Root/root (Check `.env` for confirmation).
- **Secrets:** NEVER output real API keys or passwords. Use `.env.example` keys or placeholders (e.g., `process.env.SUPABASE_KEY`).

## 3. Docker Workflow
- Use `docker compose` (with space), NOT `docker-compose`.
- To start DB: `docker compose up -d db`.
- To rebuild app: `docker compose build app`.
- Production uses `Dockerfile` compatible with Zeabur (Port 8080).

## 4. Coding Standards
- **Node/TS:** Prefer functional programming. Use `async/await`. Strict typing.
- **Python:** Use virtual environment (`venv`). Follow PEP8.
- **Supabase:**
  - Use the JS Client for Web.
  - Use the Python Client for automation scripts.
  - Never commit Storage images to git.

## 5. Deployment (Zeabur)
- The project runs in a Docker container on Zeabur.
- Ensure `Dockerfile` exposes port 8080 properly.
- Healthchecks are vital for Zeabur to keep the service alive.