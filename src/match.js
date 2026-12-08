// Invisible / zero-width characters that make two names look identical but not match.
export const HIDDEN_RE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/
export const HIDDEN_SPLIT = new RegExp('(' + HIDDEN_RE.source + ')', 'g')
export const hasHidden = (s) => HIDDEN_RE.test(s)
export const hiddenCode = (c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')
const stripHidden = (s) => s.replace(new RegExp(HIDDEN_RE.source, 'g'), '')

export const stripExt = (n) => n.replace(/\.[^./\\]+$/, '')
export const keyOf = (f, withExt) => (withExt ? f.name : stripExt(f.name))

// Character-level diff (LCS). Returns segments: {t:'same'|'del'|'add', s}.
// 'del' = in `a` (your name) but not in `b` (the file); 'add' = in `b` only.
export function diffChars(a, b) {
  const A = [...a], B = [...b]
  const dp = Array.from({ length: A.length + 1 }, () => new Array(B.length + 1).fill(0))
  for (let i = A.length - 1; i >= 0; i--)
    for (let j = B.length - 1; j >= 0; j--)
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out = []
  const push = (t, c) => (out.length && out[out.length - 1].t === t ? (out[out.length - 1].s += c) : out.push({ t, s: c }))
  let i = 0, j = 0
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) {
      push('same', A[i])
      i++
      j++
    } else if (j < B.length && (i === A.length || dp[i][j + 1] > dp[i + 1][j])) push('add', B[j++])
    else push('del', A[i++])
  }
  return out
}

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

// Closest file by edit distance, only if it is plausibly the same name.
function closest(name, cands, withExt) {
  const limit = Math.max(2, Math.floor(name.length * 0.3))
  let best = null, bestD = Infinity
  for (const f of cands) {
    const k = keyOf(f, withExt)
    if (Math.abs(k.length - name.length) > limit) continue
    const d = distance(name, k)
    if (d < bestD) {
      best = f
      bestD = d
    }
  }
  return bestD <= limit && bestD < name.length ? best : null
}

// Exact, case-sensitive comparison, line by line. Only the file extension is
// ignored (unless withExt). Whitespace is NOT trimmed, so "a " != "a".
export function checkLines(files, text, withExt) {
  const lines = text.split(/\r?\n/)
  const exact = new Map()
  const loose = new Map()
  const lo = (s) => stripHidden(s).trim().toLowerCase()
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
      return { status: 'match', name: line, file, hidden: hasHidden(line) }
    }
    return { status: 'missing', name: line, hidden: hasHidden(line) }
  })
  const extras = files.filter((f) => !used.has(keyOf(f, withExt)))
  const cache = new Map()
  rows.forEach((row) => {
    if (row.status !== 'missing') return
    if (!cache.has(row.name)) cache.set(row.name, loose.get(lo(row.name)) || closest(row.name, extras, withExt))
    row.near = cache.get(row.name)
    if (row.near) row.diff = diffChars(row.name, keyOf(row.near, withExt))
  })
  const missing = rows.filter((r) => r.status === 'missing')
  return {
    rows,
    extras,
    missing,
    total: rows.filter((r) => r.status !== 'blank').length,
    matched: rows.filter((r) => r.status === 'match').length,
    hiddenNames: rows.filter((r) => r.hidden).length,
    hiddenFiles: files.filter((f) => hasHidden(f.name)),
    duplicates: [...counts].filter(([, c]) => c > 1).map(([n, c]) => `${n} ×${c}`),
  }
}
