import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { compare, parseNames } from './match'

const kindOf = (f) => (f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : 'other')
const extOf = (n) => (n.includes('.') ? n.split('.').pop().slice(0, 4).toUpperCase() : 'FILE')

function Preview({ f, className }) {
  if (f.kind === 'image') return <img className={className} src={f.url} alt="" loading="lazy" />
  if (f.kind === 'video')
    return <video className={className} src={f.url + '#t=0.1'} muted preload="metadata" playsInline aria-hidden="true" />
  return <div className={'ph ' + (className || '')} aria-hidden="true">{extOf(f.name)}</div>
}

const fmtSize = (b) => (b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB')

export default function App() {
  const [files, setFiles] = useState([])
  const [text, setText] = useState('')
  const [withExt, setWithExt] = useState(false)
  const [drag, setDrag] = useState(false)
  const [tab, setTab] = useState('all')
  const [toast, setToast] = useState('')
  const inputRef = useRef(null)
  const urls = useRef(new Set())

  const addFiles = useCallback((list) => {
    const imgs = [...list]
    setFiles((prev) => {
      const have = new Set(prev.map((f) => f.name + f.size))
      const next = imgs
        .filter((f) => !have.has(f.name + f.size))
        .map((f) => {
          const url = URL.createObjectURL(f)
          urls.current.add(url)
          return { name: f.name, size: f.size, url, kind: kindOf(f) }
        })
      return [...prev, ...next]
    })
  }, [])

  const removeFile = (f) => {
    URL.revokeObjectURL(f.url)
    urls.current.delete(f.url)
    setFiles((p) => p.filter((x) => x !== f))
  }
  const clearFiles = () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u))
    urls.current.clear()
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

  const names = useMemo(() => parseNames(text), [text])
  const r = useMemo(() => compare(files, names, withExt), [files, names, withExt])
  const ready = files.length > 0 && names.length > 0
  const allGood = ready && !r.missingImage.length && !r.extraImages.length

  const copy = async (arr, label) => {
    await navigator.clipboard.writeText(arr.join('\n'))
    setToast(`Copied ${arr.length} ${label}`)
  }

  const rows = [
    ...r.missingImage.map((x) => ({ kind: 'missing', key: 'm' + x.line, title: x.name, sub: `Line ${x.line} — no file with this name`, near: x.near })),
    ...r.extraImages.map((x) => ({ kind: 'extra', key: 'e' + x.file.name, title: x.file.name, sub: 'File not in your list', near: x.near, file: x.file })),
    ...r.matched.map((x) => ({ kind: 'match', key: 'k' + x.line, title: x.name, sub: x.file.name, file: x.file })),
  ]
  const shown = rows.filter((x) => tab === 'all' || x.kind === tab)
  const label = { missing: 'No file', extra: 'Not in list', match: 'Match' }

  return (
    <div className="app">
      <header>
        <h1>Name Checker</h1>
        <p>Upload your files (images, MP4, any type), paste your list of names, and see what matches exactly.</p>
      </header>

      <main className="grid">
        <section className="card" aria-labelledby="h-img">
          <div className="card-head">
            <h2 id="h-img"><span className="step">1</span> Files</h2>
            {files.length > 0 && <button className="link" onClick={clearFiles}>Clear all</button>}
          </div>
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
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
            <strong>Drop files here or click to browse</strong>
            <span>Images, MP4 and other videos, any file type · select as many as you like</span>
            <input ref={inputRef} type="file" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
          </div>
          {files.length > 0 && (
            <>
              <p className="muted count">{files.length} file{files.length > 1 && 's'} added</p>
              <ul className="thumbs">
                {files.map((f) => (
                  <li key={f.name + f.size}>
                    <Preview f={f} />
                    <span title={f.name}>{f.name}</span>
                    <small>{fmtSize(f.size)}</small>
                    <button aria-label={`Remove ${f.name}`} onClick={() => removeFile(f)}>×</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="h-names">
          <div className="card-head">
            <h2 id="h-names"><span className="step">2</span> Names</h2>
            {text && <button className="link" onClick={() => setText('')}>Clear</button>}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Paste one name per line, e.g.\nsummer-hero-01\nsummer-hero-02\nproduct_shot_front'}
            spellCheck={false}
            aria-label="List of names, one per line"
          />
          <div className="row">
            <span className="muted">{names.length} name{names.length !== 1 && 's'}</span>
            <label className="switch">
              <input type="checkbox" checked={withExt} onChange={(e) => setWithExt(e.target.checked)} />
              <span>Names include file extension</span>
            </label>
          </div>
          <p className="hint">Matching is exact: case-sensitive, spaces count. Extensions are ignored unless the option above is on.</p>
        </section>
      </main>

      <section className="results" aria-live="polite" aria-labelledby="h-res">
        <h2 id="h-res"><span className="step">3</span> Results</h2>
        {!ready ? (
          <div className="empty">Add at least one file and one name to see results.</div>
        ) : (
          <>
            <div className={'banner ' + (allGood ? 'ok' : 'warn')}>
              {allGood
                ? `✓ All ${r.matched.length} names match their files perfectly.`
                : `${r.missingImage.length + r.extraImages.length} issue${r.missingImage.length + r.extraImages.length > 1 ? 's' : ''} found — ${r.matched.length} of ${names.length} names matched.`}
            </div>
            {r.duplicates.length > 0 && (
              <div className="banner info">Duplicate names in list: {r.duplicates.map((d) => `${d.name} ×${d.count}`).join(', ')}</div>
            )}
            <div className="tabs" role="tablist">
              {[
                ['all', 'All', rows.length],
                ['missing', 'No file', r.missingImage.length],
                ['extra', 'Not in list', r.extraImages.length],
                ['match', 'Matched', r.matched.length],
              ].map(([k, l, n]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on ' + k : k} onClick={() => setTab(k)}>
                  {l} <b>{n}</b>
                </button>
              ))}
              <span className="spacer" />
              {r.missingImage.length > 0 && <button className="ghost" onClick={() => copy(r.missingImage.map((x) => x.name), 'missing names')}>Copy missing names</button>}
              {r.extraImages.length > 0 && <button className="ghost" onClick={() => copy(r.extraImages.map((x) => x.file.name), 'file names')}>Copy extra files</button>}
            </div>
            <ul className="list">
              {shown.length === 0 && <li className="empty">Nothing here.</li>}
              {shown.map((x) => (
                <li key={x.key} className={x.kind}>
                  {x.file ? <Preview f={x.file} /> : <div className="ph" aria-hidden="true">?</div>}
                  <div className="txt">
                    <span className="t">{JSON.stringify(x.title).slice(1, -1) === x.title ? x.title : <>{x.title}<i className="ws"> (has stray spaces/characters)</i></>}</span>
                    <span className="s">{x.sub}</span>
                    {x.near && <span className="near">Close match: “{x.near}” — differs only by case or spaces</span>}
                  </div>
                  <span className={'pill ' + x.kind}>{label[x.kind]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
