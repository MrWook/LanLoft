import { MySql2Database } from 'drizzle-orm/mysql2'
import gameInformationTable from '../schema/independent/gameInformation'

export default async function seedGameInformation(db: MySql2Database) {
  await db
    .insert(gameInformationTable)
    .values([
      {
        id: 1,
        name: 'Call of Duty 2',
        slug: 'call-of-duty-2',
        content:
          '# Call of Duty 2\nUm dies zu spielen muss im Lan Launcher ein key Generiert werden. \nDies kann man auf der Spiele Seite in der Linken unteren Ecke machen. \nDieser muss dann im Spiel in den Mehrspieler optionen eingegeben werden..\n',
        language: 'de',
        etiId: 'cod2',
      },
      {
        id: 2,
        name: 'Battlefield Bad Company 2',
        slug: 'battlefield-bad-company-2',
        content:
          '# Battlefield Bad Company 2\n\n\nUm sich mit dem Lan Master Server zu verbinden muss die Datei `D:\\LAN\\bfbc2\\local\\bfbc2.ini` bearbeiten werden.\n\nDort muss der Host auf `192.168.3.15` gesetzte werden.\n\nDanach kann das spiel gestartet werden. Im Spielmenü musst du dann auf Anmelden klicken und dort auf erstellen.\nHier musst du wie im normalen Spiel einen Account erstellen, wobei du fake daten verwenden kannst. Du musst sie dir nur für später merken2\n',
        language: 'de',
        etiId: 'bfbc2',
      },
      {
        id: 3,
        name: 'Battlefield 1942',
        slug: 'battlefield-1942',
        content:
          '# Battlefield 1942\nGebt als Server-IP folgende ein: \n`192.168.3.201`\nDie Installation schlägt bei manchen fehl, hier eine Anleitung um es trotzdem zum laufen zu bringen:\n\nDie Installation wird als inkomplett angezeigt.\nGehe in den Ordner, den du als Installationspfad ausgewählt hast.\nGehe in den bf1942 Ordner und kopiere den Speicherort. \nSuche auf deinem PC nach "powershell", führe einen Rechtsklick aus und wähle "Als Administrator ausführen"\nGebe "cd" ein und führe einen Rechtsklick in dem Konsolenfenster aus [fügt den Speicherort der Installation ein]\n\nAls nächstes Starten wir das Spiel mit:\n.\\game_start.cmd .\\local 0 de test',
        language: 'de',
        etiId: 'bf1942',
      },
      {
        id: 4,
        name: 'Battlefield 3 & 4',
        slug: 'battlefield-3',
        content:
          '# Battlefield 3 & 4\n\n## Custom Master Server Anleitung\n\n1. **Spiel starten:** Dadurch öffnet sich ein CMD-Fenster.\n2. **Serverwahl:** Gib `2` für die Option `Enter Battlelog IP-Address` ein.\n3. **IP-Adresse eingeben:** Tippe die Master-Server-IP `192.168.3.201` ein.\n4. **Battlelog-Zugang:** Drücke `Enter`. Dein Standardbrowser öffnet sich und zeigt das Battlelog an.\n5. **Registrierung:** \n   - Klicke auf `Anmelden` und dann auf `Registrieren`.\n   - Gib eine beliebige E-Mail-Adresse und ein einfaches, merkbares Passwort ein.\n   - **Hinweis:** Die E-Mail-Adresse wird nicht verifiziert und es werden keine E-Mails an diese Adresse gesendet.\n',
        language: 'de',
        etiId: 'bf3',
      },
      {
        id: 5,
        name: 'Warcraft 3',
        slug: 'warcraft-3',
        content:
          '#Warcraft 3\n\nEs kann sein das es mehrfach gestartet werden muss.\nWenn es gestartet ist und dort ein Fenster aufgeht mit `Migration`, diesen erst gewähren lassen. Mit hoher Wahrscheinlichkeit schlägt die Migration fehl. Dann einfach auf `ignorieren` klicken und dann auf `ok`\n\nWenn man neue Maps braucht oder spezifische maps braucht kann man diese sich hier runterladen [https://wc3maps.com/maps](https://wc3maps.com/maps)',
        language: 'de',
        etiId: 'wc3',
      },
      {
        id: 6,
        name: 'DC++',
        slug: 'DC++',
        content:
          '# Idioten-How2 für den Chatserver: DC++\n\nDamit ihr mit anderen Nutzern auf der LAN chatten und eure selbstgedrehten Videos/Fotos tauschen könnt hier eine Anleitung, wie ihr euch zu dem Chatserver verbindet.\n\n## Installation:\n\nUm auf den Chatserver zuzugreifen müsst ihr euch die Client-Software herunterladen. \nDas "Original" DC++ funktioniert bei den meisten am Besten:\n\n[Download DC++](/public/files/DCPlusPlus-0.883.exe)\n\n\nDa es die wenigsten Probleme mit DC++ gibt empfehlen wir diesen Client als erstes zu testen und ORDENTLICH zu konfigurieren.\n\n\n## Konfiguration:\nSolltet ihr von eurer Firewall gefragt werden, ob der Client durch darf müsst ihr dies natürlich erlauben. Keine Angst, das LAN ist nach und von außen von einer Firewall geschützt.\n\n\n\nEgal welchen Client ihr Nutzt, als erstes gebt ihr euch einen Nickname!\n ![nick.png](/public/files/enterNickname.png)\nWählt eure LAN-Karte aus [gerade mit mehreren LAN-Geräten ist das nicht unwichtig] und sucht danach die "Connection Settings" bzw. "Verbindungseinstellungen". Dort klickt ihr euch durch, bis ihr eine "Aktive Verbindung" einstellen könnt.\n![mode.png](/public/files/activeMode.png)\n\n\n## Verbindung\n\nDie IP des Servers, 192.168.3.150, tragt ihr am Besten in den Favoriten ein [Symbol mit Sternchen].\n\n![adress.png](/public/files/address.png)\n\nIn Regel gibt der Server eine Meldung aus, sollte es nicht geklappt haben. Bekommt ihr aber einen Timeout ist das wahrscheinlichste Szenario, dass der DC Server gerade nicht an ist. Sollte es bei eurem Sitznachbarn funktionieren überprüft eure Settings gewissenhaft.',
        language: 'de',
      },
      {
        id: 7,
        name: 'Call of Duty 4 Modern Warfare',
        slug: 'Call-of-Duty-4-Modern-Warfare',
        content:
          '# Call of Duty 4 Modern Warfare\nZunächst einmal muss das spiel installiert und einmal gestartet worden sein, wobei ihr euch ein eigenes Profil angelegt habt.\nUm level 55 für die Lan zu sein kann man sich [hier](/static/markdown/2b74ba84-e789-432d-8698-d2ee1e4eb983.zip) ein Profile und key code runterladen.\nDen Content von `userName` in folgenden Pfad werfen `YOUR_PATH\\cod4\\local\\players\\profiles\\YOUR_PROFILE_NAME`.\nDen keycode könnt kann man im Spiel unter `Einstellungen/Multiplayer Einstellungen` hinterlegen \n\n Bei Start problemen: Es muss zwingend ein Mikrofon angeschlossen sein.',
        language: 'de',
        etiId: 'cod4',
      },
      {
        id: 8,
        name: 'Call of Duty 6 Modern Warfare 2',
        slug: 'Call-of-Duty-6-Modern-Warfare-2',
        content:
          '# Call Of Duty 6 Modern Warfare 2  \n\n\nUm alle Freischaltungen zu haben, einmal im Menü auf Barracks gehen und dort kann man "unlock all" klicken.\nWenn ihr die Auflösung nicht ändern könnt, weil das Spiel dabei abschmiert, könnt ihr in `YOUR_PATH\\cod6\\local\\players\\iw4x_config.cfg` den Eintrag `seta r_mode "2560x1440"` so editieren wie ihr eure config braucht.\n',
        language: 'de',
        etiId: 'cod6',
      },
      {
        id: 9,
        name: 'C&C Generals Zero:Hour',
        slug: 'CandC-Generals-Zero:Hour',
        content:
          '# C&C Generals Zero:Hour\n\nWenn ihr einen DirectX Fehler beim starten habt und eine AMD Grafikkarte gibt es ein Problem mit den Treibern. Dafür müsst ihr folgende zwei Dateien aus dem Spieleverzeichnis löschen. `YOUR_PATH/cncgen/local/dbghelp.dll` und `YOUR_PATH/cncgen/local/ZeroHour/dbghelp.dll`',
        language: 'de',
        etiId: 'cncgen',
      },
      {
        id: 10,
        name: 'RenegadeX',
        slug: 'RenegadeX',
        content:
          '#RenegadeX \n\n## Spielername\nDen Multiplayer Spielername kann man im launcher oben links über Servern ändern.\n\n## Multiplayer server\nAufgrund bestimmter Einschränkungen werden die Server nicht in der allgemeinen Serverliste angezeigt. Um sie zu erreichen, ist eine manuelle Eingabe erforderlich:\n\n1. Im Launcher die Option Single Player auswählen.\n2. Zum Mehrspieler-Browser navigieren.\n3. Die IP-Adresse und den Port des gewünschten Servers eingeben.\n\nEine Übersicht der verfügbaren Server befindet sich [hier](/gaming/server).\n',
        language: 'de',
      },
      {
        id: 11,
        name: 'Counter Strike 1.6',
        slug: 'Counter-Strike-1.6',
        content:
          '# Counter Strike 1.6\n\nMit der ETI version landet der Server nicht in der Browser liste diese muss mit der console aufgerufen werden. `connect 192.168.3.225:27015`.\n\nUm die Fun maps schneller runterzuladen gibt es [hier](/downloads) die Dateien die man unter folgenden ordner packen muss: `YOUR_PATH\\goldsrc\\local\\ls-cs16\\cstrike_downloads`',
        language: 'de',
        etiId: 'goldsrc',
      },
      {
        id: 12,
        name: 'Worms World Party',
        slug: 'worm-world-party',
        content:
          '# Worms World Party\n\n Wenn das Rendering kaputt ist, deaktiviere die Vollbildoptimierungen für die exe',
        language: 'de',
        etiId: 'worms',
      },
      {
        id: 13,
        name: 'Mordhau',
        slug: 'mordhau',
        content:
          '# Mordhau\n\n1. Master Server starten\n2. Dedicated Server Config.ini anpassen\nHier muss die jeweilige IP angepasst werden (nicht 127.0.0.1 oder 0.0.0.0)\nPfad `LAN\\mordhau\\server\\gameserver\\Mordhau\\Binaries\\Win64\\config.ini`\n```\nName=MordhauDedicated\nMaster=http://ip-adresse-master-server:3333/\nServer=IP-Adresse-GameServer\n```\n\n3. Server starten\n`MordhauServer-Win64-Shipping.exe FFA_ThePit -log -Port=7769 -QueryPort=27020 -Beaconport=15001`\nSo sollte das dann ausschauen wenn der Server fertig gestartet ist.\n![mordhauserver.png](/public/files/mordhauserver.png)\n( Siehe Screenshot: Gamesession successfully created + Log Einträge im Master Server)\n\n4. Mordhau Client\nOben Links muss der Nickname im Hauptmenü sichtbar sein.\nIm Serverbrowser den maximal Ping auf 999 stellen und dann sollte der Server sichtbar sein\nMordhau Server Config für MapRotate, ServerName, Passwort usw findest du hier:\n`LAN\\mordhau\\server\\gameserver\\Mordhau\\Saved\\Config\\WindowsServer\\Game.ini `\n',
        language: 'de',
        etiId: 'mordhau',
      },
    ])
    .execute()
}
