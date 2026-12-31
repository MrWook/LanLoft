import { Type, type Static } from '@fastify/type-provider-typebox'
import { DOWNLOAD_URL_MAX_LENGTH } from './downloadUrl'

// the length of the column downloads.name
export const DOWNLOAD_NAME_MAX_LENGTH = 191

// the length of the column downloads.agentFileName
export const DOWNLOAD_AGENT_FILE_NAME_MAX_LENGTH = 255

export const createDownloadsBodySchema = Type.Object({
  // a download is either this file or the url below, the route checks that exactly one is given
  file: Type.Optional(
    Type.Ref('#multipartSharedSchema', {
      isFile: true,
    }),
  ),
  url: Type.Optional(
    Type.Object({
      value: Type.String({ maxLength: DOWNLOAD_URL_MAX_LENGTH }),
    }),
  ),
  // only for a link: the typed size in bytes and SHA-256 checksum, a file gets both computed and the route refuses them
  // with a file
  size: Type.Optional(Type.Object({ value: Type.String() })),
  checksum: Type.Optional(Type.Object({ value: Type.String() })),
  // A file the download agent lists as loose: the name and size it reported, a third source beside file and link. The
  // route checks the agent still reports it and refuses it together with a file, a link, a size or a checksum.
  agentFileName: Type.Optional(
    Type.Object({
      value: Type.String({ maxLength: DOWNLOAD_AGENT_FILE_NAME_MAX_LENGTH }),
    }),
  ),
  agentFileSize: Type.Optional(Type.Object({ value: Type.String() })),
  image: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
  // checked with the body, so a name the column can't hold is refused before the files are stored and hashed; at
  // least one character that is not whitespace, the route trims it
  name: Type.Object({
    value: Type.String({
      minLength: 1,
      maxLength: DOWNLOAD_NAME_MAX_LENGTH,
      pattern: '\\S',
    }),
  }),
  description: Type.Optional(
    Type.Object({
      value: Type.String(),
    }),
  ),
  // The id of a download category, empty for none. The route checks that the category exists.
  categoryId: Type.Optional(
    Type.Object({ value: Type.String({ pattern: '^\\d{0,10}$' }) }),
  ),
  // The name of a game of the party, empty for none. The route checks that the game exists.
  gameName: Type.Optional(
    Type.Object({
      value: Type.String({ maxLength: DOWNLOAD_NAME_MAX_LENGTH }),
    }),
  ),
  // a form field is text, a missing field counts as false
  isMustHave: Type.Optional(
    Type.Object({ value: Type.String({ pattern: '^(true|false)?$' }) }),
  ),
})

export const createDownloadsPayloadSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  filename: Type.Union([Type.String(), Type.Null()]),
  imageName: Type.String(),
})

export type CreateDownloadsBodySchema = Static<typeof createDownloadsBodySchema>
export type CreateDownloadsPayloadSchema = Static<
  typeof createDownloadsPayloadSchema
>
