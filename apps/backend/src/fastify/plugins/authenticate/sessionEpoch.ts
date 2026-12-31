import crypto from 'node:crypto'
import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import ServerSecretsRepository from '../../../db/repository/ServerSecrets'

// The row of serverSecrets that every session token names. A restore writes a new one, so the tokens issued before it
// end even for the users the restored database still holds: their rights, password and group come from the backup,
// and a token of after the backup must not carry them back.
export const SESSION_EPOCH_NAME = 'sessionEpoch'

export const createSessionEpoch = () => crypto.randomBytes(16).toString('hex')

// Null until the server loaded it, which only the specs that build a route on its own never do: their tokens carry no
// epoch and are not checked against one.
let currentEpoch: string | null = null

export const getSessionEpoch = () => currentEpoch

export const setSessionEpoch = (epoch: string | null) => {
  currentEpoch = epoch
}

const sessionEpochPlugin: FastifyPluginAsync = async (fastify) => {
  const epoch = await new ServerSecretsRepository(fastify.db).findOrCreate(
    SESSION_EPOCH_NAME,
    createSessionEpoch,
  )
  setSessionEpoch(epoch)
}

export default fastifyPlugin(sessionEpochPlugin)
