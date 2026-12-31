# Prepares a LanLoft party on Windows: fetches docker-compose.yml and .env.example of the newest release into the
# current folder when they are missing, and writes a .env with fresh secrets. Running it again keeps every value that is already set, so it
# never changes the passwords MariaDB was created with. Run it with
#   powershell -ExecutionPolicy Bypass -File setup.ps1
# The same file backs up and updates, as setup.sh does:
#   setup.ps1 update [version]   backs up, then switches to the newest release or the given version, with its
#                                docker-compose.yml
#   setup.ps1 backup             writes lanloft-backup-<date>.tar.gz of the database and the uploads
#   setup.ps1 restore <file>     replaces the database and the uploads with the ones of a backup
param(
  [string] $Command = '',
  [string] $Argument = ''
)
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 may still offer only TLS 1.0, which GitHub refuses
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$repositoryUrl = 'https://raw.githubusercontent.com/MrWook/LanLoft'
$releasesUrl = 'https://api.github.com/repos/MrWook/LanLoft/releases/latest'

function Show-Usage {
  Write-Host 'Usage: setup.ps1 [update [version] | backup | restore <file>]'
}

function Invoke-Setup {
  # the configs inlined in docker-compose.yml need Compose 2.23.1, an older one fails with a cryptic error; only a
  # warning, as the .env can be prepared before Docker is installed
  $composeVersion = try { (docker compose version --short 2>$null) -replace '^v', '' } catch { '' }
  if (-not $composeVersion) {
    Write-Host 'Warning: docker compose was not found. Install Docker Desktop before starting.'
  } elseif ([version]($composeVersion -replace '[^0-9.].*$', '') -lt [version]'2.23.1') {
    Write-Host "Warning: Docker Compose $composeVersion is too old, LanLoft needs 2.23.1 or newer. Update Docker Desktop first."
  }

  # the files come from the tag of the newest release, as main may already expect more than the images of that release
  # bring; without a release (no internet, or none yet) they come from main
  $release = try { (Invoke-RestMethod -UseBasicParsing $releasesUrl).tag_name -replace '^v', '' } catch { '' }
  foreach ($file in 'docker-compose.yml', '.env.example') {
    if (-not (Test-Path $file)) {
      Write-Host "Downloading $file"
      $fetched = $false
      if ($release) {
        try {
          Invoke-WebRequest -UseBasicParsing "$repositoryUrl/v$release/$file" -OutFile $file
          $fetched = $true
        } catch {
          $fetched = $false
        }
      }
      if (-not $fetched) {
        Invoke-WebRequest -UseBasicParsing "$repositoryUrl/main/$file" -OutFile $file
      }
    }
  }

  if (-not (Test-Path .env)) {
    # a fresh .env runs the newest release instead of latest, so a pull right before the party brings no surprise; an
    # update then switches it with `setup.ps1 update`
    $lines = Get-Content .env.example | ForEach-Object {
      if ($release -and $_ -eq 'LANLOFT_VERSION=latest') { "LANLOFT_VERSION=$release" } else { $_ }
    }
    [System.IO.File]::WriteAllLines((Join-Path (Get-Location) '.env'), [string[]] $lines)
  }

  # hex, so a secret needs no quoting in the .env
  function New-RandomHex([int] $length) {
    $bytes = New-Object byte[] $length
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return -join ($bytes | ForEach-Object { $_.ToString('x2') })
  }

  # the password only holds until the first login changes it, so it is shown only when this run sets it
  $adminPassword = if ((Get-Content .env) -contains 'ADMIN_INITIAL_PASSWORD=') { New-RandomHex 8 } else { '' }
  # fills in only the secrets that are still empty
  $secrets = @{
    'MYSQL_ROOT_PASSWORD=' = New-RandomHex 32
    'MYSQL_PASSWORD=' = New-RandomHex 32
    'JWT_SECRET=' = New-RandomHex 32
    'ADMIN_INITIAL_PASSWORD=' = $adminPassword
  }
  $lines = Get-Content .env | ForEach-Object {
    if ($secrets.ContainsKey($_)) { $_ + $secrets[$_] } else { $_ }
  }
  # without a byte order mark, which docker compose would read as part of the first name
  [System.IO.File]::WriteAllLines((Join-Path (Get-Location) '.env'), [string[]] $lines)

  $values = @{}
  Get-Content .env | Where-Object { $_ -match '^([A-Z_]+)=(.*)$' } | ForEach-Object { $values[$Matches[1]] = $Matches[2] }
  $port = if ($values['LANLOFT_PORT']) { $values['LANLOFT_PORT'] } else { '80' }
  # the adapter with a default gateway, as a VPN or a virtual machine brings adapters of its own
  $address = (Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
    Select-Object -First 1).IPv4Address.IPAddress |
    Select-Object -First 1
  if (-not $address) { $address = '<address of this machine>' }
  $url = "http://$address"
  if ($port -ne '80') { $url = "${url}:$port" }

  Write-Host ''
  Write-Host 'The .env is ready. Next:'
  Write-Host '  docker compose up -d --wait'
  Write-Host 'It returns once the page works, on the first start after a few minutes.'
  if ($adminPassword) {
    Write-Host "Then open $url and log in as admin with the password $adminPassword"
    Write-Host '(ADMIN_INITIAL_PASSWORD in .env). The first login asks for a new one.'
  } else {
    Write-Host "Then open $url. The ADMIN_INITIAL_PASSWORD in .env only works until the first login of admin"
    Write-Host 'changes it, and only on an empty database.'
  }
}

