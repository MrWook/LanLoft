import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import createServer from '../../createServer'
import buildBaseSet from './buildBaseSet'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

vi.mock('./buildBaseSet', () => ({ default: vi.fn() }))

// The server migrates its database on start, and two migrations of server_test at once (createServer.spec.ts runs
// beside this spec) deadlock, so this one boots on a database of its own.
let isolated: IsolatedDatabase

beforeAll(async () => {
  isolated = await createIsolatedDatabase()
  vi.stubEnv('APP_MYSQL_DATABASE', isolated.name)
}, ISOLATED_DATABASE_TIMEOUT)

afterAll(async () => {
  vi.unstubAllEnvs()
  await isolated.stop()
})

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
