import { parseArgs } from 'node:util'

export interface AgentConfig {
  url: string
  token: string
}

export const USAGE =
  'Usage: node lanloft-poll-agent.mjs --url <url of the LanLoft> --token <agent token>\n' +
  'or set LANLOFT_URL and LANLOFT_AGENT_TOKEN'

export function readConfig(
  argv: string[],
  env: NodeJS.ProcessEnv,
): AgentConfig {
  const { values } = parseArgs({
    args: argv,
    options: {
      url: { type: 'string' },
      token: { type: 'string' },
    },
  })
  const url = values.url ?? env.LANLOFT_URL
  // a token copied into an env file or a shell often brings a space or a line break along, which the header loses
  const token = (values.token ?? env.LANLOFT_AGENT_TOKEN)?.trim()
  if (!url) {
    throw new Error('The option --url (or LANLOFT_URL) is missing')
  }
  if (!token) {
    throw new Error('The option --token (or LANLOFT_AGENT_TOKEN) is missing')
  }
  if (!/^https?:\/\//.test(url)) {
    throw new Error(`The url must start with http:// or https://, got ${url}`)
  }
  // the routes are appended with a leading slash
  return { url: url.replace(/\/$/, ''), token }
}
