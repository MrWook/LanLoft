# Prepares a LanLoft party on Windows: fetches docker-compose.yml and .env.example into the current folder when they
# are missing, and writes a .env with fresh secrets. Running it again keeps every value that is already set, so it
# never changes the passwords MariaDB was created with. Run it with
#   powershell -ExecutionPolicy Bypass -File setup.ps1
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 may still offer only TLS 1.0, which GitHub refuses
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$repositoryUrl = 'https://raw.githubusercontent.com/MrWook/LanLoft/main'

foreach ($file in 'docker-compose.yml', '.env.example') {
  if (-not (Test-Path $file)) {
    Write-Host "Downloading $file"
    Invoke-WebRequest -UseBasicParsing "$repositoryUrl/$file" -OutFile $file
  }
}

if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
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
Write-Host '  docker compose up -d'
if ($adminPassword) {
  Write-Host "Then open $url and log in as admin with the password $adminPassword"
  Write-Host '(ADMIN_INITIAL_PASSWORD in .env). The first login asks for a new one.'
} else {
  Write-Host "Then open $url. The ADMIN_INITIAL_PASSWORD in .env only works until the first login of admin"
  Write-Host 'changes it, and only on an empty database.'
}
