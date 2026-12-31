import {
  GAME_SERVER_POLL_INTERVAL_MS,
  queryGameServer,
} from '@repo/shared/src/gameServers/queryGameServer'
import { readConfig, USAGE, type AgentConfig } from './config'
import { runDownloadRound } from './downloads/runDownloadRound'
import { nodeFs } from './downloads/folderFs'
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
  startRole(() =>
    runDownloadRound(config, { fetch, fs: nodeFs, log, now: Date.now }),
  )
}
