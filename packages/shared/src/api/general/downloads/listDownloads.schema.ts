import { Type, type Static } from '@fastify/type-provider-typebox'

export const listDownloadsEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  filePath: Type.Union([Type.String(), Type.Null()]),
  imagePath: Type.String(),
  filename: Type.Union([Type.String(), Type.Null()]),
  imageName: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  url: Type.Union([Type.String(), Type.Null()]),
  // the stored bytes: computed for an upload, typed for a link
  size: Type.Union([Type.Number(), Type.Null()]),
  checksum: Type.Union([Type.String(), Type.Null()]),
  // in bytes, null when the file is missing on the disk
  fileSize: Type.Union([Type.Number(), Type.Null()]),
  // a download of a loose file of the agent's folder: only the agent serves it, so there is no file route behind it
  isAgentFile: Type.Boolean(),
  // The link to the copy the download agent keeps in the LAN: set while the agent is online and has the file ready
  lanUrl: Type.Union([Type.String(), Type.Null()]),
  // The agent's progress with the download, null for a download it does not fetch (an upload of its own folder included)
  lanStatus: Type.Union([
    Type.Object({
      status: Type.Union([
        Type.Literal('ready'),
        Type.Literal('fetching'),
        Type.Literal('failed'),
        Type.Literal('noSpace'),
      ]),
      // of the size, null while the size is unknown
      percent: Type.Union([Type.Number(), Type.Null()]),
    }),
    Type.Null(),
  ]),
  categoryId: Type.Union([Type.Number(), Type.Null()]),
  categoryName: Type.Union([Type.String(), Type.Null()]),
  // the place of the category in the list: an attendee cannot read the category list, so the page orders its sections by it
  categoryPosition: Type.Union([Type.Number(), Type.Null()]),
  // the game of the party the download belongs to
  gameName: Type.Union([Type.String(), Type.Null()]),
  isMustHave: Type.Boolean(),
  // how often it was fetched: null for whoever may not edit downloads
  fetchCount: Type.Union([Type.Number(), Type.Null()]),
})

export const listDownloadsQuerySchema = Type.Object({
  gameName: Type.Optional(Type.String({ minLength: 1 })),
})

export const listDownloadsPayloadSchema = Type.Array(listDownloadsEntry)

export type ListDownloadsEntry = Static<typeof listDownloadsEntry>
export type ListDownloadsPayloadSchema = Static<
  typeof listDownloadsPayloadSchema
>
