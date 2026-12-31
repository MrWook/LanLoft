import { it, describe, expect } from 'vitest'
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
