<#
.SYNOPSIS
    Creates a verified PostgreSQL archive or restores a Cashly archive into a new database.
.DESCRIPTION
    Use PostgreSQL tools from the server's major version or newer. Configure pgpass for the
    account running this script. Store backups with access restricted to your recovery team.
#>
[CmdletBinding(DefaultParameterSetName = 'Backup')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Backup')]
    [switch]$Backup,
    [Parameter(Mandatory, ParameterSetName = 'Restore')]
    [switch]$Restore,
    [Parameter(Mandatory)]
    [string]$Database,
    [Parameter(Mandatory)]
    [string]$Archive,
    [Parameter(Mandatory)]
    [string]$PostgresUser,
    [string]$PostgresHost = '127.0.0.1',
    [ValidateRange(1, 65535)]
    [int]$PostgresPort = 5432,
    [string]$PostgresBin,
    [Parameter(ParameterSetName = 'Restore')]
    [string]$MaintenanceDatabase = 'postgres'
)

$ErrorActionPreference = 'Stop'
if ($Database -notmatch '^[A-Za-z_][A-Za-z0-9_-]{0,62}$' -or
    $MaintenanceDatabase -notmatch '^[A-Za-z_][A-Za-z0-9_-]{0,62}$') {
    throw 'Enter a plain PostgreSQL database name.'
}

function Invoke-PostgresTool([string]$Name, [string[]]$Arguments) {
    $executable = if ($PostgresBin) {
        Join-Path $PostgresBin ($Name + '.exe')
    } else {
        (Get-Command $Name -CommandType Application -ErrorAction Stop).Source
    }
    & $executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Name failed with exit code $LASTEXITCODE."
    }
}

$archivePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archive)
$checksumPath = $archivePath + '.sha256'
$connection = @('--host', $PostgresHost, '--port', "$PostgresPort", '--username', $PostgresUser, '--no-password')

if ($Backup) {
    if ((Test-Path -LiteralPath $archivePath) -or (Test-Path -LiteralPath $checksumPath)) {
        throw 'Choose a new archive path. An existing backup is never overwritten.'
    }
    $stagingPath = $archivePath + '.' + [guid]::NewGuid().ToString('N') + '.partial'
    Invoke-PostgresTool 'pg_dump' ($connection + @('--format=custom', '--file', $stagingPath, '--dbname', $Database))
    Invoke-PostgresTool 'pg_restore' @('--list', $stagingPath) | Out-Null
    $hash = (Get-FileHash -LiteralPath $stagingPath -Algorithm SHA256).Hash
    [IO.File]::Move($stagingPath, $archivePath)
    $hash | Set-Content -LiteralPath $checksumPath -Encoding ASCII -NoNewline
    Write-Output "Database backup and checksum saved to $archivePath"
    return
}

$expected = (Get-Content -LiteralPath $checksumPath -Raw).Trim()
if ((Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash -ne $expected) {
    throw 'Archive checksum mismatch. Choose another verified backup.'
}
Invoke-PostgresTool 'pg_restore' @('--list', $archivePath) | Out-Null
# createdb must succeed. If the target already exists, never run pg_restore against it.
Invoke-PostgresTool 'createdb' ($connection + @('--maintenance-db', $MaintenanceDatabase, '--', $Database))
Invoke-PostgresTool 'pg_restore' ($connection + @('--single-transaction', '--exit-on-error',
    '--no-owner', '--no-privileges', '--dbname', $Database, $archivePath))
Write-Output "Restored into the new database $Database"
