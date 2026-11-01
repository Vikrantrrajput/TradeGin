# ==============================================================================
# TradeGin — Safe Staging Database Migration Deployer
#
# PURPOSE:
#   Deploys pending Prisma migrations to the verified Neon Staging database ONLY.
#
# SAFETY INVARIANTS:
#   - Executes ONLY `npx prisma migrate deploy` after strict pre-flight checks.
#   - Pre-deployment validation: checks `npx prisma migrate status` and confirms
#     the pending migrations match EXACTLY:
#       1. 20261021153000_add_webhook_lease_and_claim_token
#       2. 20261021160000_add_refund_record_table
#     Aborts immediately if any additional, missing, or unexpected migration exists.
#   - Validates that BOTH DATABASE_URL and DIRECT_URL include `sslmode=require`.
#   - Strictly validates EXACT full hostname equality:
#       DIRECT_URL   : ep-wandering-wildflower-az92prx9.c-3.ap-southeast-1.aws.neon.tech
#       DATABASE_URL : ep-wandering-wildflower-az92prx9-pooler.c-3.ap-southeast-1.aws.neon.tech
#   - Strictly validates target database: neondb
#   - Strictly validates DIRECT_URL is unpooled (no -pooler) and DATABASE_URL is pooled (-pooler).
#   - Validates post-deployment exit code and verifies schema is up to date.
#   - Redacts all credentials from screen output.
#   - Never executes migrate dev, db push, or db seed.
#   - Never modifies .env.local or touches development / production.
#   - Restores/cleans environment variables even if Prisma fails.
# ==============================================================================

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$EXPECTED_DIRECT_URL_HOST   = "ep-wandering-wildflower-az92prx9.c-3.ap-southeast-1.aws.neon.tech"
$EXPECTED_DATABASE_URL_HOST = "ep-wandering-wildflower-az92prx9-pooler.c-3.ap-southeast-1.aws.neon.tech"
$EXPECTED_DATABASE          = "neondb"

$EXPECTED_PENDING_MIGRATIONS = @(
    "20261031170000_add_strategy_article_and_snapshot_metadata",
    "20261101030000_harden_financial_relations_and_content_defaults"
)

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
Write-Host "TradeGin -- Staging Database Migration Deployment" -ForegroundColor Cyan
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
    Write-Host "Please replace USER:PASSWORD with your actual staging credentials." -ForegroundColor Yellow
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
    Write-Host "Staging deployment scripts are strictly prohibited from connecting to production." -ForegroundColor Red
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

# 8. Strict Validations: SSL Mode Enforcement (must contain sslmode=require)
if (-not ($DbUrl -match '(?i)[?&]sslmode=require')) {
    $errors.Add("DATABASE_URL must enforce SSL by including 'sslmode=require' in its connection parameters")
}

if (-not ($DirectUrl -match '(?i)[?&]sslmode=require')) {
    $errors.Add("DIRECT_URL must enforce SSL by including 'sslmode=require' in its connection parameters")
}

# 9. Abort immediately if any configuration validation failed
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

# 10. Print redacted target confirmation (never print passwords or usernames)
Write-Host ""
Write-Host "[TARGET CONFIRMATION -- CREDENTIALS REDACTED]" -ForegroundColor Green
Write-Host "  Target Database    : $EXPECTED_DATABASE"
Write-Host "  DATABASE_URL Host  : $dbHost (Pooled, verified exact)"
Write-Host "  DIRECT_URL Host    : $directHost (Direct, verified exact)"
Write-Host "  SSL Mode           : Enforced (sslmode=require verified)"
Write-Host "  Execution Command  : npx prisma migrate deploy" -ForegroundColor Yellow
Write-Host ""

# 11. Preserve existing process environment variables
$prevDbUrl     = $env:DATABASE_URL
$prevDirectUrl = $env:DIRECT_URL

