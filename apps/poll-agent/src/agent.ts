import {
  GAME_SERVER_POLL_INTERVAL_MS,
  queryGameServer,
} from '@repo/shared/src/gameServers/queryGameServer'
import { readConfig, USAGE, type AgentConfig } from './config'
import { runDownloadRound } from './downloads/runDownloadRound'
import { serveFolder } from './downloads/serveFolder'
import { nodeFs } from './downloads/folderFs'
import { describeError } from './requestHelpers'
import { runRound } from './runRound'
import { skipWhileRunning } from './skipWhileRunning'

const log = (line: string) => {
  console.log(`${new Date().toISOString()} ${line}`)
}

let config: AgentConfig
try {
  config = readConfig(process.argv.slice(2), process.env)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  console.error(USAGE)
  process.exit(1)
}

// Each role has its own guard, so a slow fetch of a big file never holds back the poll of the game servers.
const startRole = (round: () => Promise<void>) => {
  const tick = skipWhileRunning(round)
  void tick()
  setInterval(() => void tick(), GAME_SERVER_POLL_INTERVAL_MS)
}

if (config.poll) {
  log(
    `Polling the game servers for ${config.url} every ${GAME_SERVER_POLL_INTERVAL_MS / 1000} s`,
  )
  startRole(() => runRound(config, { fetch, query: queryGameServer, log }))
}
if (config.downloads) {
  log(
    `Fetching the downloads of ${config.url} into ${config.downloads.folder} every ${GAME_SERVER_POLL_INTERVAL_MS / 1000} s`,
  )
  // The round fills the map, the file server reads it for the ETag.
  const checksums = new Map<number, string>()
  const { downloads } = config
  serveFolder(
    downloads.folder,
    downloads.port,
    (id) => checksums.get(id) ?? null,
  )
    .then(() => {
      log(`Serving the downloads on port ${downloads.port}`)
      startRole(() =>
        runDownloadRound(config, {
          fetch,
          fs: nodeFs,
          log,
          now: Date.now,
          checksums,
        }),
      )
    })
    .catch((error: unknown) => {
      // The poll role keeps running, only the downloads cannot start.
      log(
        `The file server could not listen on port ${downloads.port}: ${describeError(error)}`,
      )
    })
}