# a native command does not stop the script on a failure, so every call is checked
function Invoke-Docker {
  & docker @args
  if ($LASTEXITCODE -ne 0) {
    throw "docker $($args -join ' ') failed with exit code $LASTEXITCODE"
  }
}

# the backend must run, as the backup works through it
function Test-BackendRunning {
  return [bool] (docker compose ps --status running -q backend)
}

function Assert-BackendRunning {
  if (-not (Test-BackendRunning)) {
    Write-Host 'The backend is not running. Start LanLoft first with: docker compose up -d --wait'
    exit 1
  }
}

# asks for a typed yes, so a stray Enter does not replace the data of a party
function Confirm-Yes([string] $question) {
  $answer = Read-Host "$question Type yes to continue"
  if ($answer -ne 'yes') {
    Write-Host 'Cancelled.'
    exit 1
  }
}

# writes the backup into the current folder and returns its name; the name is UTC, as in the admin area
function New-Backup {
  $baseName = 'lanloft-backup-' + (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd-HHmm')
  $name = "$baseName.tar.gz"
  # a second backup within the same minute gets a number instead of replacing the first
  $number = 2
  while (Test-Path -LiteralPath $name) {
    $name = "$baseName-$number.tar.gz"
    $number++
  }
  # the output of docker goes to the console, or it would become part of the returned value
  Invoke-Docker compose exec -T backend node -r esbuild-register src/cli/createBackup.ts /tmp/lanloft-backup.tar.gz | Out-Host
  Invoke-Docker compose cp backend:/tmp/lanloft-backup.tar.gz (Join-Path (Get-Location) $name) | Out-Host
  Invoke-Docker compose exec -T backend rm -f /tmp/lanloft-backup.tar.gz | Out-Host
  return $name
}

function Invoke-Backup {
  Assert-BackendRunning
  $name = New-Backup
  Write-Host "Backup written to $name"
}

function Invoke-Restore([string] $file) {
  if (-not $file) {
    Show-Usage
    exit 1
  }
  if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
    Write-Host "The file $file does not exist."
    exit 1
  }
  Confirm-Yes "This replaces the database and the uploads with the ones of $file."
  # the backend stops for the restore, so no request writes into the tables the import drops and no session of before
  # outlives it, and the restore runs in a container of its own, so it also works while a backend that stopped on a
  # half-restored database keeps restarting
  $restorer = ''
  # a failure before the CLI starts (a full disk, a path Docker cannot read) replaced nothing, so the finally block
  # starts the backend again; once the CLI runs it decides, see below
  $isDataAtRisk = $false
  try {
    Invoke-Docker compose stop backend
    $restorer = Invoke-Docker compose run -d backend sleep infinity
    Invoke-Docker cp (Resolve-Path -LiteralPath $file).Path "${restorer}:/tmp/lanloft-restore.tar.gz"
    # docker cp leaves the copy to root, with the mode of the file
    Invoke-Docker exec -u root $restorer chmod 644 /tmp/lanloft-restore.tar.gz
    # the CLI names the reason when it refuses the backup, nothing was replaced then. Exit code 3 means it stopped after
    # it dropped the tables, which only a new restore of the same file repairs
    $isDataAtRisk = $true
    docker exec $restorer node -r esbuild-register src/cli/restoreBackup.ts /tmp/lanloft-restore.tar.gz
    $restoreExitCode = $LASTEXITCODE
  } finally {
    if ($restorer) {
      docker rm -f $restorer | Out-Null
    }
    if (-not $isDataAtRisk) {
      Write-Host 'The restore could not start. Nothing was replaced, starting LanLoft again.'
      docker compose up -d --wait
      if ($LASTEXITCODE -ne 0) {
        Write-Host 'LanLoft did not start, try: docker compose up -d --wait'
      }
    }
  }
  if ($restoreExitCode -eq 3) {
    # the backend stays stopped, it would only start on the half-restored database
    Write-Host "The restore stopped halfway, see the message above. Run it again with the same file: setup.ps1 restore $file"
    exit 1
  }
  Invoke-Docker compose up -d --wait
  if ($restoreExitCode -ne 0) {
    Write-Host 'The restore failed, see the message above. Nothing was replaced.'
    exit 1
  }
  Write-Host 'The backup is restored.'
}

