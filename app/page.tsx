'use client'

import React, { useState, useRef, useCallback, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { IoGameController } from 'react-icons/io5'
import { FiCopy, FiCheck, FiChevronDown, FiChevronRight, FiCode, FiFile, FiServer, FiMonitor, FiBookOpen, FiFolder, FiAlertCircle, FiTerminal, FiZap, FiLoader } from 'react-icons/fi'

// ------- Constants -------

const AGENT_ID = '6998875f044581b388fa2df8'

// ------- Interfaces -------

interface GeneratedFile {
  file_path: string
  language: string
  content: string
  description: string
}

// ------- Specification Data -------

const SPEC_SECTIONS = [
  {
    title: 'Backend Stack',
    icon: FiServer,
    items: [
      'Node.js + Express server with WebSocket support',
      'Game engine module (gameEngine.js) with flood-fill territory capture',
      'Anti-cheat validation with max speed limits',
      'GPS-to-tile coordinate conversion',
      'Server-authoritative tick loop (20 TPS)',
      'In-memory game state management',
    ],
  },
  {
    title: 'Frontend Stack',
    icon: FiMonitor,
    items: [
      'React + Vite application',
      'HTML5 Canvas rendering engine',
      'Smooth GPS interpolation for fluid movement',
      'Minimap overlay for strategic overview',
      'Real-time WebSocket client',
    ],
  },
  {
    title: 'Game Rules',
    icon: FiBookOpen,
    items: [
      'Players move physically using GPS to claim tiles',
      'Trails are left when moving outside owned territory',
      'Closing a trail back to territory triggers flood-fill capture',
      'Crossing opponent trails eliminates them (respawn mechanic)',
      'Shared grid with real-time multiplayer state sync',
    ],
  },
  {
    title: 'Project Structure',
    icon: FiFolder,
    items: [
      '/backend/server.js -- Express + WebSocket server',
      '/backend/gameEngine.js -- Core game logic',
      '/frontend/src/App.jsx -- Main React component',
      '/frontend/src/gameRenderer.js -- Canvas renderer',
      '/frontend/src/main.jsx -- Vite entry point',
      '/backend/package.json & /frontend/package.json',
      '/README.md -- Setup & deployment guide',
    ],
  },
]

// ------- Sample Data -------

const SAMPLE_FILES: GeneratedFile[] = [
  {
    file_path: '/backend/server.js',
    language: 'javascript',
    content: `const express = require('express');\nconst http = require('http');\nconst WebSocket = require('ws');\nconst { GameEngine } = require('./gameEngine');\n\nconst app = express();\nconst server = http.createServer(app);\nconst wss = new WebSocket.Server({ server });\n\nconst engine = new GameEngine();\n\nwss.on('connection', (ws) => {\n  const playerId = engine.addPlayer();\n  console.log('Player connected:', playerId);\n\n  ws.send(JSON.stringify({\n    type: 'init',\n    playerId,\n    state: engine.getState()\n  }));\n\n  ws.on('message', (data) => {\n    const msg = JSON.parse(data);\n    if (msg.type === 'gps_update') {\n      engine.updatePlayerPosition(playerId, msg.lat, msg.lng);\n    }\n  });\n\n  ws.on('close', () => {\n    engine.removePlayer(playerId);\n    console.log('Player disconnected:', playerId);\n  });\n});\n\n// Broadcast state at 20 TPS\nsetInterval(() => {\n  engine.tick();\n  const state = JSON.stringify({\n    type: 'state_update',\n    state: engine.getState()\n  });\n  wss.clients.forEach(client => {\n    if (client.readyState === WebSocket.OPEN) {\n      client.send(state);\n    }\n  });\n}, 50);\n\nconst PORT = process.env.PORT || 3000;\nserver.listen(PORT, () => {\n  console.log('TerritoryRun server running on port ' + PORT);\n});`,
    description: 'Express + WebSocket server with game engine integration and 20 TPS broadcast loop',
  },
  {
    file_path: '/backend/gameEngine.js',
    language: 'javascript',
    content: `const { v4: uuidv4 } = require('uuid');\n\nconst GRID_SIZE = 100;\nconst MAX_SPEED = 0.001; // degrees per tick\n\nclass GameEngine {\n  constructor() {\n    this.players = new Map();\n    this.grid = Array.from({ length: GRID_SIZE }, () =>\n      new Array(GRID_SIZE).fill(null)\n    );\n    this.tickCount = 0;\n  }\n\n  addPlayer() {\n    const id = uuidv4().slice(0, 8);\n    this.players.set(id, {\n      x: Math.floor(GRID_SIZE / 2),\n      y: Math.floor(GRID_SIZE / 2),\n      trail: [],\n      territory: [],\n      alive: true,\n      lastPos: null\n    });\n    return id;\n  }\n\n  removePlayer(id) {\n    this.players.delete(id);\n  }\n\n  gpsToTile(lat, lng) {\n    const x = Math.floor(((lat + 90) / 180) * GRID_SIZE) % GRID_SIZE;\n    const y = Math.floor(((lng + 180) / 360) * GRID_SIZE) % GRID_SIZE;\n    return { x: Math.abs(x), y: Math.abs(y) };\n  }\n\n  validateMove(player, newTile) {\n    if (!player.lastPos) return true;\n    const dx = Math.abs(newTile.x - player.lastPos.x);\n    const dy = Math.abs(newTile.y - player.lastPos.y);\n    return (dx + dy) <= 3; // max 3 tiles per update\n  }\n\n  updatePlayerPosition(id, lat, lng) {\n    const player = this.players.get(id);\n    if (!player || !player.alive) return;\n\n    const tile = this.gpsToTile(lat, lng);\n    if (!this.validateMove(player, tile)) return;\n\n    player.x = tile.x;\n    player.y = tile.y;\n    player.lastPos = tile;\n\n    const isOwnTerritory = this.grid[tile.x][tile.y] === id;\n\n    if (!isOwnTerritory) {\n      player.trail.push({ ...tile });\n      this.checkEliminations(id, tile);\n    }\n\n    if (isOwnTerritory && player.trail.length > 0) {\n      this.captureTerritory(id, player);\n    }\n  }\n\n  captureTerritory(id, player) {\n    // Mark trail as territory\n    for (const t of player.trail) {\n      this.grid[t.x][t.y] = id;\n    }\n    // Flood fill enclosed area\n    this.floodFill(id);\n    player.trail = [];\n  }\n\n  floodFill(id) {\n    // Simplified flood-fill implementation\n    const visited = Array.from({ length: GRID_SIZE }, () =>\n      new Array(GRID_SIZE).fill(false)\n    );\n    // Mark edges as not owned\n    const queue = [];\n    for (let i = 0; i < GRID_SIZE; i++) {\n      if (this.grid[0][i] !== id) queue.push([0, i]);\n      if (this.grid[GRID_SIZE-1][i] !== id) queue.push([GRID_SIZE-1, i]);\n      if (this.grid[i][0] !== id) queue.push([i, 0]);\n      if (this.grid[i][GRID_SIZE-1] !== id) queue.push([i, GRID_SIZE-1]);\n    }\n    // BFS from edges\n    while (queue.length > 0) {\n      const [x, y] = queue.shift();\n      if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) continue;\n      if (visited[x][y] || this.grid[x][y] === id) continue;\n      visited[x][y] = true;\n      queue.push([x+1,y],[x-1,y],[x,y+1],[x,y-1]);\n    }\n    // Fill unvisited non-owned cells\n    for (let x = 0; x < GRID_SIZE; x++) {\n      for (let y = 0; y < GRID_SIZE; y++) {\n        if (!visited[x][y] && this.grid[x][y] !== id) {\n          this.grid[x][y] = id;\n        }\n      }\n    }\n  }\n\n  checkEliminations(moverId, tile) {\n    for (const [pid, p] of this.players) {\n      if (pid === moverId) continue;\n      const hitTrail = p.trail.find(t => t.x === tile.x && t.y === tile.y);\n      if (hitTrail) {\n        p.alive = false;\n        p.trail = [];\n        setTimeout(() => { p.alive = true; }, 3000);\n      }\n    }\n  }\n\n  tick() {\n    this.tickCount++;\n  }\n\n  getState() {\n    const players = {};\n    for (const [id, p] of this.players) {\n      players[id] = {\n        x: p.x, y: p.y,\n        trail: p.trail,\n        alive: p.alive\n      };\n    }\n    return { grid: this.grid, players, tick: this.tickCount };\n  }\n}\n\nmodule.exports = { GameEngine };`,
    description: 'Core game logic with flood-fill territory capture, GPS-to-tile conversion, and anti-cheat',
  },
  {
    file_path: '/frontend/src/App.jsx',
    language: 'jsx',
    content: `import React, { useEffect, useRef, useState } from 'react';\nimport { GameRenderer } from './gameRenderer';\nimport './App.css';\n\nfunction App() {\n  const canvasRef = useRef(null);\n  const minimapRef = useRef(null);\n  const [connected, setConnected] = useState(false);\n  const [playerId, setPlayerId] = useState(null);\n  const rendererRef = useRef(null);\n\n  useEffect(() => {\n    const ws = new WebSocket(\n      (window.location.protocol === 'https:' ? 'wss://' : 'ws://') +\n      window.location.host\n    );\n\n    ws.onopen = () => setConnected(true);\n    ws.onclose = () => setConnected(false);\n\n    ws.onmessage = (e) => {\n      const msg = JSON.parse(e.data);\n      if (msg.type === 'init') {\n        setPlayerId(msg.playerId);\n        rendererRef.current = new GameRenderer(\n          canvasRef.current,\n          minimapRef.current,\n          msg.playerId\n        );\n        rendererRef.current.render(msg.state);\n      }\n      if (msg.type === 'state_update' && rendererRef.current) {\n        rendererRef.current.render(msg.state);\n      }\n    };\n\n    // GPS tracking\n    let watchId;\n    if (navigator.geolocation) {\n      watchId = navigator.geolocation.watchPosition(\n        (pos) => {\n          if (ws.readyState === WebSocket.OPEN) {\n            ws.send(JSON.stringify({\n              type: 'gps_update',\n              lat: pos.coords.latitude,\n              lng: pos.coords.longitude\n            }));\n          }\n        },\n        (err) => console.error('GPS error:', err),\n        { enableHighAccuracy: true, maximumAge: 0 }\n      );\n    }\n\n    return () => {\n      ws.close();\n      if (watchId) navigator.geolocation.clearWatch(watchId);\n    };\n  }, []);\n\n  return (\n    <div className="app">\n      <header className="hud">\n        <h1>TerritoryRun</h1>\n        <span className={connected ? 'status-on' : 'status-off'}>\n          {connected ? 'CONNECTED' : 'OFFLINE'}\n        </span>\n        {playerId && <span className="player-id">ID: {playerId}</span>}\n      </header>\n      <div className="game-container">\n        <canvas ref={canvasRef} width={800} height={600} className="main-canvas" />\n        <canvas ref={minimapRef} width={150} height={150} className="minimap" />\n      </div>\n    </div>\n  );\n}\n\nexport default App;`,
    description: 'Main React component with WebSocket connection, GPS tracking, and canvas rendering',
  },
]

const SAMPLE_SUMMARY =
  'Generated the complete TerritoryRun project with 7 files: a Node.js backend with Express, WebSocket, and a game engine featuring flood-fill territory capture, GPS-to-tile conversion, and anti-cheat validation; a React + Vite frontend with Canvas rendering, GPS interpolation, and minimap; plus package.json files and a deployment README.'

// ------- Markdown Renderer -------

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-foreground">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm text-muted-foreground">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm text-muted-foreground">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm text-muted-foreground">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ------- Error Boundary -------

class InlineErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ------- Sub-Components -------

function SpecSection({
  section,
}: {
  section: { title: string; icon: React.ComponentType<{ className?: string }>; items: string[] }
}) {
  const [open, setOpen] = useState(false)
  const Icon = section.icon

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex items-center gap-2 w-full p-2.5 rounded hover:bg-muted/50 transition-colors text-left group">
        <Icon className="w-4 h-4 text-primary flex-shrink-0" />
        <span className="text-sm font-medium tracking-wide flex-1">{section.title}</span>
        {open ? (
          <FiChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
        ) : (
          <FiChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
        )}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="pl-8 pr-2 pb-2 space-y-1.5">
          {section.items.map((item, idx) => (
            <li key={idx} className="text-xs text-muted-foreground leading-relaxed flex items-start gap-1.5">
              <span className="text-primary mt-0.5 flex-shrink-0">-</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}

function FileCard({
  file,
  index,
  onCopy,
  copiedIndex,
}: {
  file: GeneratedFile
  index: number
  onCopy: (content: string, index: number) => void
  copiedIndex: number | null
}) {
  const [open, setOpen] = useState(index === 0)
  const lines = file?.content?.split('\n') ?? []

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="border border-border/60 rounded bg-card/80 backdrop-blur-[12px] shadow-[0_0_12px_rgba(0,255,255,0.08)] hover:shadow-[0_0_18px_rgba(0,255,255,0.15)] transition-all duration-300">
        <div className="flex items-center gap-2 p-3">
          <CollapsibleTrigger className="flex items-center gap-2 flex-1 text-left min-w-0">
            {open ? (
              <FiChevronDown className="w-3.5 h-3.5 text-primary flex-shrink-0" />
            ) : (
              <FiChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            )}
            <FiFile className="w-3.5 h-3.5 text-primary flex-shrink-0" />
            <span className="text-sm font-mono font-medium tracking-wide truncate">{file?.file_path ?? 'unknown'}</span>
          </CollapsibleTrigger>
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-mono border-border/60 text-muted-foreground flex-shrink-0">
            {file?.language ?? 'text'}
          </Badge>
          <button
            onClick={() => onCopy(file?.content ?? '', index)}
            className="p-1.5 rounded hover:bg-muted/60 transition-colors text-muted-foreground hover:text-primary flex-shrink-0"
            aria-label={`Copy ${file?.file_path ?? 'file'}`}
          >
            {copiedIndex === index ? (
              <FiCheck className="w-3.5 h-3.5 text-green-400" />
            ) : (
              <FiCopy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        {file?.description && (
          <p className="px-3 pb-2 text-[11px] text-muted-foreground">{file.description}</p>
        )}
        <CollapsibleContent>
          <div className="border-t border-border/40">
            <ScrollArea className="max-h-[400px]">
              <div className="bg-[hsl(260,30%,5%)] p-0 overflow-x-auto">
                <table className="w-full border-collapse">
                  <tbody>
                    {lines.map((line, lineIdx) => (
                      <tr key={lineIdx} className="hover:bg-muted/20">
                        <td className="text-right pr-3 pl-3 py-0 text-[11px] text-muted-foreground/50 select-none font-mono w-10 align-top leading-5">
                          {lineIdx + 1}
                        </td>
                        <td className="pr-4 py-0 text-[12px] font-mono text-foreground/90 whitespace-pre leading-5">
                          {line}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ScrollArea>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}

function AgentStatusBar({ isActive }: { isActive: boolean }) {
  return (
    <div className="border border-border/40 rounded bg-card/60 backdrop-blur-[12px] p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <div
          className={cn(
            'w-2 h-2 rounded-full flex-shrink-0',
            isActive ? 'bg-primary animate-pulse shadow-[0_0_6px_rgba(0,255,255,0.6)]' : 'bg-muted-foreground/40'
          )}
        />
        <FiTerminal className="w-3 h-3" />
        <span className="font-mono tracking-wide">Code Generation Agent</span>
        <span className="text-muted-foreground/60 ml-auto font-mono text-[10px]">{AGENT_ID.slice(0, 8)}...</span>
      </div>
      {isActive && (
        <p className="text-[10px] text-primary/80 mt-1.5 ml-4 font-mono tracking-wide">
          Processing request...
        </p>
      )}
    </div>
  )
}

// ------- Main Page -------

export default function Page() {
  const [customInstructions, setCustomInstructions] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [files, setFiles] = useState<GeneratedFile[]>([])
  const [summary, setSummary] = useState('')
  const [fileCount, setFileCount] = useState(0)
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [copiedAll, setCopiedAll] = useState(false)
  const [sampleData, setSampleData] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copiedAllTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Displayed data (real or sample)
  const displayFiles = sampleData && files.length === 0 ? SAMPLE_FILES : files
  const displaySummary = sampleData && !summary ? SAMPLE_SUMMARY : summary
  const displayFileCount = sampleData && fileCount === 0 ? SAMPLE_FILES.length : fileCount

  const handleCopyFile = useCallback((content: string, index: number) => {
    if (!content) return
    navigator.clipboard.writeText(content).then(() => {
      setCopiedIndex(index)
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => setCopiedIndex(null), 2000)
    })
  }, [])

  const handleCopyAll = useCallback(() => {
    const allContent = displayFiles
      .map((f) => `// ===== ${f?.file_path ?? 'unknown'} =====\n${f?.content ?? ''}`)
      .join('\n\n')
    if (!allContent) return
    navigator.clipboard.writeText(allContent).then(() => {
      setCopiedAll(true)
      if (copiedAllTimerRef.current) clearTimeout(copiedAllTimerRef.current)
      copiedAllTimerRef.current = setTimeout(() => setCopiedAll(false), 2000)
    })
  }, [displayFiles])

  const handleGenerate = useCallback(async () => {
    setLoading(true)
    setError(null)

    const baseMessage = `Generate the complete TerritoryRun GPS-based multiplayer territory capture game project. This is a real-time mobile game where players physically move using GPS to claim tiles on a shared grid. Include all files:

Backend (Node.js + Express):
- /backend/server.js: Express + WebSocket server with game engine integration, player session management, and a server-authoritative tick loop (20 TPS)
- /backend/gameEngine.js: Core game logic with flood-fill territory capture, trail tracking, GPS-to-tile coordinate conversion, anti-cheat validation (max speed limits), player elimination and respawn mechanics
- /backend/package.json: Dependencies (express, ws, uuid)

Frontend (React + Vite):
- /frontend/src/App.jsx: Main React component with WebSocket connection, GPS tracking via geolocation API, game state management
- /frontend/src/gameRenderer.js: HTML5 Canvas rendering engine with tile grid, player trails, territory coloring, smooth GPS interpolation, and minimap overlay
- /frontend/src/main.jsx: Vite entry point
- /frontend/package.json: Dependencies (react, react-dom, vite)

Documentation:
- /README.md: Setup instructions, architecture overview, and deployment guide

Game Rules:
- Players move physically using GPS to claim tiles
- Trails are left when moving outside owned territory
- Closing a trail back to territory triggers flood-fill capture
- Crossing opponent trails eliminates them (respawn mechanic)
- Shared grid with real-time multiplayer state sync

Generate clean, modular, fully working code with no placeholders.`

    const message = customInstructions.trim()
      ? `${baseMessage}\n\nAdditional custom instructions:\n${customInstructions.trim()}`
      : baseMessage

    try {
      const result = await callAIAgent(message, AGENT_ID)

      if (result?.success) {
        let data = result?.response?.result
        // If result is a string, try parsing it
        if (typeof data === 'string') {
          try {
            data = JSON.parse(data)
          } catch {
            // Not valid JSON, treat as text summary
            setSummary(data as string)
            setFiles([])
            setFileCount(0)
            setLoading(false)
            return
          }
        }

        const parsedFiles = Array.isArray(data?.generated_files) ? data.generated_files : []
        const parsedSummary = typeof data?.summary === 'string' ? data.summary : ''
        const parsedCount = typeof data?.file_count === 'number' ? data.file_count : parsedFiles.length

        setFiles(
          parsedFiles.map((f: Record<string, unknown>) => ({
            file_path: typeof f?.file_path === 'string' ? f.file_path : 'unknown',
            language: typeof f?.language === 'string' ? f.language : 'text',
            content: typeof f?.content === 'string' ? f.content : '',
            description: typeof f?.description === 'string' ? f.description : '',
          }))
        )
        setSummary(parsedSummary)
        setFileCount(parsedCount)
      } else {
        setError(result?.error ?? result?.response?.message ?? 'An error occurred while generating the project.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.')
    } finally {
      setLoading(false)
    }
  }, [customInstructions])

  // Cleanup timers
  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      if (copiedAllTimerRef.current) clearTimeout(copiedAllTimerRef.current)
    }
  }, [])

  return (
    <InlineErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-[hsl(260,35%,8%)] via-[hsl(280,30%,10%)] to-[hsl(240,25%,8%)] text-foreground">
        {/* Header */}
        <header className="border-b border-border/40 bg-card/40 backdrop-blur-[12px]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded bg-primary/10 border border-primary/30 shadow-[0_0_15px_rgba(0,255,255,0.2)]">
                <IoGameController className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-wide text-foreground font-sans" style={{ textShadow: '0 0 20px rgba(0,255,255,0.4), 0 0 40px rgba(0,255,255,0.2)' }}>
                  TerritoryRun Generator
                </h1>
                <p className="text-[11px] text-muted-foreground tracking-wide font-mono">
                  GPS-Based Multiplayer Territory Capture
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground font-mono tracking-wide hidden sm:inline">Sample Data</span>
              <Switch checked={sampleData} onCheckedChange={setSampleData} />
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Left Column - Specification & Input */}
            <div className="w-full lg:w-[30%] flex flex-col gap-4">
              {/* Specification Panel */}
              <div className="border border-border/40 rounded bg-card/60 backdrop-blur-[12px] overflow-hidden">
                <div className="px-3 py-2.5 border-b border-border/30 flex items-center gap-2">
                  <FiZap className="w-3.5 h-3.5 text-primary" />
                  <h2 className="text-sm font-semibold tracking-wide">Project Specification</h2>
                </div>
                <ScrollArea className="max-h-[380px]">
                  <div className="p-2 space-y-0.5">
                    {SPEC_SECTIONS.map((section, idx) => (
                      <SpecSection key={idx} section={section} />
                    ))}
                  </div>
                </ScrollArea>
              </div>

              {/* Custom Instructions */}
              <div className="border border-border/40 rounded bg-card/60 backdrop-blur-[12px] overflow-hidden">
                <div className="px-3 py-2.5 border-b border-border/30">
                  <h2 className="text-sm font-semibold tracking-wide flex items-center gap-2">
                    <FiCode className="w-3.5 h-3.5 text-primary" />
                    Custom Instructions
                  </h2>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Add modifications or extra features to the generated project.
                  </p>
                </div>
                <div className="p-3">
                  <textarea
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="Add custom instructions or modifications..."
                    className="w-full h-28 bg-input/60 border border-border/50 rounded p-3 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 resize-none focus:outline-none focus:border-primary/60 focus:shadow-[0_0_12px_rgba(0,255,255,0.15)] transition-all duration-300"
                  />
                </div>
              </div>

              {/* Generate Button */}
              <Button
                onClick={handleGenerate}
                disabled={loading}
                className={cn(
                  'w-full py-6 text-sm font-semibold tracking-wide font-mono transition-all duration-300',
                  loading
                    ? 'bg-primary/30 text-primary/80'
                    : 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_15px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)]'
                )}
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <FiLoader className="w-4 h-4 animate-spin" />
                    <span className="animate-pulse">Generating TerritoryRun...</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <FiZap className="w-4 h-4" />
                    Generate Project
                  </span>
                )}
              </Button>

              {/* Agent Status */}
              <AgentStatusBar isActive={loading} />
            </div>

            {/* Right Column - Output Panel */}
            <div className="w-full lg:w-[70%] flex flex-col gap-4">
              {/* Error State */}
              {error && (
                <div className="border border-destructive/40 rounded bg-destructive/10 backdrop-blur-[12px] p-4 flex items-start gap-3">
                  <FiAlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-destructive">Generation Failed</p>
                    <p className="text-xs text-muted-foreground mt-1 break-words">{error}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleGenerate}
                    disabled={loading}
                    className="text-xs border-destructive/40 text-destructive hover:bg-destructive/10 flex-shrink-0"
                  >
                    Retry
                  </Button>
                </div>
              )}

              {/* Summary */}
              {displaySummary && displayFiles.length > 0 && (
                <div className="border border-border/40 rounded bg-card/60 backdrop-blur-[12px] p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold tracking-wide flex items-center gap-2">
                      <FiZap className="w-3.5 h-3.5 text-primary" />
                      Generation Summary
                    </h3>
                    <Badge variant="outline" className="font-mono text-[10px] border-primary/40 text-primary">
                      {displayFileCount} file{displayFileCount !== 1 ? 's' : ''}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground">{renderMarkdown(displaySummary)}</div>
                </div>
              )}

              {/* File Output Header with Copy All */}
              {displayFiles.length > 0 && (
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold tracking-wide flex items-center gap-2">
                    <FiFile className="w-3.5 h-3.5 text-primary" />
                    Generated Files
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopyAll}
                    className="text-xs font-mono border-border/50 text-muted-foreground hover:text-primary hover:border-primary/50 gap-1.5"
                  >
                    {copiedAll ? (
                      <>
                        <FiCheck className="w-3 h-3 text-green-400" />
                        <span className="text-green-400">Copied!</span>
                      </>
                    ) : (
                      <>
                        <FiCopy className="w-3 h-3" />
                        Copy All
                      </>
                    )}
                  </Button>
                </div>
              )}

              {/* File Cards */}
              {displayFiles.length > 0 ? (
                <div className="space-y-3 pb-4">
                  {displayFiles.map((file, idx) => (
                    <FileCard
                      key={`${file?.file_path ?? 'file'}-${idx}`}
                      file={file}
                      index={idx}
                      onCopy={handleCopyFile}
                      copiedIndex={copiedIndex}
                    />
                  ))}
                </div>
              ) : (
                /* Empty State */
                !loading && (
                  <div className="flex-1 flex items-center justify-center border border-border/30 rounded bg-card/30 backdrop-blur-[12px] min-h-[400px]">
                    <div className="text-center p-8">
                      <div className="inline-flex p-4 rounded-full bg-muted/30 border border-border/30 mb-4">
                        <FiCode className="w-8 h-8 text-muted-foreground/60" />
                      </div>
                      <h3 className="text-sm font-semibold text-muted-foreground mb-2 tracking-wide">
                        Your generated project will appear here
                      </h3>
                      <p className="text-xs text-muted-foreground/60 max-w-xs mx-auto">
                        Configure the specification on the left, optionally add custom instructions, and click Generate Project to create the full TerritoryRun codebase.
                      </p>
                    </div>
                  </div>
                )
              )}

              {/* Loading State (right panel) */}
              {loading && displayFiles.length === 0 && (
                <div className="flex-1 flex items-center justify-center border border-primary/20 rounded bg-card/30 backdrop-blur-[12px] min-h-[400px]">
                  <div className="text-center p-8">
                    <div className="inline-flex p-4 rounded-full bg-primary/10 border border-primary/30 mb-4 shadow-[0_0_20px_rgba(0,255,255,0.2)]">
                      <FiLoader className="w-8 h-8 text-primary animate-spin" />
                    </div>
                    <h3 className="text-sm font-semibold text-primary mb-2 tracking-wide animate-pulse">
                      Generating TerritoryRun...
                    </h3>
                    <p className="text-xs text-muted-foreground/60 max-w-xs mx-auto">
                      The agent is generating all project files. This may take a minute.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-border/20 mt-8">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
            <p className="text-[11px] text-muted-foreground/50 font-mono tracking-wide">
              TerritoryRun Generator -- Powered by AI Agent
            </p>
            <p className="text-[11px] text-muted-foreground/40 font-mono">
              GPS Territory Capture Game
            </p>
          </div>
        </footer>
      </div>
    </InlineErrorBoundary>
  )
}
