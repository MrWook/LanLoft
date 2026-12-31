import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pluginHelmet from '@fastify/helmet'
import pluginStatic from '@fastify/static'
import setupFastify from '../../../tests/setup/setupFastify'
import createUploadHeaders from './uploadHeaders'

describe('upload headers', () => {
  let tempDir: string
  let assetsPath: string
  let uploadPath: string

  // served like src/fastify/plugins/index.ts does
  const setupApp = async () => {
    const app = await setupFastify()
    await app.register(pluginHelmet)
    await app.register(pluginStatic, {
      root: [assetsPath, uploadPath],
      prefix: '/public/',
      dotfiles: 'ignore',
      setHeaders: createUploadHeaders({
        uploadPath,
        imagesPath: path.join(uploadPath, 'images'),
      }),
    })
    return app
  }

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    assetsPath = path.join(tempDir, 'assets')
    uploadPath = path.join(tempDir, 'uploads')
    fs.mkdirSync(path.join(assetsPath, 'images'), { recursive: true })
    fs.mkdirSync(path.join(uploadPath, 'files'), { recursive: true })
    fs.mkdirSync(path.join(uploadPath, 'images'), { recursive: true })
    fs.mkdirSync(path.join(uploadPath, '.incoming'), { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it.each(['page.html', 'script.js', 'drawing.svg', 'setup.exe'])(
    'should send the upload %s as a download in a sandbox',
    async (filename) => {
      fs.writeFileSync(path.join(uploadPath, 'files', filename), 'content')
      const app = await setupApp()

      const response = await app.inject({ url: `/public/files/${filename}` })

      expect(response.statusCode).toBe(200)
      expect(response.headers['content-disposition']).toBe('attachment')
      expect(response.headers['content-security-policy']).toMatch(
        /default-src 'self'.*;sandbox$/,
      )
    },
  )

  it('should keep the attachment with a name a route set before sending the file', async () => {
    fs.writeFileSync(path.join(uploadPath, 'files', 'patch.zip'), 'zip')
    const app = await setupFastify()
    await app.register(pluginStatic, {
      root: uploadPath,
      serve: false,
      setHeaders: createUploadHeaders({
        uploadPath,
        imagesPath: path.join(uploadPath, 'images'),
      }),
    })
    app.get('/download', (_request, reply) =>
      reply
        .header('content-disposition', `attachment; filename="patch.zip"`)
        .sendFile('/files/patch.zip', uploadPath),
    )

    const response = await app.inject({ url: '/download' })

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="patch.zip"',
    )
  })

  it.each(['cover.png', 'photo.JPG', 'banner.webp'])(
    'should show the uploaded picture %s in a sandbox',
    async (filename) => {
      fs.writeFileSync(path.join(uploadPath, 'images', filename), 'image')
      const app = await setupApp()

      const response = await app.inject({ url: `/public/images/${filename}` })

      expect(response.statusCode).toBe(200)
      expect(response.headers['content-disposition']).toBeUndefined()
      expect(response.headers['content-security-policy']).toMatch(/;sandbox$/)
    },
  )

  it('should let the browser keep an uploaded image for good', async () => {
    fs.writeFileSync(
      path.join(uploadPath, 'images', 'logo-1a2b3c4d.png'),
      'png',
    )
    const app = await setupApp()

    const response = await app.inject({
      url: '/public/images/logo-1a2b3c4d.png',
    })

    expect(response.headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    )
  })

  // a download's name comes back once it was deleted
  it('should let the browser ask again for an uploaded file', async () => {
    fs.writeFileSync(path.join(uploadPath, 'files', 'cover.png'), 'png')
    const app = await setupApp()

    const response = await app.inject({ url: '/public/files/cover.png' })

    expect(response.headers['cache-control']).toBe('public, max-age=0')
  })

  it('should serve a shipped asset without a sandbox and keep it for a day', async () => {
    fs.writeFileSync(path.join(assetsPath, 'images', 'placeholder.png'), 'png')
    const app = await setupApp()

    const response = await app.inject({ url: '/public/images/placeholder.png' })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('png')
    expect(response.headers['content-security-policy']).not.toContain('sandbox')
    expect(response.headers['cache-control']).toBe('public, max-age=86400')
  })

  it('should prefer the asset over an upload of the same name', async () => {
    fs.writeFileSync(
      path.join(assetsPath, 'images', 'placeholder.png'),
      'asset',
    )
    fs.writeFileSync(
      path.join(uploadPath, 'images', 'placeholder.png'),
      'upload',
    )
    const app = await setupApp()

    const response = await app.inject({ url: '/public/images/placeholder.png' })

    expect(response.body).toBe('asset')
  })

  it('should not serve a file that is still arriving', async () => {
    fs.writeFileSync(path.join(uploadPath, '.incoming', 'some-id'), 'partial')
    const app = await setupApp()

    const response = await app.inject({ url: '/public/.incoming/some-id' })

    expect(response.statusCode).toBe(404)
  })
})
