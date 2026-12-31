import {
  GAME_SERVER_POLL_INTERVAL_MS,
  queryGameServer,
} from '@repo/shared/src/gameServers/queryGameServer'
import { readConfig, USAGE, type AgentConfig } from './config'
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

log(
  `Polling the game servers for ${config.url} every ${GAME_SERVER_POLL_INTERVAL_MS / 1000} s`,
)
const tick = skipWhileRunning(() =>
  runRound(config, { fetch, query: queryGameServer, log }),
)
void tick()
setInterval(() => void tick(), GAME_SERVER_POLL_INTERVAL_MS)
