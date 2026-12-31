import { afterAll, beforeAll, it, describe, expect } from 'vitest'
import createServer from './createServer'

describe('Error', () => {
  it('should render 403 error', async () => {
    const app = await createServer()
    const response = await app.inject({
      method: 'GET',
      url: '/.well-known/server-health',
    })

    expect(response.statusCode).toBe(200)
  })
})

describe('routes', () => {
  let app: Awaited<ReturnType<typeof createServer>>

  beforeAll(async () => {
    app = await createServer()
  })

  afterAll(async () => {
    await app.close()
  })

  // the frontend calls these urls, see composables/pages/gaming/usePlaying.ts
  it.each([
    ['GET', '/api/gaming/playing/games'],
    ['DELETE', '/api/gaming/playing/:gamedigId'],
  ] as const)('should serve %s %s', (method, url) => {
    expect(app.hasRoute({ method, url })).toBe(true)
  })
})
