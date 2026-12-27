<#
.SYNOPSIS
  End-to-end sanity smoke test script for the Health & Wealth Go API.

.DESCRIPTION
  Verifies public /api/health, confirms unauthenticated requests return 401 on
  protected routes, and optionally executes a full authenticated read/write/cleanup
  cycle when a Supabase access JWT is provided.

.EXAMPLE
  # Public + 401 auth guard check only:
  .\backend\scripts\sanity_check.ps1 -BaseUrl http://localhost:8090

.EXAMPLE
  # Full authenticated read/write/cleanup smoke test:
  .\backend\scripts\sanity_check.ps1 -BaseUrl http://localhost:8090 -Token "<supabase-jwt>"
#>
param(
    [string]$BaseUrl = "http://localhost:8090",
    [string]$Token = ""
)

$ErrorActionPreference = "Stop"
$base = $BaseUrl.TrimEnd("/")
$passed = 0
$failed = 0

function Assert-Check {
    param([string]$Name, [bool]$Condition, [string]$Detail = "")
    if ($Condition) {
        Write-Host "[PASS] $Name" -ForegroundColor Green
        $script:passed++
    } else {
        Write-Host "[FAIL] $Name - $Detail" -ForegroundColor Red
        $script:failed++
    }
}

Write-Host "`n=== Health & Wealth API Sanity Check ($base) ===`n"

# 1. Public health check
try {
    $health = Invoke-RestMethod -Uri "$base/api/health" -Method GET -TimeoutSec 5
    Assert-Check "GET /api/health returns ok" ($health.status -eq "ok" -and $health.database -eq "ok") ($health | ConvertTo-Json -Compress)
} catch {
    Assert-Check "GET /api/health reachable" $false $_.Exception.Message
}

# 2. Protected routes must reject unauthenticated callers with 401
$protectedRoutes = @(
    "/api/me",
    "/api/meals",
    "/api/expenses",
    "/api/dashboard/health",
    "/api/dashboard/wealth",
    "/api/workouts",
    "/api/wealth/growth"
)

foreach ($route in $protectedRoutes) {
    try {
        Invoke-WebRequest -Uri "$base$route" -Method GET -TimeoutSec 5 -UseBasicParsing | Out-Null
        Assert-Check "GET $route requires auth (401)" $false "Returned 2xx without Authorization header"
    } catch {
        $status = $null
        if ($_.Exception.Response) {
            $status = [int]$_.Exception.Response.StatusCode
        }
        Assert-Check "GET $route returns 401 without token" ($status -eq 401) "Got status: $status"
    }
}

# 3. Optional authenticated read/write/cleanup cycle
if ($Token -ne "") {
    $headers = @{ Authorization = "Bearer $Token" }
    Write-Host "`n--- Running authenticated checks ---"

    try {
        $me = Invoke-RestMethod -Uri "$base/api/me" -Headers $headers -Method GET -TimeoutSec 10
        Assert-Check "GET /api/me returns profile" ($null -ne $me.user_profile.id) "Missing user_profile.id"
    } catch {
        Assert-Check "GET /api/me" $false $_.Exception.Message
    }

    foreach ($ep in @("/api/dashboard/health", "/api/dashboard/wealth", "/api/meals", "/api/expenses", "/api/workouts", "/api/wealth/growth")) {
        try {
            Invoke-RestMethod -Uri "$base$ep" -Headers $headers -Method GET -TimeoutSec 10 | Out-Null
            Assert-Check "GET $ep (auth)" $true
        } catch {
            Assert-Check "GET $ep (auth)" $false $_.Exception.Message
        }
    }

    # Create & immediately delete a temporary workout entry to verify write path
    try {
        $body = @{ workout_type = "walk"; duration_mins = 5; is_post_meal_walk = $false } | ConvertTo-Json
        $created = Invoke-RestMethod -Uri "$base/api/workouts" -Headers $headers -Method POST -ContentType "application/json" -Body $body -TimeoutSec 10
        $wid = $created.workout.id
        Assert-Check "POST /api/workouts creates entry" ($null -ne $wid) "Missing workout.id"

        if ($wid) {
            Invoke-RestMethod -Uri "$base/api/workouts/$wid" -Headers $headers -Method DELETE -TimeoutSec 10 | Out-Null
            Assert-Check "DELETE /api/workouts/$wid cleans up entry" $true
        }
    } catch {
        Assert-Check "Workout write/delete cycle" $false $_.Exception.Message
    }
} else {
    Write-Host "`n[INFO] Skipped authenticated checks (pass -Token '<supabase-jwt>' to run full CRUD sanity cycle)." -ForegroundColor Yellow
}

Write-Host "`nSummary: $passed passed, $failed failed.`n"
if ($failed -gt 0) {
    exit 1
}
