# ==============================================================================
# TradeGin — Safe PostgreSQL Integration Test Runner
#
# PURPOSE:
#   Executes isolated PostgreSQL integration tests against the approved,
#   disposable Neon test branch ONLY:
#     Branch: integration-test-2026-10-31 (Parent: Staging)
#     Direct: ep-old-waterfall-azz1r93i.c-3.ap-southeast-1.aws.neon.tech
#     Pooled: ep-old-waterfall-azz1r93i-pooler.c-3.ap-southeast-1.aws.neon.tech
#
# SAFETY INVARIANTS:
#   - Strictly validates EXACT full hostname equality for direct and pooled hosts.
#   - Strictly REJECTS Production, Development, and Persistent Staging:
#       (ep-wandering-wildflower-az92prx9 is strictly prohibited).
#   - Requires database 'neondb' and 'sslmode=require' on both URLs.
#   - Redacts all credentials from output.
#   - Restores/cleans environment variables even if tests fail.
#   - Zero payment or refund operations against real gateways.
# ==============================================================================

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$EXPECTED_DIRECT_HOST = "ep-old-waterfall-azz1r93i.c-3.ap-southeast-1.aws.neon.tech"
$EXPECTED_POOLED_HOST = "ep-old-waterfall-azz1r93i-pooler.c-3.ap-southeast-1.aws.neon.tech"
$EXPECTED_DATABASE    = "neondb"

