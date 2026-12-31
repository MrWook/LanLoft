import { expect, it, vi } from 'vitest'
import createServer from '../../createServer'
import buildBaseSet from './buildBaseSet'

vi.mock('./buildBaseSet', () => ({ default: vi.fn() }))

it('should wait for the running base set build before closing the database', async () => {
  let finishBuild: (() => void) | undefined
  vi.mocked(buildBaseSet).mockReturnValue(
    new Promise((resolve) => {
      finishBuild = () => {
        resolve([])
      }
    }),
  )
  const app = await createServer()
  const starting = app.partySimulation.start()
  await vi.waitFor(() => {
    expect(buildBaseSet).toHaveBeenCalledOnce()
  })

  let isClosed = false
  const closing = app.close().then(() => {
    isClosed = true
  })
  await new Promise((resolve) => {
    setTimeout(resolve, 50)
  })
  expect(isClosed).toBe(false)

  finishBuild?.()
  await starting
  await closing
  expect(isClosed).toBe(true)
  expect(app.partySimulation.status().running).toBe(false)
}, 30_000)
