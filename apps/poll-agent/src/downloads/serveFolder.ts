import { createReadStream } from 'node:fs'
import { lstat } from 'node:fs/promises'
import {
  createServer,
  type IncomingMessage,
  type RequestListener,
  type Server,
  type ServerResponse,
} from 'node:http'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { isLooseName, isPlainName, META_NAME } from './fileNames'

const FILES_PREFIX = '/files/'

type ByteRange =
  | { kind: 'whole' }
  | { kind: 'range'; start: number; end: number }
  | { kind: 'unsatisfiable' }

const sendEmpty = (
  response: ServerResponse,
  status: number,
  headers: Record<string, string> = {},
): void => {
  response.writeHead(status, headers)
  response.end()
}

// Reads the part of a request URL after /files/ into a name and the id of its download, which is null for a loose file
// at the top of the folder. Anything else gives undefined.
const parseTarget = (
  rawUrl: string,
): { downloadId: number | null; name: string } | undefined => {
  const path = rawUrl.split('?').at(0) ?? ''
  if (!path.startsWith(FILES_PREFIX)) {
    return undefined
  }
  const segments = path.slice(FILES_PREFIX.length).split('/')
  try {
    if (segments.length === 1) {
      const name = decodeURIComponent(segments[0])
      return isLooseName(name) ? { downloadId: null, name } : undefined
    }
    const [idText, encodedName] = segments
    if (segments.length !== 2 || !/^\d+$/.test(idText)) {
      return undefined
    }
    const name = decodeURIComponent(encodedName)
    return isPlainName(name) && name !== META_NAME
      ? { downloadId: Number(idText), name }
      : undefined
  } catch {
    return undefined
  }
}

// Only a single "bytes=a-b", "bytes=a-" or "bytes=-n" is served as a range, anything else is answered whole.
const parseRange = (header: string | undefined, size: number): ByteRange => {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header) : null
  if (!match) {
    return { kind: 'whole' }
  }
  const [, first = '', last = ''] = match
  if (first === '' && last === '') {
    return { kind: 'whole' }
  }
  if (first === '') {
    const suffix = Number(last)
    if (suffix === 0 || size === 0) {
      return { kind: 'unsatisfiable' }
    }
    return { kind: 'range', start: Math.max(size - suffix, 0), end: size - 1 }
  }
  const start = Number(first)
  const end = last === '' ? size - 1 : Math.min(Number(last), size - 1)
  if (start >= size || start > end) {
    return { kind: 'unsatisfiable' }
  }
  return { kind: 'range', start, end }
}

const matchesEtag = (header: string | undefined, etag: string): boolean =>
  header?.split(',').some((part) => {
    const candidate = part.trim().replace(/^W\//, '')
    return candidate === '*' || candidate === etag
  }) === true

async function handle(
  folder: string,
  readChecksum: (downloadId: number) => string | null,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendEmpty(response, 405, { Allow: 'GET, HEAD' })
    return
  }
  const target = parseTarget(request.url ?? '')
  if (!target) {
    sendEmpty(response, 404)
    return
  }
  const path =
    target.downloadId === null
      ? join(folder, target.name)
      : join(folder, String(target.downloadId), target.name)
  // The file is looked at with lstat, so a symlink in the folder is no way to read a file outside it.
  const stats = await lstat(path).catch(() => undefined)
  if (!stats?.isFile()) {
    sendEmpty(response, 404)
    return
  }
  const { size } = stats
  // A loose file has no checksum known, so it goes out without an ETag.
  const checksum =
    target.downloadId === null ? null : readChecksum(target.downloadId)
  const etag = checksum === null ? null : `"${checksum}"`
  const headers: Record<string, string> = {
    'Accept-Ranges': 'bytes',
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeRfc5987(target.name)}`,
  }
  if (etag !== null) {
    headers.ETag = etag
    if (matchesEtag(request.headers['if-none-match'], etag)) {
      sendEmpty(response, 304, { ETag: etag })
      return
    }
  }
  const range = parseRange(request.headers.range, size)
  switch (range.kind) {
    case 'unsatisfiable':
      sendEmpty(response, 416, { 'Content-Range': `bytes */${size}` })
      return
    case 'range':
      response.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
        'Content-Length': String(range.end - range.start + 1),
      })
      break
    case 'whole':
      response.writeHead(200, { ...headers, 'Content-Length': String(size) })
      break
    default: {
      const unreachable: never = range
      throw new Error(`Unknown range ${String(unreachable)}`)
    }
  }
  if (request.method === 'HEAD' || size === 0) {
    response.end()
    return
  }
  const source =
    range.kind === 'range'
      ? createReadStream(path, { start: range.start, end: range.end })
      : createReadStream(path)
  await pipeline(source, response)
}

// encodeURIComponent leaves these out, but RFC 5987 does not allow them in an ext-value.
const encodeRfc5987 = (name: string): string =>
  encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )

// Serves <folder>/<downloadId>/<name> as /files/<downloadId>/<name> and a loose file of the folder's top level as
// /files/<name> to anyone in the LAN. A file whose checksum is unknown goes out without an ETag. Resolves once the
// server listens and rejects when it cannot, e.g. because the port is taken. The port is a socket path in the specs.
export function serveFolder(
  folder: string,
  port: number | string,
  readChecksum: (downloadId: number) => string | null,
): Promise<Server> {
  const server = createServer(createFileListener(folder, readChecksum))
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, () => {
      server.off('error', reject)
      resolve(server)
    })
  })
}

// Split from serveFolder so a spec can listen on a socket file, since a sandbox may refuse connections to a port.
export function createFileListener(
  folder: string,
  readChecksum: (downloadId: number) => string | null,
): RequestListener {
  return (request, response) => {
    handle(folder, readChecksum, request, response).catch(() => {
      // A client that hangs up mid-file ends the stream with an error, and nothing is left to answer.
      if (!response.headersSent) {
        sendEmpty(response, 500)
      } else {
        response.destroy()
      }
    })
  }
}
