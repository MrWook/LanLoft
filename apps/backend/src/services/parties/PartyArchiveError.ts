import type { ErrorCodes } from '../../fastify/errors/customErrors'

// The archive refuses inside its transaction, which rolls back on the throw; the route answers with the custom error
class PartyArchiveError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default PartyArchiveError
