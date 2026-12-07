export const stripExt = (n) => n.replace(/\.[^./\\]+$/, '')

export function parseNames(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^﻿/, ''))
    .filter((l) => l.trim() !== '')
}

// Exact, case-sensitive comparison. Only the file extension is ignored
// (unless withExt is true). Whitespace is NOT trimmed, so "a " != "a".
export const keyOf = (f, withExt) => (withExt ? f.name : stripExt(f.name))

export function compare(files, names, withExt) {
  const key = (f) => keyOf(f, withExt)
  const fileMap = new Map()
  files.forEach((f) => {
    const k = key(f)
    if (!fileMap.has(k)) fileMap.set(k, [])
    fileMap.get(k).push(f)
  })
  const nameSet = new Set(names)
  const loose = (s) => s.trim().toLowerCase()
  const looseFiles = new Map(files.map((f) => [loose(key(f)), f]))
  const looseNames = new Map(names.map((n) => [loose(n), n]))

  const seen = new Map()
  names.forEach((n) => seen.set(n, (seen.get(n) || 0) + 1))

  const matched = []
  const missingImage = []
  names.forEach((n, i) => {
    if (fileMap.has(n)) matched.push({ name: n, file: fileMap.get(n)[0], line: i + 1 })
    else {
      const near = looseFiles.get(loose(n))
      missingImage.push({ name: n, line: i + 1, near: near ? key(near) : null, nearFile: near || null })
    }
  })
  const extraImages = files
    .filter((f) => !nameSet.has(key(f)))
    .map((f) => {
      const near = looseNames.get(loose(key(f)))
      return { file: f, near: near ?? null }
    })
  const duplicates = [...seen].filter(([, c]) => c > 1).map(([n, c]) => ({ name: n, count: c }))
  return { matched, missingImage, extraImages, duplicates }
}
