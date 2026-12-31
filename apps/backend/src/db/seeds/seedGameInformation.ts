import { MySql2Database } from 'drizzle-orm/mysql2'
import gameInformationTable from '@repo/shared/src/db/schema/independent/gameInformation'

export default async function seedGameInformation(db: MySql2Database) {
  await db
    .insert(gameInformationTable)
    .values([
      {
        name: 'Call of Duty 2',
        slug: 'call-of-duty-2',
        language: 'de',
        content:
          '# Call of Duty 2\nUm dies zu spielen muss im Lan Launcher ein key Generiert werden. \nDies kann man auf der Spiele Seite in der Linken unteren Ecke machen. \nDieser muss dann im Spiel in den Mehrspieler optionen eingegeben werden\n',
      },
      {
        name: 'Battlefield Bad Company 2',
        slug: 'battlefield-bad-company-2',
        language: 'de',
        content:
          '# Battlefield Bad Company 2\nUm sich mit dem Lan Master Server zu verbinden muss die Datei `D:\\LAN\\bfbc2\\local\\bfbc2.ini` bearbeiten werden.\nDort muss der Host auf `192.168.3.15` gesetzte werden.\nDanach kann das spiel gestartet werden. Im Spielmenü musst du dann auf Anmelden klicken und dort auf erstellen.\nHier musst du wie im normalen Spiel einen Account erstellen, wobei du fake daten verwenden kannst. Du musst sie dir nur für später merken\n',
      },
      {
        name: 'Battlefield 1942',
        slug: 'battlefield-1942',
        language: 'de',
        content:
          '# Battlefield 1942\nGebt als Server-IP folgende ein: \n192.168.3.15\n\nDie Installation schlägt bei manchen fehl, hier eine Anleitung um es trotzdem zum laufen zu bringen:\n\nDie Installation im ETI Launcher wird als inkomplett angezeigt.\nGehe in den Ordner, den du für den ETI Launcher als Installationspfad ausgewählt hast.\nGehe in den bf1942 Ordner und kopiere den Speicherort. \nSuche auf deinem PC nach "powershell", führe einen Rechtsklick aus und wähle "Als Administrator ausführen"\nGebe "cd" ein und führe einen Rechtsklick in dem Konsolenfenster aus (fügt den Speicherort der Installation ein)\n\nAls nächstes Starten wir das Spiel mit:\n.\\game_start.cmd .\\local 0 de test\n',
      },
      {
        name: 'Battlefield 3',
        slug: 'battlefield-3',
        language: 'de',
        content:
          '# Battlefield 3\n\nSpiel starten dann öffnet sich eine Konsole.\nZunächst muss man die Nummer drei auswählen. Dort wählt man seine Windows version.\nIm Anschluss zurück ins Hauptmenü der Konsole.\nDort wählt man die Nummer zwei und gibt als IP folgendes ein`192.168.3.15`.\nWenn man auf `enter` drückt öffnet sich der Browser für Battlelog. Dort klickt man auf registrieren. Dafür kann eine Fake E-Mail adresse benutzt werden.',
      },
      {
        name: 'Warcraft 3',
        slug: 'warcraft-3',
        language: 'de',
        content:
          '#Warcraft 3\n\nEs kann sein das es mehrfach gestartet werden muss.\nWenn es gestartet ist und dort ein Fenster aufgeht mit `Migration`, diesen erst gewähren lassen. Mit hoher Wahrscheinlichkeit schlägt die Migration fehl. Dann einfach auf `ignorieren` klicken und dann auf `ok`',
      },
    ])
    .execute()
}
