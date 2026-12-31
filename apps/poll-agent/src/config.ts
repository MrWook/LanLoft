import { resolve } from 'node:path'
import { parseArgs } from 'node:util'

export interface DownloadsConfig {
  folder: string
  port: number
  publicUrl: string
}

export interface AgentConfig {
  url: string
  token: string
  poll: boolean
  downloads: DownloadsConfig | null
}

export const USAGE =
  'Usage: node lanloft-agent.mjs --url <url of the LanLoft> --token <agent token>\n' +
  '  [--no-poll] [--downloads --public-url <address of the agent in the LAN> [--folder <folder>] [--port <port>]]\n' +
  'or set LANLOFT_URL, LANLOFT_AGENT_TOKEN, LANLOFT_POLL, LANLOFT_DOWNLOADS, LANLOFT_FOLDER, LANLOFT_PORT and LANLOFT_PUBLIC_URL'

const DEFAULT_FOLDER = 'downloads'
const DEFAULT_PORT = 8080

const readFlag = (
  name: string,
  value: string | undefined,
  fallback: boolean,
): boolean => {
  if (value === undefined || value.trim() === '') {
    return fallback
  }
  const normalized = value.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true
  }
  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false
  }
  throw new Error(`${name} must be true or false, got ${value}`)
}

const readPort = (value: string | undefined): number => {
  if (value === undefined || value.trim() === '') {
    return DEFAULT_PORT
  }
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`The port must be a number from 1 to 65535, got ${value}`)
  }
  return port
}

export function readConfig(
  argv: string[],
  env: NodeJS.ProcessEnv,
): AgentConfig {
  const { values } = parseArgs({
    args: argv,
    options: {
      'url': { type: 'string' },
      'token': { type: 'string' },
      'poll': { type: 'boolean' },
      'downloads': { type: 'boolean' },
      'folder': { type: 'string' },
      'port': { type: 'string' },
      'public-url': { type: 'string' },
    },
    allowNegative: true,
  })
  const url = values.url ?? env.LANLOFT_URL
  // A token copied into an env file or a shell often brings a space or a line break along, which the header loses.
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
  // The existing command line only polls, so the poll is on unless it is switched off.
  const poll = values.poll ?? readFlag('LANLOFT_POLL', env.LANLOFT_POLL, true)
  const isDownloads =
    values.downloads ??
    readFlag('LANLOFT_DOWNLOADS', env.LANLOFT_DOWNLOADS, false)
  if (!poll && !isDownloads) {
    throw new Error('At least one of --poll and --downloads must be on')
  }
  // The routes are appended with a leading slash.
  const base = { url: url.replace(/\/$/, ''), token, poll }
  if (!isDownloads) {
    return { ...base, downloads: null }
  }
  const publicUrl = (values['public-url'] ?? env.LANLOFT_PUBLIC_URL)?.trim()
  if (!publicUrl) {
    throw new Error(
      'The option --public-url (or LANLOFT_PUBLIC_URL) is missing, the attendees reach the agent at that address',
    )
  }
  if (!/^https?:\/\//.test(publicUrl)) {
    throw new Error(
      `The public url must start with http:// or https://, got ${publicUrl}`,
    )
  }
  return {
    ...base,
    downloads: {
      folder: resolve(values.folder ?? env.LANLOFT_FOLDER ?? DEFAULT_FOLDER),
      port: readPort(values.port ?? env.LANLOFT_PORT),
      publicUrl: publicUrl.replace(/\/$/, ''),
    },
  }
}
