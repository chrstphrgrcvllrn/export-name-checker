import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { checkLines, hiddenCode, HIDDEN_SPLIT, keyOf } from './match'
import { isZip, readZip } from './zip'

const kindOf = (f) => (!f.blob && f.zipped ? 'other' : f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : 'other')
const extOf = (n) => (n.includes('.') ? n.split('.').pop().slice(0, 4).toUpperCase() : 'FILE')

function Preview({ f }) {
  if (f.kind === 'image') return <img src={f.url} alt="" loading="lazy" />
  if (f.kind === 'video') return <video src={f.url + '#t=0.1'} muted preload="metadata" playsInline aria-hidden="true" />
  return <span className="ph" aria-hidden="true">{extOf(f.name)}</span>
}

// Text with spaces shown as · and invisible characters shown as orange U+XXXX tags.
function Vis({ text }) {
  return text.split(HIDDEN_SPLIT).map((p, i) =>
    i % 2 ? <span key={i} className="zw" title={'Invisible character ' + hiddenCode(p)}>{hiddenCode(p)}</span> : p)
}

// Show where your name differs from the closest file name.
function DiffView({ segs }) {
  const vis = (t) => <Vis text={t.replace(/ /g, '·')} />
  return segs.map((g, i) =>
    g.t === 'same' ? <span key={i}><Vis text={g.s} /></span>
    : g.t === 'del' ? <del key={i} title="In your name, missing from the file">{vis(g.s)}</del>
    : <ins key={i} title="In the file, missing from your name">{vis(g.s)}</ins>)
}

