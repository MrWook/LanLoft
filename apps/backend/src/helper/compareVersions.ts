const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-.*)?$/

const parseVersion = (version: string): number[] | null => {
  const match = VERSION_PATTERN.exec(version)
  if (!match) {
    return null
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

// null for anything but x.y.z (such as the 'dev' of a local build), so the caller doesn't claim an update; a
// pre-release suffix is ignored because the releases are compared by their number only
const compareVersions = (a: string, b: string): number | null => {
  const partsA = parseVersion(a)
  const partsB = parseVersion(b)
  if (!partsA || !partsB) {
    return null
  }
  for (let index = 0; index < partsA.length; index++) {
    const difference = partsA[index] - partsB[index]
    if (difference !== 0) {
      return difference
    }
  }
  return 0
}

export default compareVersions
