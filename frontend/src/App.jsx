import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const emptyBoard = () => [
  ['', '', ''],
  ['', '', ''],
  ['', '', ''],
]

const wsUrl = () => {
  const base = import.meta.env.VITE_WS_URL
  if (base) return base
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  // Vite dev proxy uses /game → backend "/". Production serves WS on same host "/".
  if (import.meta.env.DEV) {
    return `${proto}//${window.location.host}/game`
  }
  return `${proto}//${window.location.host}/`
}

export default function App() {
  const wsRef = useRef(null)
  const errorTimerRef = useRef(null)
  const endModalOpenRef = useRef(false)
  const pendingBoardRef = useRef(null)
  const [connected, setConnected] = useState(false)
  const [name, setName] = useState('')
  const [players, setPlayers] = useState([])
  const [board, setBoard] = useState(emptyBoard)
  const [nextTurn, setNextTurn] = useState('X')
  const [mySymbol, setMySymbol] = useState(null)
  const [error, setError] = useState('')
  const [endModalOpen, setEndModalOpen] = useState(false)
  const [endModalMessage, setEndModalMessage] = useState('')

  const showError = useCallback((msg) => {
    setError(msg)
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current)
    errorTimerRef.current = setTimeout(() => setError(''), 4000)
  }, [])

  const joined = useMemo(
    () => name.trim() !== '' && players.some((p) => p.name === name.trim()),
    [players, name],
  )

  const applyBoardUpdate = useCallback((nextBoard, turn) => {
    if (Array.isArray(nextBoard)) setBoard(nextBoard)
    if (turn) setNextTurn(turn)
  }, [])

  const dismissEndModal = useCallback(() => {
    endModalOpenRef.current = false
    setEndModalOpen(false)
    setEndModalMessage('')
    const pending = pendingBoardRef.current
    pendingBoardRef.current = null
    if (pending) {
      applyBoardUpdate(pending.board, pending.nextTurn)
    }
  }, [applyBoardUpdate])

  useEffect(() => {
    if (!name.trim() || !players.length) {
      setMySymbol(null)
      return
    }
    const idx = players.findIndex((p) => p.name === name.trim())
    if (idx === 0) setMySymbol('X')
    else if (idx === 1) setMySymbol('O')
    else setMySymbol(null)
  }, [players, name])

  useEffect(() => {
    const url = wsUrl()
    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => setConnected(true)
    ws.onclose = () => {
      setConnected(false)
      setPlayers([])
      setBoard(emptyBoard())
      setNextTurn('X')
      endModalOpenRef.current = false
      pendingBoardRef.current = null
      setEndModalOpen(false)
      setEndModalMessage('')
    }
    ws.onerror = () => showError('Connection error')
    ws.onmessage = (raw) => {
      let data
      try {
        data = JSON.parse(raw.data)
      } catch {
        return
      }

      if (data.type === 'players_update') {
        setPlayers(data.players ?? [])
        return
      }

      if (data.type === 'error') {
        showError(data.msg ?? 'Error')
        return
      }

      if (data.type === 'game_over') {
        endModalOpenRef.current = true
        setEndModalMessage(data.msg ?? 'Game over')
        setEndModalOpen(true)
        if (Array.isArray(data.board)) setBoard(data.board)
        return
      }

      if (data.type === 'board_update') {
        if (endModalOpenRef.current) {
          pendingBoardRef.current = {
            board: data.board,
            nextTurn: data.next_turn,
          }
        } else {
          applyBoardUpdate(data.board, data.next_turn)
        }
        return
      }

      if (data.board && data.next_turn) {
        if (endModalOpenRef.current) {
          pendingBoardRef.current = {
            board: data.board,
            nextTurn: data.next_turn,
          }
        } else {
          applyBoardUpdate(data.board, data.next_turn)
        }
      }
    }

    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current)
      ws.onmessage = null
      ws.close()
      wsRef.current = null
    }
  }, [showError, applyBoardUpdate])

  const send = useCallback((payload) => {
    const ws = wsRef.current
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload))
  }, [])

  const onJoin = useCallback(() => {
    const n = name.trim()
    if (!n) {
      showError('Enter a name')
      return
    }
    send({ type: 'join', name: n })
  }, [name, send, showError])

  const onCellClick = useCallback(
    (row, col) => {
      if (!joined || mySymbol == null || players.length < 2) return
      if (nextTurn !== mySymbol) return
      if (board[row][col]) return
      const pos = row * 3 + col + 1
      send({ type: 'move', pos, symbol: mySymbol })
    },
    [joined, mySymbol, players.length, nextTurn, board, send],
  )

  const canMove = useMemo(
    () =>
      !endModalOpen &&
      joined &&
      mySymbol != null &&
      players.length >= 2 &&
      nextTurn === mySymbol,
    [endModalOpen, joined, mySymbol, players.length, nextTurn],
  )

  const cells = useMemo(
    () =>
      [0, 1, 2].flatMap((row) =>
        [0, 1, 2].map((col) => ({
          row,
          col,
          mark: board[row][col],
        })),
      ),
    [board],
  )

  return (
    <div className="app">
      <header className="header">
        <h1>Tic Tac Toe</h1>
        <p className="sub">
          {connected ? (
            <span className="dot ok">Live</span>
          ) : (
            <span className="dot">Offline</span>
          )}
          {/* <span className="hint"> Run backend: </span>
          <code>uvicorn main:app --reload</code> */}
        </p>
      </header>

      {error ? <div className="banner error">{error}</div> : null}

      {endModalOpen ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-game-title"
        >
          <div className="modal-card">
            <h2 id="end-game-title" className="modal-title">
              Round over
            </h2>
            <p className="modal-message">{endModalMessage}</p>
            <button
              type="button"
              className="btn primary modal-btn"
              onClick={dismissEndModal}
              autoFocus
            >
              Play again
            </button>
          </div>
        </div>
      ) : null}

      <section className="panel">
        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={joined}
            placeholder="Player name"
            maxLength={24}
          />
        </label>
        <button
          type="button"
          className="btn primary"
          onClick={onJoin}
          disabled={!connected || joined}
        >
          {joined ? 'Joined' : 'Join game'}
        </button>
      </section>

      {joined && mySymbol != null ? (
        <p className="you">
          You are <strong>{mySymbol}</strong>
          {players.length < 2 ? (
            <span className="wait"> — waiting for second player…</span>
          ) : null}
        </p>
      ) : null}

      {players.length > 0 ? (
        <ul className="players">
          {players.map((p, i) => (
            <li key={i}>
              <span className="badge">{p.name === name.trim() ? 'You' : ''}</span>
              {p.name}
            </li>
          ))}
        </ul>
      ) : null}

      {players.length >= 2 ? (
        <p className="turn">
          Turn: <strong>{nextTurn}</strong>
          {canMove ? <span className="go"> — your move</span> : null}
        </p>
      ) : null}

      <div className="grid" aria-label="Board">
        {cells.map(({ row, col, mark }) => (
          <button
            key={`${row}-${col}`}
            type="button"
            className={`cell ${mark ? `mark-${mark}` : ''}`}
            onClick={() => onCellClick(row, col)}
            disabled={!canMove || Boolean(mark)}
          >
            {mark}
          </button>
        ))}
      </div>
    </div>
  )
}
