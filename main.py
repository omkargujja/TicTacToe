from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI()
players = []
board = [["", "", ""], ["", "", ""], ["", "", ""]]
turn = "X"


def reset_game():
    global board, turn
    board = [["", "", ""], ["", "", ""], ["", "", ""]]
    turn = "X"


def get_coords(pos: int):
    col = (pos - 1) % 3
    row = (pos - 1) // 3
    return row, col


def winner():
    for row in board:
        if row[0] == row[1] == row[2] != "":
            return True

    for i in range(3):
        if board[0][i] == board[1][i] == board[2][i] != "":
            return True

    if board[0][0] == board[1][1] == board[2][2] != "":
        return True

    if board[0][2] == board[1][1] == board[2][0] != "":
        return True

    return False


def board_full():
    return all(board[r][c] for r in range(3) for c in range(3))


@app.websocket("/")
async def init(websocket: WebSocket):
    global turn
    await websocket.accept()

    try:
        while True:
            msg = await websocket.receive_json()

            if msg["type"] == "join":
                if len(players) >= 2:
                    await websocket.send_json(
                        {"type": "error", "msg": "Game is full (2 players max)."}
                    )
                    continue

                players.append(
                    {
                        "ws": websocket,
                        "name": msg["name"],
                        "symbol": "X" if len(players) == 0 else "O",
                    }
                )

                payload = [{"name": p["name"]} for p in players]

                for p in players[:]:
                    await p["ws"].send_json(
                        {"type": "players_update", "players": payload}
                    )

            if msg["type"] == "move":
                if len(players) < 2:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "msg": "Waiting for a second player before moves.",
                        }
                    )
                    continue

                if msg["symbol"] != turn:
                    await websocket.send_json(
                        {"type": "error", "msg": "Not your turn now!"}
                    )
                    continue

                pos = msg["pos"]
                if not isinstance(pos, int) or not (1 <= pos <= 9):
                    await websocket.send_json(
                        {
                            "type": "error",
                            "msg": "Invalid position (use integer 1–9).",
                        }
                    )
                    continue

                row, col = get_coords(pos)
                if board[row][col] != "":
                    await websocket.send_json(
                        {"type": "error", "msg": "Wrong position!"}
                    )
                    continue

                board[row][col] = msg["symbol"]

                if winner():
                    winner_name = (
                        players[0]["name"]
                        if players[0]["symbol"] == turn
                        else players[1]["name"]
                    )
                    for p in players[:]:
                        await p["ws"].send_json(
                            {
                                "type": "game_over",
                                "msg": f"Player {winner_name} is Winner!",
                                "board": board,
                                "winner": winner_name,
                            }
                        )
                    reset_game()
                    for p in players[:]:
                        await p["ws"].send_json(
                            {
                                "type": "board_update",
                                "board": board,
                                "next_turn": turn,
                            }
                        )
                    continue

                if board_full():
                    for p in players[:]:
                        await p["ws"].send_json(
                            {
                                "type": "game_over",
                                "msg": "It's a draw!",
                                "board": board,
                                "winner": None,
                            }
                        )
                    reset_game()
                    for p in players[:]:
                        await p["ws"].send_json(
                            {
                                "type": "board_update",
                                "board": board,
                                "next_turn": turn,
                            }
                        )
                    continue

                turn = "X" if turn == "O" else "O"
                for p in players[:]:
                    await p["ws"].send_json(
                        {"board": board, "next_turn": turn}
                    )

    except WebSocketDisconnect:
        players[:] = [p for p in players if p["ws"] != websocket]
        if len(players) < 2:
            reset_game()
        payload = [{"name": p["name"]} for p in players]
        for p in players[:]:
            await p["ws"].send_json(
                {"type": "players_update", "players": payload}
            )


_DIST = Path(__file__).resolve().parent / "frontend" / "dist"
_assets_dir = _DIST / "assets"
_index_file = _DIST / "index.html"

if _DIST.is_dir() and _index_file.is_file():
    if _assets_dir.is_dir():
        app.mount(
            "/assets",
            StaticFiles(directory=str(_assets_dir)),
            name="assets",
        )

    @app.get("/")
    async def _serve_spa():
        return FileResponse(_index_file)

    _vite = _DIST / "vite.svg"
    if _vite.is_file():

        @app.get("/vite.svg")
        async def _serve_vite_icon():
            return FileResponse(_vite)
