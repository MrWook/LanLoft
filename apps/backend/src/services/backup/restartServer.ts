import type { FastifyInstance, FastifyReply } from 'fastify'

// The live updates go out in batches of a second, so the restart waits longer than that after the response, or the
// clients would lose the message that tells them to reload.
export const RESTART_DELAY_MS = 1500

// Closes the server and ends the process once the response is out and the live updates were flushed; the container's
// restart policy starts it again, now on the restored data.
export const scheduleRestart = (
  fastify: FastifyInstance,
  reply: FastifyReply,
  delayMs = RESTART_DELAY_MS,
): void => {
  const restart = () => {
    setTimeout(() => {
      fastify
        .close()
        .catch((error: unknown) => {
          fastify.log.error({ err: error }, 'Closing before the restart failed')
        })
        .finally(() => {
          process.exit(0)
        })
    }, delayMs)
  }
  if (reply.raw.writableFinished) {
    restart()
    return
  }
  reply.raw.once('finish', restart)
}