export default function App() {
  const [files, setFiles] = useState([])
  const [text, setText] = useState('')
  const [withExt, setWithExt] = useState(false)
  const [drag, setDrag] = useState(false)
  const [toast, setToast] = useState('')
  const inputRef = useRef(null)
  const backRef = useRef(null)
  const urls = useRef(new Set())

  const seen = useRef(new Set())

  const addFiles = useCallback(async (list) => {
    const items = []
    let zips = 0
    for (const f of list) {
      if (isZip(f)) {
        try {
          const inner = await readZip(f)
          zips++
          inner.forEach((x) => items.push({ ...x, zipped: true }))
        } catch {
          setToast(`Couldn't read ${f.name}`)
        }
      } else items.push({ name: f.name, size: f.size, type: f.type, blob: f })
    }
    const next = []
    for (const x of items) {
      const id = x.name + x.size
      if (seen.current.has(id)) continue
      seen.current.add(id)
      const url = x.blob ? URL.createObjectURL(x.blob) : null
      if (url) urls.current.add(url)
      next.push({ name: x.name, size: x.size, url, kind: kindOf(x), from: x.from, id })
    }
    setFiles((prev) => [...prev, ...next])
    if (zips) setToast(`Opened ${zips} zip${zips > 1 ? 's' : ''}: ${items.filter((x) => x.zipped).length} files found inside`)
  }, [])
  const removeFile = (f) => {
    if (f.url) URL.revokeObjectURL(f.url)
    urls.current.delete(f.url)
    seen.current.delete(f.id)
    setFiles((p) => p.filter((x) => x !== f))
  }
  const clearFiles = () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u))
    urls.current.clear()
    seen.current.clear()
    setFiles([])
  }
  useEffect(() => {
    const m = urls.current
    return () => m.forEach((u) => URL.revokeObjectURL(u))
  }, [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 1800)
    return () => clearTimeout(t)
  }, [toast])

  const r = useMemo(() => checkLines(files, text, withExt), [files, text, withExt])
  const hasNames = r.total > 0
  const allGood = hasNames && files.length > 0 && !r.missing.length && !r.extras.length
  const lineCount = Math.max(text.split('\n').length, 8)

  const copy = async (arr, label) => {
    await navigator.clipboard.writeText(arr.join('\n'))
    setToast(`Copied ${arr.length} ${label}`)
  }

  return (
    <div className="app">
      <header>
        <h1>Name Checker</h1>
        <p>Add your files, paste your names. Each name is checked against the file names, exactly.</p>
      </header>

      <div
        className={'drop' + (drag ? ' on' : '')}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), inputRef.current.click())}
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => (e.preventDefault(), setDrag(false), addFiles(e.dataTransfer.files))}
      >
        <strong>{files.length ? `${files.length} file${files.length > 1 ? 's' : ''} added — drop or click to add more` : 'Drop files here or click to browse'}</strong>
        <span>Images, MP4, ZIP (opened automatically), any file type</span>
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
      </div>

      <section className="panel" aria-live="polite">
        <div className={'status ' + (allGood ? 'ok' : hasNames && files.length ? 'warn' : '')}>
          <span>
            {!hasNames || !files.length
              ? 'Paste names on the left to see matches here.'
              : allGood
                ? `✓ All ${r.matched} names match.`
                : `${r.matched} of ${r.total} names matched`}
          </span>
          <span className="tools">
            <label className="switch">
              <input type="checkbox" checked={withExt} onChange={(e) => setWithExt(e.target.checked)} />
              Names include extension
            </label>
            {r.missing.length > 0 && <button className="ghost" onClick={() => copy(r.missing.map((x) => x.name), 'missing names')}>Copy missing</button>}
            {text && <button className="ghost" onClick={() => setText('')}>Clear names</button>}
          </span>
        </div>
        {(r.hiddenNames > 0 || r.hiddenFiles.length > 0) && (
          <div className="hid">
            ⚠ Invisible characters found
            {r.hiddenNames > 0 && ` in ${r.hiddenNames} pasted name${r.hiddenNames > 1 ? 's' : ''} (orange bar in the list)`}
            {r.hiddenNames > 0 && r.hiddenFiles.length > 0 && ' and'}
            {r.hiddenFiles.length > 0 && ` in ${r.hiddenFiles.length} file name${r.hiddenFiles.length > 1 ? 's' : ''}`}
            . They look identical but won't match.
          </div>
        )}
        {r.duplicates.length > 0 && <div className="dup">Duplicate names: {r.duplicates.join(', ')}</div>}

        <div className="cols">
          <span>Your names</span>
          <span>
            File name
            {r.missing.some((x) => x.near) && (
              <small className="legend"><del>in your name only</del> <ins>in file only</ins></small>
            )}
          </span>
        </div>
        <div className="body">
          <div className="ta-wrap" style={{ height: `calc(${lineCount} * var(--lh) + 2 * var(--pad))` }}>
            <div className="ta-back" ref={backRef} aria-hidden="true">
              {text.split(HIDDEN_SPLIT).map((p, i) => (i % 2 ? <span key={i} className="zwm">{p}</span> : p))}
              {'\n'}
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onScroll={(e) => (backRef.current.scrollLeft = e.target.scrollLeft)}
              wrap="off"
              spellCheck={false}
              placeholder={'Paste one name per line\nsummer-hero-01\nsummer-hero-02'}
              aria-label="List of names, one per line"
            />
          </div>
          <ol className="out">
            {r.rows.map((x, i) => (
              <li key={i} className={x.status}>
                {x.status === 'match' && (
                  <>
                    <b className="ic">✓</b>
                    <Preview f={x.file} />
                    <span className="fn"><Vis text={x.file.name} /></span>
                  </>
                )}
                {x.status === 'missing' && (
                  <>
                    <b className="ic">✕</b>
                    {x.near ? (
                      <span className="fn">
                        <span className="muted">Close: </span>
                        <DiffView segs={x.diff} />
                        <span className="muted">{x.near.name.slice(keyOf(x.near, withExt).length)}</span>
                      </span>
                    ) : (
                      <span className="fn muted">No file with this name{x.hidden && <span className="zw">hidden character in your name</span>}</span>
                    )}
                  </>
                )}
              </li>
            ))}
            {Array.from({ length: Math.max(0, lineCount - r.rows.length) }, (_, i) => <li key={'p' + i} />)}
          </ol>
        </div>

        {r.extras.length > 0 && (
          <div className="extras">
            <div className="extras-inner">
              <div className="extras-head">
                <strong>{hasNames ? 'Files not in your list' : 'Files'} ({r.extras.length})</strong>
                <span>
                  {hasNames && <button className="ghost" onClick={() => copy(r.extras.map((f) => f.name), 'file names')}>Copy</button>}
                  <button className="ghost" onClick={clearFiles}>Remove all files</button>
                </span>
              </div>
              <ul>
                {r.extras.map((f) => (
                  <li key={f.name + f.size}>
                    <Preview f={f} />
                    <span title={f.from ? f.name + ' (in ' + f.from + ')' : f.name}><Vis text={f.name} /></span>
                    <button aria-label={`Remove ${f.name}`} onClick={() => removeFile(f)}>×</button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
