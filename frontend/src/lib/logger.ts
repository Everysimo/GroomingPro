export type ApiLogEntry = {
  method: string
  url: string
  status: number
  durationMs: number
  timestamp: number
}

export function logApiCall(entry: ApiLogEntry) {
  try {
    const now = new Date(entry.timestamp).toISOString()
    console.log(`[API] ${entry.method} ${entry.url} -> ${entry.status} in ${entry.durationMs.toFixed(0)}ms @ ${now}`)
  } catch (e) {}
}
