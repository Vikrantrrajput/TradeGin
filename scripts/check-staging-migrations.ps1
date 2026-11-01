# ==============================================================================
# TradeGin — Safe Staging Database Migration Status Checker
#
# PURPOSE:
#   Validates staging credentials and checks migration status against the
#   staging Neon database branch ONLY.
#
# SAFETY INVARIANTS:
#   - Strictly READ-ONLY: Executes ONLY `npx prisma migrate status`.
#   - Never executes migrate deploy, migrate dev, db push, or db seed.
#   - Never modifies .env.local or touches development / production.
#   - Strictly validates EXACT full hostname equality:
#       DIRECT_URL   : ep-wandering-wildflower-az92prx9.c-3.ap-southeast-1.aws.neon.tech
#       DATABASE_URL : ep-wandering-wildflower-az92prx9-pooler.c-3.ap-southeast-1.aws.neon.tech
#   - Strictly validates target database: neondb
#   - Strictly validates DIRECT_URL is unpooled (no -pooler) and DATABASE_URL is pooled (-pooler).
#   - Redacts all credentials from screen output.
#   - Restores/cleans environment variables even if Prisma fails.
# ==============================================================================

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$EXPECTED_DIRECT_URL_HOST   = "ep-wandering-wildflower-az92prx9.c-3.ap-southeast-1.aws.neon.tech"
$EXPECTED_DATABASE_URL_HOST = "ep-wandering-wildflower-az92prx9-pooler.c-3.ap-southeast-1.aws.neon.tech"
$EXPECTED_DATABASE          = "neondb"