# 1. Resolve project root and paths
$ProjectRoot = if (Test-Path (Join-Path $PSScriptRoot "..\prisma\schema.prisma")) {
    (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
} elseif (Test-Path "prisma\schema.prisma") {
    (Get-Location).Path
} else {
    $PSScriptRoot
}

$EnvIntegrationPath = Join-Path $ProjectRoot ".env.integration.local"
$HarnessPath        = Join-Path $ProjectRoot "scripts\integration\harness.ts"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "TradeGin -- PostgreSQL Integration Test Runner" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 2. Verify .env.integration.local exists
if (-not (Test-Path $EnvIntegrationPath)) {
    Write-Host ""
    Write-Host "[SECURITY ABORT] Integration configuration file not found!" -ForegroundColor Red
    Write-Host "Expected path: $EnvIntegrationPath" -ForegroundColor Yellow
    Write-Host "Please create .env.integration.local with your integration branch credentials."
    Write-Host ""
    exit 1
}

# 3. Read and parse .env.integration.local safely without printing credentials
$DbUrl = $null
$DirectUrl = $null

$lines = Get-Content -Path $EnvIntegrationPath
foreach ($rawLine in $lines) {
    $line = $rawLine.Trim()
    if ($line.Length -gt 0 -and -not $line.StartsWith("#")) {
        $eqIndex = $line.IndexOf("=")
        if ($eqIndex -gt 0) {
            $key = $line.Substring(0, $eqIndex).Trim()
            $val = $line.Substring($eqIndex + 1).Trim()
            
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
    Write-Host "[ERROR] Both DATABASE_URL and DIRECT_URL must be defined in .env.integration.local." -ForegroundColor Red
    Write-Host ""
    exit 1
}

if ($DbUrl.Contains("USER:PASSWORD") -or $DirectUrl.Contains("USER:PASSWORD")) {
    Write-Host ""
    Write-Host "[ERROR] Placeholder credentials detected in .env.integration.local." -ForegroundColor Red
    Write-Host "Please configure actual credentials for the integration branch before running." -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

# 4. Parse URLs safely to inspect hostnames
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

$dbHost       = $UriDb.Host.ToLowerInvariant()
$directHost   = $UriDirect.Host.ToLowerInvariant()
$dbNameDirect = $UriDirect.AbsolutePath.TrimStart("/").ToLowerInvariant()
$dbNamePooled = $UriDb.AbsolutePath.TrimStart("/").ToLowerInvariant()

# 5. Extract APPROVED_INTEGRATION_DIRECT_HOST from harness.ts
$harnessContent = Get-Content -Path $HarnessPath -Raw
$approvedDirectMatch = [regex]::Match($harnessContent, 'APPROVED_INTEGRATION_DIRECT_HOST\s*=\s*"([^"]*)"')
$approvedPooledMatch = [regex]::Match($harnessContent, 'APPROVED_INTEGRATION_POOLED_HOST\s*=\s*"([^"]*)"')

$harnessDirectHost = if ($approvedDirectMatch.Success) { $approvedDirectMatch.Groups[1].Value.Trim() } else { "" }
$harnessPooledHost = if ($approvedPooledMatch.Success) { $approvedPooledMatch.Groups[1].Value.Trim() } else { "" }

# 6. Safety Validations
$errors = [System.Collections.Generic.List[string]]::new()

# Prohibit Persistent Staging
if ($dbHost.Contains("ep-wandering-wildflower-az92prx9") -or $directHost.Contains("ep-wandering-wildflower-az92prx9")) {
    $errors.Add("INTEGRATION TESTS CANNOT TARGET PERSISTENT STAGING (ep-wandering-wildflower-az92prx9 is prohibited)")
}

# Prohibit Localhost / Dev
if ($dbHost.Contains("localhost") -or $directHost.Contains("localhost") -or $dbHost.Contains("127.0.0.1") -or $directHost.Contains("127.0.0.1")) {
    $errors.Add("Integration tests cannot target localhost / local development database")
}

# Exact Hostname Equality Validations
if ($directHost -ne $EXPECTED_DIRECT_HOST) {
    $errors.Add("DIRECT_URL host does not match expected integration direct host:`n    Expected: $EXPECTED_DIRECT_HOST`n    Found   : $directHost")
}

if ($dbHost -ne $EXPECTED_POOLED_HOST) {
    $errors.Add("DATABASE_URL host does not match expected integration pooled host:`n    Expected: $EXPECTED_POOLED_HOST`n    Found   : $dbHost")
}

if ($harnessDirectHost -ne $EXPECTED_DIRECT_HOST -or $harnessPooledHost -ne $EXPECTED_POOLED_HOST) {
    $errors.Add("Harness approved hosts do not match expected integration branch endpoints.")
}

# Direct vs Pooled classification
if (-not $dbHost.Contains("-pooler")) {
    $errors.Add("DATABASE_URL must connect to pooled endpoint containing '-pooler'")
}

if ($directHost.Contains("-pooler")) {
    $errors.Add("DIRECT_URL must connect to unpooled direct endpoint without '-pooler'")
}

# Target Database Check
if ($dbNameDirect -ne $EXPECTED_DATABASE) {
    $errors.Add("DIRECT_URL target database must be '$EXPECTED_DATABASE' (found '$dbNameDirect')")
}

if ($dbNamePooled -ne $EXPECTED_DATABASE) {
    $errors.Add("DATABASE_URL target database must be '$EXPECTED_DATABASE' (found '$dbNamePooled')")
}

# SSL Mode Check
if (-not ($DbUrl -match '(?i)[?&]sslmode=require') -or -not ($DirectUrl -match '(?i)[?&]sslmode=require')) {
    $errors.Add("Both connection strings must enforce SSL with 'sslmode=require'")
}

if ($errors.Count -gt 0) {
    Write-Host ""
    Write-Host "[SECURITY SAFEGUARD TRIGGERED -- TEST EXECUTION BLOCKED]" -ForegroundColor Red
    foreach ($err in $errors) {
        Write-Host "  - $err" -ForegroundColor Red
    }
    Write-Host ""
    exit 1
}

# 7. Target Confirmation
Write-Host ""
Write-Host "[TARGET CONFIRMATION -- CREDENTIALS REDACTED]" -ForegroundColor Green
Write-Host "  Target Database    : $EXPECTED_DATABASE"
Write-Host "  Direct Host        : $directHost (Verified exact)"
Write-Host "  Pooled Host        : $dbHost (Verified exact)"
Write-Host "  SSL Mode           : Enforced (sslmode=require verified on both)"
Write-Host "  Mode               : ISOLATED POSTGRESQL INTEGRATION TEST"
Write-Host "  Dev-Store Fallback : DISABLED (Fail-closed)"
Write-Host ""

# 8. Environment Preservation & Execution
$prevDbUrl     = $env:DATABASE_URL
$prevDirectUrl = $env:DIRECT_URL
$prevNodeEnv   = $env:NODE_ENV

Push-Location $ProjectRoot
try {
    $env:DATABASE_URL = $DbUrl
    $env:DIRECT_URL   = $DirectUrl
    $env:NODE_ENV     = "test"

    Write-Host "Executing Priority 1 integration suite (CRUD, Constraints & Relations)..." -ForegroundColor Cyan
    cmd.exe /c "npx.cmd tsx scripts/integration/priority1-crud-schema.ts"
    $testExitCode1 = $LASTEXITCODE

    if ($testExitCode1 -ne 0) {
        Write-Host ""
        Write-Host "[FAIL] Priority 1 integration suite returned non-zero exit code ($testExitCode1)" -ForegroundColor Red
        Write-Host ""
        exit $testExitCode1
    }

    Write-Host ""
    Write-Host "Executing Phase 1 Launch & Financial Verification Suite (16 Checks)..." -ForegroundColor Cyan
    cmd.exe /c "npx.cmd tsx scripts/integration/phase1-launch-checks.ts"
    $testExitCode2 = $LASTEXITCODE

    if ($testExitCode2 -ne 0) {
        Write-Host ""
        Write-Host "[FAIL] Phase 1 Launch Checks suite returned non-zero exit code ($testExitCode2)" -ForegroundColor Red
        Write-Host ""
        exit $testExitCode2
    }

    Write-Host ""
    Write-Host "Executing Phase 2 Hardening & Concurrency Integration Suite (5 Checks)..." -ForegroundColor Cyan
    cmd.exe /c "npx.cmd tsx scripts/integration/phase2-hardening-regression.ts"
    $testExitCode3 = $LASTEXITCODE

    if ($testExitCode3 -ne 0) {
        Write-Host ""
        Write-Host "[FAIL] Phase 2 Hardening Integration suite returned non-zero exit code ($testExitCode3)" -ForegroundColor Red
        Write-Host ""
        exit $testExitCode3
    } else {
        Write-Host ""
        Write-Host "[SUCCESS] All integration suites executed successfully against disposable Neon branch." -ForegroundColor Green
        Write-Host ""
    }
}
finally {
    # 9. Clean environment restoration
    if ($null -ne $prevDbUrl) { $env:DATABASE_URL = $prevDbUrl } else { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue }
    if ($null -ne $prevDirectUrl) { $env:DIRECT_URL = $prevDirectUrl } else { Remove-Item Env:DIRECT_URL -ErrorAction SilentlyContinue }
    if ($null -ne $prevNodeEnv) { $env:NODE_ENV = $prevNodeEnv } else { Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue }
    Pop-Location
}
