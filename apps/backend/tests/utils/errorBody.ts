// The body of an error answer: the HttpError schema of @fastify/sensible with the code a custom error adds. A spec
// reads it with `response.json<ErrorBody>()`, since `json()` alone returns `any`.
export interface ErrorBody {
  statusCode: number
  error: string
  message: string
  code?: string
}