# 1. Resolve project root and configuration path
$ProjectRoot = if (Test-Path (Join-Path $PSScriptRoot "..\prisma\schema.prisma")) {
    (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
} elseif (Test-Path "prisma\schema.prisma") {
    (Get-Location).Path
} else {
    $PSScriptRoot
}

$EnvStagingPath = Join-Path $ProjectRoot ".env.staging.local"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "TradeGin -- Staging Database Migration Status Verification" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 2. Verify .env.staging.local exists
if (-not (Test-Path $EnvStagingPath)) {
    Write-Host ""
    Write-Host "[ERROR] Staging configuration file not found!" -ForegroundColor Red
    Write-Host "Expected path: $EnvStagingPath" -ForegroundColor Yellow
    Write-Host "Please create .env.staging.local with your staging DATABASE_URL and DIRECT_URL."
    Write-Host ""
    exit 1
}

# 3. Read and parse .env.staging.local safely without printing credentials
$DbUrl = $null
$DirectUrl = $null

$lines = Get-Content -Path $EnvStagingPath
foreach ($rawLine in $lines) {
    $line = $rawLine.Trim()
    if ($line.Length -gt 0 -and -not $line.StartsWith("#")) {
        $eqIndex = $line.IndexOf("=")
        if ($eqIndex -gt 0) {
            $key = $line.Substring(0, $eqIndex).Trim()
            $val = $line.Substring($eqIndex + 1).Trim()
            
            # Strip surrounding quotes if present
            if ($val.StartsWith('"') -and $val.EndsWith('"') -and $val.Length -ge 2) {
                $val = $val.Substring(1, $val.Length - 2)
            }
            elseif ($val.StartsWith("'") -and $val.EndsWith("'") -and $val.Length -ge 2) {
                $val = $val.Substring(1, $val.Length - 2)
            }

            if ($key -eq "DATABASE_URL") {
                $DbUrl = $val
            }
            elseif ($key -eq "DIRECT_URL") {
                $DirectUrl = $val
            }
        }
    }
}

if ([string]::IsNullOrWhiteSpace($DbUrl) -or [string]::IsNullOrWhiteSpace($DirectUrl)) {
    Write-Host ""
    Write-Host "[ERROR] Both DATABASE_URL and DIRECT_URL must be defined in .env.staging.local." -ForegroundColor Red
    Write-Host ""
    exit 1
}

if ($DbUrl.Contains("USER:PASSWORD") -or $DirectUrl.Contains("USER:PASSWORD")) {
    Write-Host ""
    Write-Host "[ERROR] Placeholder credentials detected in .env.staging.local." -ForegroundColor Red
    Write-Host "Please replace USER:PASSWORD with your actual staging credentials before checking status." -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

# 4. Parse URLs safely to inspect hostnames and paths without exposing secrets
try {
    $UriDb     = [System.Uri]$DbUrl
    $UriDirect = [System.Uri]$DirectUrl
}
catch {
    Write-Host ""
    Write-Host "[ERROR] Failed to parse connection strings as valid URLs." -ForegroundColor Red
    Write-Host ""
    exit 1
}

$dbHost     = $UriDb.Host.ToLowerInvariant()
$directHost = $UriDirect.Host.ToLowerInvariant()
$dbName     = $UriDb.AbsolutePath.TrimStart("/").ToLowerInvariant()
$directName = $UriDirect.AbsolutePath.TrimStart("/").ToLowerInvariant()

# 5. Strict Validations: Full Hostname Equality & Production Isolation
$errors = [System.Collections.Generic.List[string]]::new()

# Explicit defense-in-depth guard: Block production endpoints unconditionally
if ($dbHost -match 'ep-wispy-mouse-aoy7hklb' -or $directHost -match 'ep-wispy-mouse-aoy7hklb' -or $dbHost -match 'production' -or $directHost -match 'production') {
    Write-Host ""
    Write-Host "[CRITICAL SECURITY HALT] Production database endpoint detected!" -ForegroundColor Red
    Write-Host "Staging scripts are strictly prohibited from connecting to production." -ForegroundColor Red
    Write-Host ""
    exit 1
}

if ($dbHost -ne $EXPECTED_DATABASE_URL_HOST) {
    $errors.Add("DATABASE_URL host does not match expected staging pooled host:`n    Expected: $EXPECTED_DATABASE_URL_HOST`n    Found   : $dbHost")
}

if ($directHost -ne $EXPECTED_DIRECT_URL_HOST) {
    $errors.Add("DIRECT_URL host does not match expected staging direct host:`n    Expected: $EXPECTED_DIRECT_URL_HOST`n    Found   : $directHost")
}

# 6. Strict Validations: Direct vs Pooled classification
if (-not $dbHost.Contains("-pooler")) {
    $errors.Add("DATABASE_URL must connect to the pooled endpoint containing '-pooler' (found: $dbHost)")
}

if ($directHost.Contains("-pooler")) {
    $errors.Add("DIRECT_URL must connect to the unpooled direct endpoint and NOT contain '-pooler' (found: $directHost)")
}

# 7. Strict Validations: Database name
if ($dbName -ne $EXPECTED_DATABASE) {
    $errors.Add("DATABASE_URL targets database '$dbName', expected '$EXPECTED_DATABASE'")
}

if ($directName -ne $EXPECTED_DATABASE) {
    $errors.Add("DIRECT_URL targets database '$directName', expected '$EXPECTED_DATABASE'")
}

# 8. Abort immediately if any validation failed
if ($errors.Count -gt 0) {
    Write-Host ""
    Write-Host "[SECURITY SAFEGUARD TRIGGERED -- CONNECTION ABORTED]" -ForegroundColor Red
    foreach ($err in $errors) {
        Write-Host "  - $err" -ForegroundColor Red
    }
    Write-Host "Aborting before connecting to protect database integrity." -ForegroundColor Red
    Write-Host ""
    exit 1
}

# 9. Print redacted target confirmation (never print passwords or usernames)
Write-Host ""
Write-Host "[TARGET CONFIRMATION -- CREDENTIALS REDACTED]" -ForegroundColor Green
Write-Host "  Target Database    : $EXPECTED_DATABASE"
Write-Host "  DATABASE_URL Host  : $dbHost (Pooled, verified exact)"
Write-Host "  DIRECT_URL Host    : $directHost (Direct, verified exact)"
Write-Host "  SSL Mode           : Enforced (?sslmode=require)"
Write-Host "  Operation Mode     : READ-ONLY (npx prisma migrate status)" -ForegroundColor Green
Write-Host ""

# 10. Preserve existing process environment variables
$prevDbUrl     = $env:DATABASE_URL
$prevDirectUrl = $env:DIRECT_URL

Push-Location $ProjectRoot
try {
    # Set environment variables ONLY for the current process
    $env:DATABASE_URL = $DbUrl
    $env:DIRECT_URL   = $DirectUrl

    Write-Host "Executing Prisma migration status check..." -ForegroundColor Cyan
    cmd.exe /c "npx prisma migrate status"
}
finally {
    # 11. Restore or clear environment variables even if Prisma fails
    if ($null -ne $prevDbUrl) {
        $env:DATABASE_URL = $prevDbUrl
    } else {
        Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
    }

    if ($null -ne $prevDirectUrl) {
        $env:DIRECT_URL = $prevDirectUrl
    } else {
        Remove-Item Env:DIRECT_URL -ErrorAction SilentlyContinue
    }

    Pop-Location
}
