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
      // the same guides in English, so both languages start ready; a game's entries share its slug
      {
        id: 14,
        name: 'Call of Duty 2',
        slug: 'call-of-duty-2',
        content:
          '# Call of Duty 2\nTo play it, generate a key in the LAN launcher. \nYou do that on the games page, in the bottom left corner. \nThen enter the key in the game, in the multiplayer options.\n',
        language: 'en',
        etiId: 'cod2',
      },
      {
        id: 15,
        name: 'Battlefield Bad Company 2',
        slug: 'battlefield-bad-company-2',
        content:
          '# Battlefield Bad Company 2\n\n\nTo connect to the LAN master server, edit the file `D:\\LAN\\bfbc2\\local\\bfbc2.ini`.\n\nSet the host there to `192.168.3.15`.\n\nThen start the game. In the game menu, click Log in and then Create.\nCreate an account like in the normal game; you can use fake data. You only have to remember it for later.\n',
        language: 'en',
        etiId: 'bfbc2',
      },
      {
        id: 16,
        name: 'Battlefield 1942',
        slug: 'battlefield-1942',
        content:
          '# Battlefield 1942\nEnter this server IP: \n`192.168.3.201`\nFor some, the installation fails. Here is how to get it running anyway:\n\nThe installation is shown as incomplete.\nGo to the folder you chose as the installation path.\nGo into the bf1942 folder and copy its location. \nSearch your PC for "powershell", right-click it and choose "Run as administrator".\nType "cd " and right-click into the console window [this pastes the location of the installation].\n\nNext, start the game with:\n.\\game_start.cmd .\\local 0 de test',
        language: 'en',
        etiId: 'bf1942',
      },
      {
        id: 17,
        name: 'Battlefield 3 & 4',
        slug: 'battlefield-3',
        content:
          '# Battlefield 3 & 4\n\n## Custom master server guide\n\n1. **Start the game:** a CMD window opens.\n2. **Choose the server:** enter `2` for the option `Enter Battlelog IP-Address`.\n3. **Enter the IP address:** type the master server IP `192.168.3.201`.\n4. **Battlelog access:** press `Enter`. Your default browser opens and shows the Battlelog.\n5. **Registration:** \n   - Click `Log in` and then `Register`.\n   - Enter any email address and a simple password you can remember.\n   - **Note:** the email address is not verified and no emails are sent to it.\n',
        language: 'en',
        etiId: 'bf3',
      },
      {
        id: 18,
        name: 'Warcraft 3',
        slug: 'warcraft-3',
        content:
          '# Warcraft 3\n\nYou may have to start it several times.\nWhen it has started and a window about a `Migration` opens, let it run first. The migration will most likely fail. Then just click `Ignore` and then `OK`.\n\nIf you need new or specific maps, you can download them here: [https://wc3maps.com/maps](https://wc3maps.com/maps)',
        language: 'en',
        etiId: 'wc3',
      },
      {
        id: 19,
        name: 'DC++',
        slug: 'DC++',
        content:
          '# How to use the chat server: DC++\n\nTo chat with the other attendees of the LAN and share your own videos/photos, here is how to connect to the chat server.\n\n## Installation:\n\nTo reach the chat server, download the client software. \nThe "original" DC++ works best for most people:\n\n[Download DC++](/public/files/DCPlusPlus-0.883.exe)\n\n\nAs DC++ causes the fewest problems, we recommend trying this client first and configuring it PROPERLY.\n\n\n## Configuration:\nIf your firewall asks whether to let the client through, allow it, of course. Don\'t worry, a firewall protects the LAN from the outside.\n\n\n\nWhichever client you use, first give yourself a nickname!\n ![nick.png](/public/files/enterNickname.png)\nPick your network card [this matters especially with several network devices] and then look for the "Connection Settings". Click through them until you can set an "Active connection".\n![mode.png](/public/files/activeMode.png)\n\n\n## Connection\n\nBest add the IP of the server, 192.168.3.150, to your favourites [the symbol with the star].\n\n![adress.png](/public/files/address.png)\n\nUsually the server shows a message if it didn\'t work. If you get a timeout, the most likely reason is that the DC server isn\'t running right now. If it works for the person next to you, check your settings carefully.',
        language: 'en',
      },
      {
        id: 20,
        name: 'Call of Duty 4 Modern Warfare',
        slug: 'Call-of-Duty-4-Modern-Warfare',
        content:
          "# Call of Duty 4 Modern Warfare\nFirst, install the game and start it once, creating a profile of your own.\nTo be level 55 for the LAN, you can download a profile and key code [here](/static/markdown/2b74ba84-e789-432d-8698-d2ee1e4eb983.zip).\nPut the content of `userName` into the path `YOUR_PATH\\cod4\\local\\players\\profiles\\YOUR_PROFILE_NAME`.\nYou can enter the key code in the game under `Options/Multiplayer Options`. \n\n If it doesn't start: a microphone has to be plugged in.",
        language: 'en',
        etiId: 'cod4',
      },
      {
        id: 21,
        name: 'Call of Duty 6 Modern Warfare 2',
        slug: 'Call-of-Duty-6-Modern-Warfare-2',
        content:
          '# Call Of Duty 6 Modern Warfare 2  \n\n\nTo unlock everything, go to Barracks in the menu once and click "unlock all" there.\nIf you can\'t change the resolution because the game crashes when you do, edit the entry `seta r_mode "2560x1440"` in `YOUR_PATH\\cod6\\local\\players\\iw4x_config.cfg` to the resolution you need.\n',
        language: 'en',
        etiId: 'cod6',
      },
      {
        id: 22,
        name: 'C&C Generals Zero:Hour',
        slug: 'CandC-Generals-Zero:Hour',
        content:
          '# C&C Generals Zero:Hour\n\nIf you get a DirectX error on start and have an AMD graphics card, there is a problem with the drivers. Delete these two files from the game folder: `YOUR_PATH/cncgen/local/dbghelp.dll` and `YOUR_PATH/cncgen/local/ZeroHour/dbghelp.dll`',
        language: 'en',
        etiId: 'cncgen',
      },
      {
        id: 23,
        name: 'RenegadeX',
        slug: 'RenegadeX',
        content:
          "# RenegadeX \n\n## Player name\nYou can change the multiplayer player name in the launcher at the top left, above Servers.\n\n## Multiplayer servers\nDue to certain restrictions, the servers don't show up in the general server list. To reach them, enter them by hand:\n\n1. Choose the Single Player option in the launcher.\n2. Go to the multiplayer browser.\n3. Enter the IP address and the port of the server.\n\nYou find a list of the available servers [here](/gaming/server).\n",
        language: 'en',
      },
      {
        id: 24,
        name: 'Counter Strike 1.6',
        slug: 'Counter-Strike-1.6',
        content:
          "# Counter Strike 1.6\n\nWith the ETI version, the server doesn't show up in the browser list, so connect to it in the console: `connect 192.168.3.225:27015`.\n\nTo download the fun maps faster, you find the files [here](/downloads). Put them into this folder: `YOUR_PATH\\goldsrc\\local\\ls-cs16\\cstrike_downloads`",
        language: 'en',
        etiId: 'goldsrc',
      },
      {
        id: 25,
        name: 'Worms World Party',
        slug: 'worm-world-party',
        content:
          '# Worms World Party\n\n If the rendering is broken, turn off the fullscreen optimizations for the exe.',
        language: 'en',
        etiId: 'worms',
      },
      {
        id: 26,
        name: 'Mordhau',
        slug: 'mordhau',
        content:
          "# Mordhau\n\n1. Start the master server\n2. Adjust the dedicated server's Config.ini\nSet the respective IP here (not 127.0.0.1 or 0.0.0.0)\nPath `LAN\\mordhau\\server\\gameserver\\Mordhau\\Binaries\\Win64\\config.ini`\n```\nName=MordhauDedicated\nMaster=http://ip-adresse-master-server:3333/\nServer=IP-Adresse-GameServer\n```\n\n3. Start the server\n`MordhauServer-Win64-Shipping.exe FFA_ThePit -log -Port=7769 -QueryPort=27020 -Beaconport=15001`\nThis is what it should look like once the server has started.\n![mordhauserver.png](/public/files/mordhauserver.png)\n( See the screenshot: Gamesession successfully created + log entries in the master server)\n\n4. Mordhau client\nThe nickname has to be visible at the top left of the main menu.\nSet the maximum ping in the server browser to 999, and the server should show up.\nYou find the Mordhau server config for MapRotate, ServerName, password etc. here:\n`LAN\\mordhau\\server\\gameserver\\Mordhau\\Saved\\Config\\WindowsServer\\Game.ini `\n",
        language: 'en',
        etiId: 'mordhau',
      },
    ])
    .execute()
}
