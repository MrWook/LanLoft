import { Type, type Static } from '@fastify/type-provider-typebox'
import { DOWNLOAD_URL_MAX_LENGTH } from '../downloadUrl'

export const agentDownloadReportBodySchema = Type.Object({
  roles: Type.Array(
    Type.Union([Type.Literal('poll'), Type.Literal('downloads')]),
    { maxItems: 2 },
  ),
  // The address of the agent's file server in the LAN, as configured with --public-url. The download links of the page
  // are built from it, so only an http(s) address is taken.
  publicUrl: Type.String({ pattern: '^https?://[^\\s]+$', maxLength: 2048 }),
  downloads: Type.Array(
    Type.Object({
      downloadId: Type.Integer(),
      status: Type.Union([
        Type.Literal('ready'),
        Type.Literal('fetching'),
        Type.Literal('failed'),
        Type.Literal('noSpace'),
      ]),
      bytes: Type.Integer({ minimum: 0 }),
      // What the entry was made for, the name, source and checksum of the wanted download, so the LanLoft counts it
      // only for the download as it is now and not for one an editor changed since the agent read it. The null comes
      // first, as AJV's coercion would turn a null into '' in a string branch tried before it. A link's name is the end of
      // its address, so it may be as long as the address.
      name: Type.String({ maxLength: DOWNLOAD_URL_MAX_LENGTH }),
      source: Type.String({ maxLength: 4096 }),
      checksum: Type.Union([Type.Null(), Type.String({ maxLength: 128 })]),
    }),
    { maxItems: 1000 },
  ),
  looseFiles: Type.Array(
    Type.Object({
      name: Type.String(),
      size: Type.Integer({ minimum: 0 }),
    }),
    { maxItems: 1000 },
  ),
  freeBytes: Type.Integer({ minimum: 0 }),
})
export type AgentDownloadReportBody = Static<
  typeof agentDownloadReportBodySchema
>
export type AgentDownloadStatus =
  AgentDownloadReportBody['downloads'][number]['status']
