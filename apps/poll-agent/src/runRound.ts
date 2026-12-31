import type { AgentReportBody } from '@repo/shared/src/api/gaming/gameServer/agent/agentReport.schema'
import type { AgentServersPayload } from '@repo/shared/src/api/gaming/gameServer/agent/agentServers.schema'
import type { queryGameServer } from '@repo/shared/src/gameServers/queryGameServer'
import type { AgentConfig } from './config'
import {
  describeError,
  describeFailure,
  LANLOFT_REDIRECT,
  REQUEST_TIMEOUT_MS,
} from './requestHelpers'

export interface RoundDeps {
  fetch: typeof fetch
  query: typeof queryGameServer
  log: (line: string) => void
}

const AGENT_PATH = '/api/gaming/game-server/agent'

// Never throws: the agent keeps running through an unreachable LanLoft and tries again next round.
export async function runRound(
  config: AgentConfig,
  deps: RoundDeps,
): Promise<void> {
  const authorization = `Bearer ${config.token}`
  try {
    const serversPath = `${AGENT_PATH}/servers`
    const serversResponse = await deps.fetch(`${config.url}${serversPath}`, {
      headers: { Authorization: authorization },
      redirect: LANLOFT_REDIRECT,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!serversResponse.ok) {
      deps.log(
        describeFailure(
          'Fetching the servers',
          serversResponse,
          config.url,
          serversPath,
        ),
      )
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
    const reportPath = `${AGENT_PATH}/report`
    const reportResponse = await deps.fetch(`${config.url}${reportPath}`, {
      method: 'POST',
      redirect: LANLOFT_REDIRECT,
      headers: {
        'Authorization': authorization,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!reportResponse.ok) {
      deps.log(
        describeFailure(
          'Sending the report',
          reportResponse,
          config.url,
          reportPath,
        ),
      )
      return
    }
    const answering = results.filter((result) => result.online).length
    deps.log(`${answering}/${results.length} servers answer`)
  } catch (error) {
    deps.log(`The round failed: ${describeError(error)}`)
  }
}