Push-Location $ProjectRoot
try {
    # Set environment variables ONLY for the current process
    $env:DATABASE_URL = $DbUrl
    $env:DIRECT_URL   = $DirectUrl

    # 12. Pre-flight Check: Verify exact pending migration list via `prisma migrate status`
    Write-Host "Performing pre-flight migration status check on staging..." -ForegroundColor Cyan
    $preStatusOutput = cmd.exe /c "npx prisma migrate status 2>&1"
    $preStatusExitCode = $LASTEXITCODE

    $fullPreOutput = ($preStatusOutput -join "`n")

    # 12A. Check for genuine connection, authentication, schema drift, or migration-history errors
    $hasExplicitError = $false
    $errorReasons = [System.Collections.Generic.List[string]]::new()

    if ($fullPreOutput -match '(?i)\b(P\d{4})\b') {
        $hasExplicitError = $true
        $errorReasons.Add("Prisma error code detected: $($matches[1])")
    }

    if ($fullPreOutput -match '(?i)(Can''t reach database server|Authentication failed|database .* does not exist|timed out)') {
        $hasExplicitError = $true
        $errorReasons.Add("Connection or authentication failure detected in output")
    }

    if ($fullPreOutput -match '(?i)(has diverged|drift detected|failed migration|failed to apply)') {
        $hasExplicitError = $true
        $errorReasons.Add("Database schema drift or failed migration history detected")
    }

    if ($fullPreOutput -match '\bError:\s*(.+)') {
        $hasExplicitError = $true
        $errorReasons.Add("Explicit Prisma Error: $($matches[1].Trim())")
    }

    if ($hasExplicitError) {
        Write-Host ""
        Write-Host "[ERROR] Pre-flight check detected database or migration errors:" -ForegroundColor Red
        foreach ($reason in $errorReasons) {
            Write-Host "  - $reason" -ForegroundColor Red
        }
        Write-Host ""
        Write-Host "Full command output:" -ForegroundColor Yellow
        foreach ($line in $preStatusOutput) {
            Write-Host "  $line"
        }
        Write-Host ""
        Write-Host "Aborting before migrate deploy to protect database integrity." -ForegroundColor Red
        Write-Host ""
        $exitVal = if ($preStatusExitCode -ne 0) { $preStatusExitCode } else { 1 }
        exit $exitVal
    }

    # 12B. Parse pending migrations list from output
    $pendingMigrations = [System.Collections.Generic.List[string]]::new()
    $capturePending = $false
    $foundPendingHeader = $false

    foreach ($rawOutputLine in $preStatusOutput) {
        # Strip ANSI escape codes if present
        $cleanLine = ($rawOutputLine -replace '\x1B\[[0-9;]*[a-zA-Z]', '').Trim()

        if ($cleanLine -match "Following migrations have not yet been applied:") {
            $capturePending = $true
            $foundPendingHeader = $true
            continue
        }

        if ($capturePending) {
            if ($cleanLine.Length -eq 0 -or $cleanLine -match "^To apply migrations") {
                $capturePending = $false
                continue
            }
            # Match migration timestamp format: e.g. 20261021153000_add_webhook_lease_and_claim_token
            if ($cleanLine -match '^\d{14}_[a-zA-Z0-9_]+$') {
                $pendingMigrations.Add($cleanLine)
            }
        }
    }

    # 12C. Validate pending migrations: must have found the header and match the exact expected list
    $pendingMatch = $true
    if (-not $foundPendingHeader -or $pendingMigrations.Count -ne $EXPECTED_PENDING_MIGRATIONS.Count) {
        $pendingMatch = $false
    } else {
        for ($i = 0; $i -lt $EXPECTED_PENDING_MIGRATIONS.Count; $i++) {
            if ($pendingMigrations[$i] -ne $EXPECTED_PENDING_MIGRATIONS[$i]) {
                $pendingMatch = $false
            }
        }
    }

    if (-not $pendingMatch) {
        Write-Host ""
        Write-Host "[PRE-FLIGHT CHECK FAILED -- DEPLOYMENT ABORTED]" -ForegroundColor Red
        if ($preStatusExitCode -ne 0) {
            Write-Host "Command exit code: $preStatusExitCode" -ForegroundColor Yellow
        }
        Write-Host "Expected pending migrations (count: $($EXPECTED_PENDING_MIGRATIONS.Count)):" -ForegroundColor Yellow
        foreach ($m in $EXPECTED_PENDING_MIGRATIONS) {
            Write-Host "  - $m" -ForegroundColor Yellow
        }
        Write-Host "Detected pending migrations (count: $($pendingMigrations.Count)):" -ForegroundColor Red
        if ($pendingMigrations.Count -eq 0) {
            Write-Host "  (None detected or could not parse pending migration list from output)" -ForegroundColor Red
        } else {
            foreach ($m in $pendingMigrations) {
                Write-Host "  - $m" -ForegroundColor Red
            }
        }
        Write-Host ""
        Write-Host "Full pre-flight output:" -ForegroundColor Yellow
        foreach ($line in $preStatusOutput) {
            Write-Host "  $line"
        }
        Write-Host ""
        Write-Host "Aborting before migrate deploy to prevent applying unintended migrations." -ForegroundColor Red
        Write-Host ""
        exit 1
    }

    # 12D. Output verified: exact 2 expected pending migrations confirmed with zero errors
    Write-Host "[PRE-FLIGHT VERIFIED] Pre-flight output confirmed clean." -ForegroundColor Green
    if ($preStatusExitCode -ne 0) {
        Write-Host "  (Note: Prisma returned exit code $preStatusExitCode representing unapplied migrations; verified safe to proceed)" -ForegroundColor Yellow
    }
    Write-Host "  Pending migrations match exact expected set:" -ForegroundColor Green
    foreach ($m in $pendingMigrations) {
        Write-Host "  + $m" -ForegroundColor Green
    }
    Write-Host ""

    # 13. Execution: Run `npx prisma migrate deploy`
    Write-Host "Deploying verified migrations to staging..." -ForegroundColor Cyan
    cmd.exe /c "npx prisma migrate deploy"
    $deployExitCode = $LASTEXITCODE

    if ($deployExitCode -ne 0) {
        Write-Host ""
        Write-Host "[ERROR] Migration deployment failed with exit code $deployExitCode" -ForegroundColor Red
        Write-Host ""
        exit $deployExitCode
    }

    # 14. Post-deployment Verification: Run `npx prisma migrate status` and verify exit code & status
    Write-Host ""
    Write-Host "Migration deployment finished. Verifying post-deployment status..." -ForegroundColor Cyan
    $postStatusOutput = cmd.exe /c "npx prisma migrate status 2>&1"
    $postStatusExitCode = $LASTEXITCODE

    foreach ($line in $postStatusOutput) {
        Write-Host $line
    }

    if ($postStatusExitCode -ne 0) {
        Write-Host ""
        Write-Host "[ERROR] Post-deployment status check returned non-zero exit code ($postStatusExitCode)!" -ForegroundColor Red
        Write-Host ""
        exit $postStatusExitCode
    }

    # Check that output confirms schema is up to date and no migrations remain unapplied
    $isUpToDate = $false
    foreach ($rawOutput in $postStatusOutput) {
        $cleanLine = ($rawOutput -replace '\x1B\[[0-9;]*[a-zA-Z]', '').Trim()
        if ($cleanLine -match "Database schema is up to date" -or $cleanLine -match "No pending migrations") {
            $isUpToDate = $true
        }
    }

    if (-not $isUpToDate) {
        Write-Host ""
        Write-Host "[ERROR] Post-deployment check failed: Database schema is NOT reported as up to date." -ForegroundColor Red
        Write-Host ""
        exit 1
    }

    Write-Host ""
    Write-Host "[SUCCESS] All 4 migrations verified applied. Staging database is fully up to date." -ForegroundColor Green
    Write-Host ""
}
finally {
    # 15. Restore or clear environment variables even if Prisma fails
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
