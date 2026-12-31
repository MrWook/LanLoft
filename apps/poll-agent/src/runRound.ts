import type { AgentReportBody } from '@repo/shared/src/api/gaming/gameServer/agent/agentReport.schema'
import type { AgentServersPayload } from '@repo/shared/src/api/gaming/gameServer/agent/agentServers.schema'
import type { queryGameServer } from '@repo/shared/src/gameServers/queryGameServer'
import type { AgentConfig } from './config'

export interface RoundDeps {
  fetch: typeof fetch
  query: typeof queryGameServer
  log: (line: string) => void
}

const AGENT_PATH = '/api/gaming/game-server/agent'

// fetch waits for an answer without end, so one request a proxy or a half-open connection never answers would hold
// the round for good, and skipWhileRunning would skip every round after it without a log line. Well below the time
// after which the LanLoft shows the agent as offline, so a hung request is logged long before that.
const REQUEST_TIMEOUT_MS = 20_000

const describeFailure = (step: string, response: Response) =>
  response.status === 401
    ? 'The token is wrong or no longer set, generate one in the settings of the LanLoft'
    : `${step} failed with status ${response.status}`

// fetch only says "fetch failed", the reason (ECONNREFUSED, a DNS error) is its cause
const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error)
  }
  return error.cause instanceof Error
    ? `${error.message} (${error.cause.message})`
    : error.message
}

// Never throws: the agent keeps running through an unreachable LanLoft and tries again next round.
export async function runRound(
  config: AgentConfig,
  deps: RoundDeps,
): Promise<void> {
  const authorization = `Bearer ${config.token}`
  try {
    const serversResponse = await deps.fetch(
      `${config.url}${AGENT_PATH}/servers`,
      {
        headers: { Authorization: authorization },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    )
    if (!serversResponse.ok) {
      deps.log(describeFailure('Fetching the servers', serversResponse))
      return
    }
    const servers = (await serversResponse.json()) as AgentServersPayload
    const results = await Promise.all(
      servers.map(async (server) => ({
        ...(await deps.query(server)),
        gamedigId: server.gamedigId,
        ip: server.ip,
        port: server.port,
      })),
    )
    // GameDig types a player's raw as an object, which JSON sends as the record the schema expects
    const body: AgentReportBody = {
      results: results as AgentReportBody['results'],
    }
    const reportResponse = await deps.fetch(
      `${config.url}${AGENT_PATH}/report`,
      {
        method: 'POST',
        headers: {
          'Authorization': authorization,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    )
    if (!reportResponse.ok) {
      deps.log(describeFailure('Sending the report', reportResponse))
      return
    }
    const answering = results.filter((result) => result.online).length
    deps.log(`${answering}/${results.length} servers answer`)
  } catch (error) {
    deps.log(`The round failed: ${describeError(error)}`)
  }
}
