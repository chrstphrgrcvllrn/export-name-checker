import { unzip } from 'fflate'

export const isZip = (f) => /\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed'

const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
}
const PREVIEW_LIMIT = 25 * 1024 * 1024 // only unpack previews for images/videos up to 25 MB

const junk = (path) => /(^|\/)(__MACOSX\/|\.DS_Store$|\._|Thumbs\.db$)/.test(path) || path.endsWith('/')

// Lists every file inside a zip (by its base name). Small images/videos are
// also unpacked so they can be previewed; everything else is name-only.
export function readZip(file) {
  return new Promise((resolve, reject) => {
    file.arrayBuffer().then((buf) => {
      const names = []
      unzip(
        new Uint8Array(buf),
        {
          filter: (info) => {
            if (junk(info.name)) return false
            const name = info.name.split('/').pop()
            const type = MIME[name.split('.').pop().toLowerCase()]
            names.push({ path: info.name, name, size: info.originalSize })
            return !!type && info.originalSize <= PREVIEW_LIMIT
          },
        },
        (err, data) => {
          if (err) return reject(err)
          resolve(
            names.map((n) => {
              const type = MIME[n.name.split('.').pop().toLowerCase()]
              const bytes = data[n.path]
              return { name: n.name, size: n.size, type: type || '', blob: bytes ? new Blob([bytes], { type }) : null, from: file.name }
            }),
          )
        },
      )
    }, reject)
  })
}
