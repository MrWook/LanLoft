// import sqlite3 from 'sqlite3'
// import { rmSync, writeFileSync } from 'node:fs'
// import util from 'util'
// import { exec } from 'child_process'
//
// const getEtiGames = async () => {
//   return new Promise(async (resolve) => {
//     const sqlliteFilePath = './game.db'
//     const etiResponse = await fetch(
//       'https://github.com/eti-lan/LANPage/raw/refs/heads/master/db/game.db',
//     )
//     const etiBuffer = await etiResponse.arrayBuffer()
//     writeFileSync(sqlliteFilePath, Buffer.from(etiBuffer))
//     const db = new sqlite3.Database(sqlliteFilePath)
//
//     db.all(
//       'SELECT game_id as gameId, game_title as gameName FROM games',
//       (error, rows) => {
//         rmSync(sqlliteFilePath)
//         resolve(rows)
//       },
//     )
//   })
// }
// const run = async () => {
//   const etiGames = await getEtiGames()
//   console.log(etiGames)
// }
//
// run()
import { readdir, rename } from 'fs/promises'
import { join } from 'path'

async function renameByIndex(folderA: string, folderB: string) {
  const filesA = await readdir(folderA)
  const filesB = await readdir(folderB)

  console.log(filesA, filesB)
  if (filesA.length !== filesB.length) {
    throw new Error("Folders don't have the same number of files")
  }

  // Sort to ensure consistent ordering
  filesA.sort()
  filesB.sort()

  for (let i = 0; i < filesA.length; i += 1) {
    const newName = filesA[i]
    const oldFilePath = join(folderB, filesB[i])
    const newFilePath = join(folderB, newName)

    await rename(oldFilePath, newFilePath)
  }
}

// eslint-disable-next-line @typescript-eslint/no-floating-promises
renameByIndex(
  './src/public/images/eti/etiAssetsInput',
  './src/public/images/eti/etiAssetsOutput',
)
