import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import {
  acquireRestoreLock,
  releaseRestoreLock,
} from '../../services/backup/restoreLock'
import restoreGuard from './restoreGuard'
import type { ErrorBody } from '~/tests/utils/errorBody'

describe('restoreGuard plugin', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    await app.register(restoreGuard)
    app.get('/thing', { config: { name: 'thingList' } }, async () => ({
      ok: true,
    }))
    app.post('/thing', { config: { name: 'thingCreate' } }, async () => ({
      ok: true,
    }))
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  afterEach(() => {
    releaseRestoreLock()
  })

  it('should let a write through while no restore runs', async () => {
    const response = await app.inject({ method: 'POST', url: '/thing' })

    expect(response.statusCode).toBe(200)
  })

  it('should refuse a write with restoreRunning while a restore runs', async () => {
    acquireRestoreLock()

    const response = await app.inject({ method: 'POST', url: '/thing' })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('restoreRunning')
  })

  it('should still answer a read while a restore runs', async () => {
    acquireRestoreLock()

    const response = await app.inject({ method: 'GET', url: '/thing' })

    expect(response.statusCode).toBe(200)
  })
})
