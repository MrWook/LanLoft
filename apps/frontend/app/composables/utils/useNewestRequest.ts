// A list reloads after a change of its own and on every live update, so two loads can overlap and their answers
// arrive in any order. Only the answer of the newest request is passed on, the older ones resolve undefined: an older
// answer arriving last would show the state before the change until the next message.
const useNewestRequest = () => {
  let newest = 0
  return async <Result>(
    request: () => Promise<Result>,
  ): Promise<Result | undefined> => {
    newest += 1
    const current = newest
    const result = await request()
    return current === newest ? result : undefined
  }
}

export default useNewestRequest
