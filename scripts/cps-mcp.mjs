#!/usr/bin/env node
/**
 * Stdio MCP adapter. Forwards JSON-RPC to a CryptoPayServer /api/mcp endpoint.
 *
 *   CPS_URL=http://127.0.0.1:8888 CPS_API_KEY=cps_... yarn mcp
 */
const base = String(process.env.CPS_URL || process.env.APP_BASE_URL || 'http://127.0.0.1:8888').replace(
  /\/$/,
  ''
)
const apiKey = String(process.env.CPS_API_KEY || '').trim()

if (!apiKey) {
  console.error('CPS_API_KEY is required')
  process.exit(1)
}

let buffer = Buffer.alloc(0)

function send(message) {
  const json = JSON.stringify(message)
  const payload = Buffer.from(json, 'utf8')
  process.stdout.write(`Content-Length: ${payload.length}\r\n\r\n`)
  process.stdout.write(payload)
}

async function forward(message) {
  const resp = await fetch(`${base}/api/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify(message),
  })
  if (resp.status === 202) return null
  const text = await resp.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return {
      jsonrpc: '2.0',
      id: message?.id ?? null,
      error: { code: -32000, message: text.slice(0, 300) || `HTTP ${resp.status}` },
    }
  }
}

async function handleMessage(message) {
  try {
    const reply = await forward(message)
    if (reply) send(reply)
  } catch (error) {
    if (message && message.id !== undefined) {
      send({
        jsonrpc: '2.0',
        id: message.id,
        error: { code: -32000, message: error instanceof Error ? error.message : 'MCP forward failed' },
      })
    }
  }
}

function tryRead() {
  while (true) {
    const headerEnd = buffer.indexOf('\r\n\r\n')
    if (headerEnd === -1) {
      const newline = buffer.indexOf('\n')
      if (newline !== -1 && !buffer.slice(0, newline).includes(Buffer.from('Content-Length'))) {
        const line = buffer.slice(0, newline).toString('utf8').trim()
        buffer = buffer.slice(newline + 1)
        if (line) {
          try {
            void handleMessage(JSON.parse(line))
          } catch {
            // ignore malformed line
          }
        }
        continue
      }
      return
    }
    const header = buffer.slice(0, headerEnd).toString('utf8')
    const match = header.match(/Content-Length:\s*(\d+)/i)
    if (!match) {
      buffer = buffer.slice(headerEnd + 4)
      continue
    }
    const length = Number(match[1])
    const start = headerEnd + 4
    if (buffer.length < start + length) return
    const body = buffer.slice(start, start + length).toString('utf8')
    buffer = buffer.slice(start + length)
    try {
      void handleMessage(JSON.parse(body))
    } catch {
      // ignore malformed payload
    }
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk])
  tryRead()
})
