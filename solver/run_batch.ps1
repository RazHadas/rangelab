# Solve every flop in a list with TexasSolver (Windows PowerShell).
# Usage: .\run_batch.ps1 -Flops flops_200.txt -SolverDir C:\path\to\TexasSolver [-Tree simple|full] [-Threads 8] [-Iters 300] [-Accuracy 0.5] [-OutDir results] [-Spot BTN_BB]
# Already-solved flops are skipped, so you can stop and restart any time.
param(
  [Parameter(Mandatory = $true)][string]$Flops,
  [Parameter(Mandatory = $true)][string]$SolverDir,
  [ValidateSet("simple", "full")][string]$Tree = "full",
  [int]$Threads = 8,
  [int]$Iters = 300,
  [double]$Accuracy = 0.5,   # target exploitability, % of the pot
  [string]$OutDir = "",
  [string]$Spot = "BTN_BB"
)
$ErrorActionPreference = "Stop"
$Here = $PSScriptRoot
$Out = if ($OutDir) { $OutDir } else { Join-Path $Here "results" }
$FlopsPath = (Resolve-Path $Flops).Path
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$Solver = Join-Path $SolverDir "console_solver.exe"
if (-not (Test-Path $Solver)) { throw "console_solver.exe not found in $SolverDir" }

Push-Location $SolverDir   # the solver loads its resources/ folder from the working directory
try {
  foreach ($line in Get-Content $FlopsPath) {
    $B = ($line -split "\s+")[0]
    if (-not $B) { continue }
    $N = $B -replace ",", ""
    $Json = Join-Path $Out "$N.json"
    if ((Test-Path $Json) -and (Get-Item $Json).Length -gt 0) { continue }
    $In = Join-Path $Out "$N.in"
    node (Join-Path $Here "mkinput.js") $B $Json --tree $Tree --threads $Threads --iters $Iters --accuracy $Accuracy --spot $Spot |
      Set-Content -Encoding ascii $In
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $OutFile = Join-Path $Out "$N.out"   # full output; follow it with: Get-Content -Wait results\<flop>.out
    & $Solver -i $In 2>&1 | ForEach-Object { "$_" -split "`b" } | Set-Content -Encoding ascii $OutFile
    $last = Get-Content $OutFile | Where-Object { $_ -match "Total exploit" } | Select-Object -Last 1
    $sw.Stop()
    Set-Content -Encoding ascii (Join-Path $Out "$N.log") $last
    $msg = "$N $([int]$sw.Elapsed.TotalSeconds)s $last"
    Write-Host $msg
    Add-Content -Encoding ascii (Join-Path $Out "progress.txt") $msg
  }
  Write-Host "ALL DONE"
  Add-Content -Encoding ascii (Join-Path $Out "progress.txt") "ALL DONE"
} finally { Pop-Location }
