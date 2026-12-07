export const stripExt = (n) => n.replace(/\.[^./\\]+$/, '')
export const keyOf = (f, withExt) => (withExt ? f.name : stripExt(f.name))

// Exact, case-sensitive comparison, line by line. Only the file extension is
// ignored (unless withExt). Whitespace is NOT trimmed, so "a " != "a".
export function checkLines(files, text, withExt) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^﻿/, ''))
  const exact = new Map()
  const loose = new Map()
  const lo = (s) => s.trim().toLowerCase()
  files.forEach((f) => {
    const k = keyOf(f, withExt)
    if (!exact.has(k)) exact.set(k, f)
    if (!loose.has(lo(k))) loose.set(lo(k), f)
  })
  const used = new Set()
  const counts = new Map()
  const rows = lines.map((line) => {
    if (line.trim() === '') return { status: 'blank' }
    counts.set(line, (counts.get(line) || 0) + 1)
    const file = exact.get(line)
    if (file) {
      used.add(keyOf(file, withExt))
      return { status: 'match', name: line, file }
    }
    return { status: 'missing', name: line, near: loose.get(lo(line)) || null }
  })
  const extras = files.filter((f) => !used.has(keyOf(f, withExt)))
  const missing = rows.filter((r) => r.status === 'missing')
  return {
    rows,
    extras,
    missing,
    total: rows.filter((r) => r.status !== 'blank').length,
    matched: rows.filter((r) => r.status === 'match').length,
    duplicates: [...counts].filter(([, c]) => c > 1).map(([n, c]) => `${n} ×${c}`),
  }
}
