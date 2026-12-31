// Calls onFlip whenever the agent's heartbeat turned from online to offline or back since the last call, which counts from an agent that is offline. The poll tells
// its owner after each of those changes, and the downloads page must drop or show the LAN links then.
export default function watchAgentOnline(
  isAgentOnline: () => boolean,
  onFlip: () => void,
): () => void {
  // the poll starts without a heartbeat, and the poll may not exist yet when this is made
  let wasOnline = false
  return () => {
    const isOnline = isAgentOnline()
    if (isOnline !== wasOnline) {
      wasOnline = isOnline
      onFlip()
    }
  }
}