function Invoke-Update([string] $version) {
  if (-not $version) {
    $version = try { (Invoke-RestMethod -UseBasicParsing $releasesUrl).tag_name } catch { '' }
    if (-not $version) {
      Write-Host 'Could not read the newest release from GitHub. Name the version: setup.ps1 update <version>'
      exit 1
    }
  }
  $version = $version -replace '^v', ''
  # the version goes into the .env, so it may only be a release number or latest
  # \z, as $ would also let a trailing newline through
  if ($version -notmatch '^(latest|\d+(\.\d+)*(-[0-9A-Za-z.-]+)?)\z') {
    Write-Host "$version is no version. Name a release like 1.4.0 or latest: setup.ps1 update <version>"
    exit 1
  }
  if (-not (Test-Path .env)) {
    Write-Host 'There is no .env here. Run setup.ps1 first.'
    exit 1
  }
  if (Test-BackendRunning) {
    $name = New-Backup
    Write-Host "Backup written to $name"
  } else {
    Write-Host 'Warning: the backend is not running, so there is no backup of the data before the update.'
    Confirm-Yes 'Update without a backup?'
  }
  # the compose file of the release, as a new version may need services, volumes or settings of it; latest has no tag,
  # so it takes main's. Fetched before anything changes, so a refusal leaves LanLoft as it is
  $composeRef = if ($version -eq 'latest') { 'main' } else { "v$version" }
  try {
    Invoke-WebRequest -UseBasicParsing "$repositoryUrl/$composeRef/docker-compose.yml" -OutFile docker-compose.yml.new
  } catch {
    Remove-Item -LiteralPath docker-compose.yml.new -ErrorAction SilentlyContinue
    Write-Host "The docker-compose.yml of $version could not be downloaded. Check the version and the internet connection."
    exit 1
  }
  $envPath = Join-Path (Get-Location) '.env'
  Copy-Item docker-compose.yml docker-compose.yml.before-update
  Move-Item -Force docker-compose.yml.new docker-compose.yml
  $before = @(Get-Content .env)
  # the line keeps its place, so the .env still reads like the template
  $lines = @($before | ForEach-Object { if ($_ -match '^LANLOFT_VERSION=') { "LANLOFT_VERSION=$version" } else { $_ } })
  if (-not ($before -match '^LANLOFT_VERSION=')) {
    $lines += "LANLOFT_VERSION=$version"
  }
  # without a byte order mark, which docker compose would read as part of the first name
  [System.IO.File]::WriteAllLines($envPath, [string[]] $lines)
  # a failed pull leaves the running images as they were, so the .env and the compose file go back to their version
  docker compose pull
  if ($LASTEXITCODE -ne 0) {
    [System.IO.File]::WriteAllLines($envPath, [string[]] $before)
    Move-Item -Force docker-compose.yml.before-update docker-compose.yml
    Write-Host "The images of $version could not be downloaded. LanLoft stays on the version it runs."
    exit 1
  }
  # the new compose file replaced the old one, edits included, so the old one stays for the organizer to look at
  Move-Item -Force docker-compose.yml.before-update docker-compose.yml.old
  Write-Host 'The previous docker-compose.yml is kept as docker-compose.yml.old. Carry over edits you made to it, e.g. the network range.'
  Invoke-Docker compose up -d --wait
  $running = docker compose exec -T backend printenv APP_VERSION
  Write-Host "LanLoft now runs version $running"
}

switch ($Command) {
  '' { Invoke-Setup }
  'update' { Invoke-Update $Argument }
  'backup' { Invoke-Backup }
  'restore' { Invoke-Restore $Argument }
  default { Show-Usage; exit 1 }
}
