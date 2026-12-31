import { createHash } from 'node:crypto'
import {
  mkdir,
  mkdtemp,
  rm,
  symlink,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { createServer, request, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createFileListener, serveFolder } from './serveFolder'

const content = '0123456789'
const checksum = createHash('sha256').update(content).digest('hex')

let folder = ''
let server: Server
let socketPath = ''

interface Answer {
  status: number | undefined
  headers: Record<string, string | string[] | undefined>
  text: string
}

// The requests go through a socket file, since a sandbox may refuse every connection to a port. A path is sent as is,
// so a ".." reaches the server unnormalised.
const send = (
  path: string,
  headers: Record<string, string> = {},
  method = 'GET',
): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const req = request({ socketPath, path, method, headers }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('end', () => {
        resolve({
          status: response.statusCode,
          headers: response.headers,
          text: Buffer.concat(chunks).toString('utf8'),
        })
      })
    })
    req.on('error', reject)
    req.end()
  })

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'serve-'))
  await mkdir(join(folder, '1'))
  await writeFile(join(folder, '1', 'game.zip'), content)
  await writeFile(join(folder, '1', 'ünï code.zip'), content)
  await writeFile(join(folder, '1', 'half.zip.part'), 'abc')
  await writeFile(join(folder, 'secret.txt'), 'secret')
  await writeFile(join(folder, 'loose.iso'), content)
  // Older than a second, so its Last-Modified names it.
  const anHourAgo = new Date(Date.now() - 60 * 60 * 1000)
  await utimes(join(folder, 'loose.iso'), anHourAgo, anHourAgo)
  await writeFile(join(folder, 'big.iso.part'), 'abc')
  await writeFile(join(folder, '.hidden'), 'hidden')
  socketPath = join(folder, 's.sock')
  server = createServer(
    createFileListener(folder, (id) => (id === 1 ? checksum : null)),
  )
  await new Promise<void>((resolve) => server.listen(socketPath, resolve))
})
afterEach(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve()
    })
    server.closeAllConnections()
  })
  await rm(folder, { recursive: true, force: true })
})

