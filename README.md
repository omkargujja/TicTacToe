# Tic Tac Toe

Two-player tic tac toe over **WebSockets**, with a **React (Vite)** UI and **FastAPI** server.

## Local development

**Backend** (repo root):

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

**Frontend** (separate terminal):

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL (e.g. `http://localhost:5173`). The dev server proxies WebSocket traffic at `/game` to the API.

## Docker

```bash
docker build -t tictactoe .
docker run -p 10000:10000 -e PORT=10000 tictactoe
```

Then open `http://localhost:10000` (UI and API on the same host).

## Deploy (Render, Docker)

1. Create a **Web Service**, runtime **Docker**.
2. **Root directory:** leave **empty** (repo root).
3. **Dockerfile path:** `Dockerfile`.

Render sets `PORT` automatically; no extra env vars are required for this setup.

## Repo layout

| Path | Role |
|------|------|
| `main.py` | FastAPI app, WebSocket game logic, serves `frontend/dist` in production |
| `frontend/` | Vite + React client |
| `Dockerfile` | Builds the SPA, runs Uvicorn |
| `build.sh` | Native Render build (Python + npm) if you deploy without Docker |
