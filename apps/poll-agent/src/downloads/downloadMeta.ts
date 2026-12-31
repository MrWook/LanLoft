import { join } from 'node:path'
import type { AgentWanted } from '@repo/shared/src/api/general/downloads/agent/agentWanted.schema'
import { Type, type Static } from 'typebox'
import { Value } from 'typebox/value'
import { META_NAME } from './fileNames'
import type { FolderFs } from './folderFs'

const downloadMetaSchema = Type.Object({
  // The download the folder was made for. Only a sidecar that names the id of its folder makes the folder the agent's,
  // so a folder somebody copied in from another LanLoft or another folder number is left alone.
  downloadId: Type.Integer(),
  source: Type.String(),
  // The checksum the LanLoft wanted, null for a download without one.
  checksum: Type.Union([Type.String(), Type.Null()]),
  // The SHA-256 of the finished file, null while it is being fetched.
  sha256: Type.Union([Type.String(), Type.Null()]),
  // The strong ETag or the Last-Modified the source answered the fetch with, sent as If-Range on a resume, so a file
  // the source replaced meanwhile comes whole instead of its tail behind the old bytes. Null when it sent neither.
  validator: Type.Union([Type.String(), Type.Null()]),
})
export type DownloadMeta = Static<typeof downloadMetaSchema>

export const buildMeta = (
  wanted: AgentWanted,
  sha256: string | null,
  validator: string | null = null,
): DownloadMeta => ({
  downloadId: wanted.downloadId,
  source: wanted.source,
  checksum: wanted.checksum?.toLowerCase() ?? null,
  sha256,
  validator,
})

// Whether the file next to the sidecar is the one the LanLoft wants now: a link edited to another address or an upload
// replaced under the same name leaves a file of the same name (and often size) that must be fetched again.
export const isMetaOf = (meta: DownloadMeta, wanted: AgentWanted): boolean =>
  meta.downloadId === wanted.downloadId &&
  meta.source === wanted.source &&
  meta.checksum === (wanted.checksum?.toLowerCase() ?? null)

export async function writeMeta(
  fs: Pick<FolderFs, 'writeFile'>,
  directory: string,
  meta: DownloadMeta,
): Promise<void> {
  await fs.writeFile(join(directory, META_NAME), JSON.stringify(meta))
}

// A missing or broken sidecar gives undefined, which counts as a file nobody vouches for.
export async function readMeta(
  fs: Pick<FolderFs, 'readFile'>,
  directory: string,
): Promise<DownloadMeta | undefined> {
  try {
    const parsed: unknown = JSON.parse(
      await fs.readFile(join(directory, META_NAME), 'utf8'),
    )
    return Value.Check(downloadMetaSchema, parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}
