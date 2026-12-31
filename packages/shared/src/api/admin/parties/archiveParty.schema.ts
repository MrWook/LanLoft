import { type Static, Type } from '@fastify/type-provider-typebox'

// The length of the varchar(255) column parties.name, which the archive fills from the setting name
export const PARTY_NAME_MAX_LENGTH = 255

// The next party: start and end are calendar days like the settings lanPartyStart and lanPartyEnd they replace.
// acceptOpenMoney confirms that the balances and unpaid orders the wipe deletes are lost.
export const archivePartyBodySchema = Type.Object({
  name: Type.String({ minLength: 1, maxLength: PARTY_NAME_MAX_LENGTH }),
  start: Type.String({ format: 'date' }),
  end: Type.String({ format: 'date' }),
  acceptOpenMoney: Type.Boolean(),
})

export const archivePartyPayloadSchema = Type.Object({ id: Type.Integer() })

export type ArchivePartyBody = Static<typeof archivePartyBodySchema>
export type ArchivePartyPayload = Static<typeof archivePartyPayloadSchema>