describe('serveFolder', () => {
  it('serves a file whole', async () => {
    const answer = await send('/files/1/game.zip')

    expect(answer.status).toBe(200)
    expect(answer.headers['accept-ranges']).toBe('bytes')
    expect(answer.text).toBe(content)
  })

  it('serves a range with 206', async () => {
    const answer = await send('/files/1/game.zip', { Range: 'bytes=2-4' })

    expect(answer.status).toBe(206)
    expect(answer.headers['content-range']).toBe('bytes 2-4/10')
    expect(answer.text).toBe('234')
  })

  it('serves an open-ended range', async () => {
    const answer = await send('/files/1/game.zip', { Range: 'bytes=7-' })

    expect(answer.status).toBe(206)
    expect(answer.text).toBe('789')
  })

  it('serves the last bytes for a suffix range', async () => {
    const answer = await send('/files/1/game.zip', { Range: 'bytes=-3' })

    expect(answer.status).toBe(206)
    expect(answer.text).toBe('789')
  })

  it('answers 416 for a range past the end', async () => {
    const answer = await send('/files/1/game.zip', { Range: 'bytes=10-20' })

    expect(answer.status).toBe(416)
    expect(answer.headers['content-range']).toBe('bytes */10')
  })

  it('refuses a path outside the folder with 404', async () => {
    const paths = [
      '/files/1/..%2Fsecret.txt',
      '/files/1/%2e%2e%2fsecret.txt',
      '/files/1/..',
      '/files/1/%2Fetc%2Fpasswd',
      '/files/1/..%5Csecret.txt',
      '/files/../secret.txt',
    ]
    for (const path of paths) {
      const answer = await send(path)
      expect(answer.status, path).toBe(404)
    }
  })

  it('does not serve a part file', async () => {
    const answer = await send('/files/1/half.zip.part')

    expect(answer.status).toBe(404)
  })

  describe('If-Range', () => {
    it('serves the range while If-Range names the current ETag', async () => {
      const answer = await send('/files/1/game.zip', {
        'Range': 'bytes=7-',
        'If-Range': `"${checksum}"`,
      })

      expect(answer.status).toBe(206)
      expect(answer.text).toBe('789')
    })

    it('answers a stale ETag with the whole file', async () => {
      const answer = await send('/files/1/game.zip', {
        'Range': 'bytes=7-',
        'If-Range': '"an-old-checksum"',
      })

      expect(answer.status).toBe(200)
      expect(answer.headers['content-range']).toBeUndefined()
      expect(answer.text).toBe(content)
    })

    it('answers a weak ETag with the whole file', async () => {
      const answer = await send('/files/1/game.zip', {
        'Range': 'bytes=7-',
        'If-Range': `W/"${checksum}"`,
      })

      expect(answer.status).toBe(200)
      expect(answer.text).toBe(content)
    })

    it('answers an ETag with the whole file when the checksum is unknown', async () => {
      const answer = await send('/files/loose.iso', {
        'Range': 'bytes=7-',
        'If-Range': `"${checksum}"`,
      })

      expect(answer.status).toBe(200)
      expect(answer.text).toBe(content)
    })

    it('serves the range while If-Range names the Last-Modified', async () => {
      const head = await send('/files/loose.iso', {}, 'HEAD')
      const lastModified = head.headers['last-modified']
      expect(typeof lastModified).toBe('string')

      const answer = await send('/files/loose.iso', {
        'Range': 'bytes=7-',
        'If-Range': String(lastModified),
      })

      expect(answer.status).toBe(206)
      expect(answer.text).toBe('789')
    })

    it('sends no Last-Modified for a file written within the second, so its date answers whole', async () => {
      await writeFile(join(folder, 'fresh.iso'), content)
      const head = await send('/files/fresh.iso', {}, 'HEAD')
      const lastModified = new Date().toUTCString()

      const answer = await send('/files/fresh.iso', {
        'Range': 'bytes=7-',
        'If-Range': lastModified,
      })

      expect(head.headers['last-modified']).toBeUndefined()
      expect(answer.status).toBe(200)
      expect(answer.text).toBe(content)
    })

    it('answers another date with the whole file', async () => {
      const answer = await send('/files/loose.iso', {
        'Range': 'bytes=7-',
        'If-Range': 'Mon, 01 Jan 2024 00:00:00 GMT',
      })

      expect(answer.status).toBe(200)
      expect(answer.text).toBe(content)
    })
  })

  describe('a loose file', () => {
    it('serves a file of the top level without an ETag', async () => {
      const answer = await send('/files/loose.iso')

      expect(answer.status).toBe(200)
      expect(answer.text).toBe(content)
      expect(answer.headers.etag).toBeUndefined()
      expect(answer.headers['content-disposition']).toContain('loose.iso')
    })

    it('serves a range and answers HEAD', async () => {
      const ranged = await send('/files/loose.iso', { Range: 'bytes=2-4' })
      const head = await send('/files/loose.iso', {}, 'HEAD')

      expect(ranged.status).toBe(206)
      expect(ranged.text).toBe('234')
      expect(head.status).toBe(200)
      expect(head.text).toBe('')
    })

    it('answers 416 for a range past the end', async () => {
      const answer = await send('/files/loose.iso', { Range: 'bytes=50-' })

      expect(answer.status).toBe(416)
    })

    it('does not serve a part file, a dotfile or a folder', async () => {
      for (const path of [
        '/files/big.iso.part',
        '/files/.hidden',
        '/files/1',
      ]) {
        const answer = await send(path)
        expect(answer.status, path).toBe(404)
      }
    })

    it('keeps an encoded path inside the folder', async () => {
      for (const path of [
        '/files/%2e%2e',
        '/files/..%2Fsecret.txt',
        '/files/%2e%2e%2fsecret.txt',
        '/files/%2Fetc%2Fpasswd',
      ]) {
        const answer = await send(path)
        expect(answer.status, path).toBe(404)
      }
    })
  })

  it('answers 404 for a file that is not there', async () => {
    const answer = await send('/files/2/game.zip')

    expect(answer.status).toBe(404)
  })

  it('answers 304 for a matching ETag', async () => {
    const answer = await send('/files/1/game.zip', {
      'If-None-Match': `"${checksum}"`,
    })

    expect(answer.status).toBe(304)
    expect(answer.headers.etag).toBe(`"${checksum}"`)
  })

  it('sets the ETag from the checksum', async () => {
    const answer = await send('/files/1/game.zip')

    expect(answer.headers.etag).toBe(`"${checksum}"`)
  })

  it('serves without an ETag when the checksum is unknown', async () => {
    await mkdir(join(folder, '2'))
    await writeFile(join(folder, '2', 'a.zip'), content)

    const answer = await send('/files/2/a.zip', { 'If-None-Match': '"x"' })

    expect(answer.status).toBe(200)
    expect(answer.headers.etag).toBeUndefined()
  })

  it('sets Content-Disposition with the encoded name', async () => {
    const answer = await send(`/files/1/${encodeURIComponent('ünï code.zip')}`)

    expect(answer.headers['content-disposition']).toBe(
      "attachment; filename*=UTF-8''%C3%BCn%C3%AF%20code.zip",
    )
  })

  it('answers HEAD without a body', async () => {
    const answer = await send('/files/1/game.zip', {}, 'HEAD')

    expect(answer.status).toBe(200)
    expect(answer.headers['content-length']).toBe('10')
    expect(answer.text).toBe('')
  })

  it('refuses a symlink, even one to a file inside the folder', async () => {
    await symlink(join(folder, 'secret.txt'), join(folder, '1', 'link.zip'))
    await symlink(join(folder, 'secret.txt'), join(folder, 'link.iso'))

    expect((await send('/files/1/link.zip')).status).toBe(404)
    expect((await send('/files/link.iso')).status).toBe(404)
  })

  it('does not serve the sidecar of a download', async () => {
    await writeFile(join(folder, '1', '.meta.json'), '{}')

    expect((await send('/files/1/.meta.json')).status).toBe(404)
  })

  it('rejects when it cannot listen', async () => {
    // the socket path of the running server is taken
    const taken = createServer()
    await new Promise<void>((resolve) =>
      taken.listen(join(folder, 't.sock'), resolve),
    )
    const result = serveFolder(folder, join(folder, 't.sock'), () => null)

    await expect(result).rejects.toThrow()
    taken.close()
  })

  it('resolves with a server that listens', async () => {
    const listening = await serveFolder(
      folder,
      join(folder, 'u.sock'),
      () => null,
    )

    expect(listening.listening).toBe(true)
    listening.close()
  })
})
