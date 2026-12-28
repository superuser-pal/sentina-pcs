param(
  [string]$Root = (Join-Path $env:LOCALAPPDATA 'ultimate-brain-trial'),
  [string]$Brain = (Join-Path $env:USERPROFILE 'Brain'),
  [string]$Report = (Join-Path $env:USERPROFILE 'install-trial'),
  [ValidateSet('', 'windows-x64', 'windows-arm64')][string]$System = '',
  [switch]$AddToPath
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$env:PYTHONUTF8 = '1'
$here = $PSScriptRoot
$bins = @('bin', 'node', 'git\cmd', 'gh\bin', 'markitdown\Scripts') | ForEach-Object { Join-Path $Root $_ }

if ($AddToPath) {
  $current = [Environment]::GetEnvironmentVariable('Path', 'User')
  $missing = @($bins | Where-Object { ($current -split ';') -notcontains $_ })
  if ($missing.Count -gt 0) {
    [Environment]::SetEnvironmentVariable('Path', ((@($missing) + @($current)) -join ';'), 'User')
  }
  Write-Output "Added to your user PATH: $($missing.Count) folders"
  exit 0
}

if ($System -eq '') {
  $chip = $env:PROCESSOR_ARCHITECTURE
  if ($env:PROCESSOR_ARCHITEW6432) { $chip = $env:PROCESSOR_ARCHITEW6432 }
  if ([Environment]::GetEnvironmentVariable('PROCESSOR_IDENTIFIER') -match '^ARM') { $chip = 'ARM64' }
  $System = if ($chip -eq 'ARM64') { 'windows-arm64' } else { 'windows-x64' }
}
if (Test-Path $Root) { Write-Error "The tools folder is already there: $Root"; exit 2 }

$downloads = Join-Path $Root 'downloads'
New-Item -ItemType Directory -Force -Path $downloads, $Report | Out-Null
$results = Join-Path $Report 'results.tsv'
$log = Join-Path $Report 'log.txt'
Set-Content -Path $results -Value "step`tseconds`tresult`tseen" -Encoding UTF8
Set-Content -Path $log -Value '' -Encoding UTF8
$pins = Import-Csv -Path (Join-Path $here 'pins.tsv') -Delimiter "`t"
$system32 = Join-Path $env:SystemRoot 'System32'
$env:Path = ($bins + @($system32, $env:SystemRoot, (Join-Path $system32 'WindowsPowerShell\v1.0'))) -join ';'
$env:GIT_AUTHOR_NAME = 'Trial Person'
$env:GIT_AUTHOR_EMAIL = 'trial@brain.example'
$env:GIT_COMMITTER_NAME = $env:GIT_AUTHOR_NAME
$env:GIT_COMMITTER_EMAIL = $env:GIT_AUTHOR_EMAIL
$started = [Diagnostics.Stopwatch]::StartNew()
$script:failed = 0

function Add-Line([string]$name, [string]$seconds, [string]$result, [string]$seen) {
  $short = ($seen -replace "`t", ' ')
  if ($short.Length -gt 160) { $short = $short.Substring(0, 160) }
  $line = "$name`t$seconds`t$result`t$short"
  Add-Content -Path $results -Value $line -Encoding UTF8
  Write-Output $line
}

function Get-Seconds($watch) { $watch.Elapsed.TotalSeconds.ToString('0.0', [Globalization.CultureInfo]::InvariantCulture) }

function Invoke-Program([string]$file, [string[]]$with) {
  $text = & $file @with 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { throw "$(($text | Select-Object -Last 6) -join "`n")`nexit $LASTEXITCODE" }
  $text
}

function Invoke-Step([string]$name, [scriptblock]$work) {
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $result = 'pass'
  try { $seen = @(& $work) } catch { $seen = @("$_"); $result = 'fail'; $script:failed = 1 }
  $text = ($seen | ForEach-Object { "$_" }) -join "`n"
  Add-Content -Path $log -Value "`n## $name ($result)`n$text" -Encoding UTF8
  Add-Line $name (Get-Seconds $watch) $result "$(@($text -split "`n" | Where-Object { $_.Trim() -ne '' }) | Select-Object -Last 1)"
}

function Get-Pin([string]$tool) { $pins | Where-Object { $_.tool -eq $tool -and $_.system -eq $System } }

function Get-Tool([string]$tool) {
  $pin = Get-Pin $tool
  $file = Join-Path $downloads $tool
  Invoke-Program (Join-Path $system32 'curl.exe') @('--fail', '--silent', '--show-error', '--location', '--retry', '2', '--output', $file, $pin.url) | Out-Null
  $got = (Get-FileHash -Algorithm SHA256 -Path $file).Hash.ToLowerInvariant()
  if ($got -ne $pin.sha256) { Remove-Item $file; throw "wrong hash: $got" }
  "$((Get-Item $file).Length) bytes, hash checked"
}

function Expand-Tool([string]$tool, [int]$strip) {
  $into = Join-Path $Root $tool
  New-Item -ItemType Directory -Path $into | Out-Null
  Invoke-Program (Join-Path $system32 'tar.exe') @('-xf', (Join-Path $downloads $tool), '-C', $into, '--strip-components', "$strip")
}

function Test-Sample([string]$kind) {
  $text = Invoke-Program 'markitdown' @((Join-Path $Root "samples\sample.$kind"))
  $line = @($text | Where-Object { $_ -match '14 May 2027' -and $_ -match '1,250 euros' })
  if ($line.Count -eq 0) { throw ($text -join "`n") }
  $line[-1]
}

$os = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$me = New-Object Security.Principal.WindowsPrincipal ([Security.Principal.WindowsIdentity]::GetCurrent())
$groups = & (Join-Path $system32 'whoami.exe') /groups
Add-Line 'system' '' 'seen' "$System, $($os.ProductName) $($os.DisplayVersion) build $($os.CurrentBuild).$($os.UBR), PowerShell $($PSVersionTable.PSVersion)"
Add-Line 'administrator account' '' 'seen' "$(if ($groups -match 'S-1-5-32-544') { 'yes' } else { 'no' }), elevated now: $($me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))"
Add-Line 'execution policy' '' 'seen' ((Get-ExecutionPolicy -List | ForEach-Object { "$($_.Scope)=$($_.ExecutionPolicy)" }) -join ' ')
Add-Line 'language mode' '' 'seen' "$($ExecutionContext.SessionState.LanguageMode)"
Add-Line 'long paths' '' 'seen' "$((Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem').LongPathsEnabled)"
$probe = Join-Path $env:USERPROFILE '.trial-write'
$written = try { Set-Content -Path $probe -Value 'one' -ErrorAction Stop; Remove-Item $probe; 'home can be written' } catch { "home can't be written" }
Add-Line 'sandboxed' '' 'seen' $written
Add-Line 'winget' '' 'seen' "$(if (Test-Path (Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\winget.exe')) { 'present' } else { 'absent' })"

foreach ($tool in 'node', 'git', 'gh', 'python', 'brain') { Invoke-Step "download $tool" { Get-Tool $tool } }
Invoke-Step 'unpack node' { Expand-Tool 'node' 1 }
Invoke-Step 'unpack git' { Expand-Tool 'git' 0 }
Invoke-Step 'unpack gh' { Expand-Tool 'gh' 0 }
Invoke-Step 'unpack python' { Expand-Tool 'python' 1 }
Invoke-Step 'install brain' {
  $package = Join-Path $downloads 'brain.tgz'
  Copy-Item (Join-Path $downloads 'brain') $package
  Invoke-Program (Join-Path $Root 'node\npm.cmd') @('install', '--global', '--prefix', (Join-Path $Root 'cli'), '--cache', (Join-Path $Root 'npm-cache'), '--no-audit', '--no-fund', '--no-update-notifier', $package)
}
Invoke-Step 'launchers' {
  New-Item -ItemType Directory -Path (Join-Path $Root 'bin') | Out-Null
  Set-Content -Path (Join-Path $Root 'bin\brain.cmd') -Encoding ASCII -Value @(
    '@echo off'
    'setlocal'
    'set "PATH=%~dp0..\node;%~dp0..\git\cmd;%~dp0..\gh\bin;%~dp0..\markitdown\Scripts;%PATH%"'
    '"%~dp0..\node\node.exe" "%~dp0..\cli\node_modules\ultimate-brain\bin\brain.js" %*'
  )
}
$brainCommand = Join-Path $Root 'bin\brain.cmd'
Invoke-Step 'brain --version' { Invoke-Program $brainCommand @('--version') }
Add-Line 'time to brain --version' '' 'seen' "$(Get-Seconds $started) seconds"
$python = Join-Path $Root 'markitdown\Scripts\python.exe'
Invoke-Step 'install markitdown' {
  Invoke-Program (Join-Path $Root 'python\python.exe') @('-m', 'venv', (Join-Path $Root 'markitdown'))
  Invoke-Program $python @('-m', 'pip', 'install', '--isolated', '--disable-pip-version-check', '--no-deps', '--only-binary', ':all:', '--require-hashes', '--no-cache-dir', '-r', (Join-Path $here "locks\markitdown-$System.txt"))
}
Invoke-Step 'node --version' { Invoke-Program 'node' @('--version') }
Invoke-Step 'git --version' { Invoke-Program 'git' @('--version') }
Invoke-Step 'gh --version' { Invoke-Program 'gh' @('--version') }
Invoke-Step 'python --version' { Invoke-Program (Join-Path $Root 'python\python.exe') @('--version') }
Invoke-Step 'markitdown --version' { Invoke-Program 'markitdown' @('--version') }
Invoke-Step 'git commits' {
  $scratch = Join-Path $Root 'scratch'
  Invoke-Program 'git' @('init', '-q', $scratch)
  Set-Content -Path (Join-Path $scratch 'note.md') -Value 'one'
  Invoke-Program 'git' @('-C', $scratch, 'add', 'note.md')
  Invoke-Program 'git' @('-C', $scratch, 'commit', '-q', '-m', 'one')
  Invoke-Program 'git' @('-C', $scratch, 'log', '--oneline')
}
Invoke-Step 'git reads GitHub over https' { Invoke-Program 'git' @('ls-remote', '--heads', 'https://github.com/cli/cli.git', 'trunk') }
Invoke-Step 'samples' { Invoke-Program $python @((Join-Path $here 'make-samples.py'), (Join-Path $Root 'samples')) }
foreach ($kind in 'pdf', 'docx', 'pptx', 'xlsx') { Invoke-Step "markitdown reads $kind" { Test-Sample $kind } }
Invoke-Step 'brain init' {
  New-Item -ItemType Directory -Force -Path $Brain | Out-Null
  Invoke-Program $brainCommand @('init', $Brain)
  Invoke-Program 'git' @('-C', $Brain, 'log', '--oneline')
}
$ours = $env:Path
$env:Path = "$system32;$env:SystemRoot"
Invoke-Step 'brain by its full path, our folders not in PATH' { Invoke-Program $brainCommand @('status', '--brain', $Brain) }
$env:Path = $ours

$files = Get-ChildItem -Path $Root -Recurse -File -Force
Add-Line 'installed size' '' 'seen' "$([math]::Round(($files | Measure-Object Length -Sum).Sum / 1MB)) MB, downloads included"
Add-Line 'longest path' '' 'seen' "$(($files | ForEach-Object { $_.FullName.Length } | Measure-Object -Maximum).Maximum) characters"
Add-Line 'marked as downloaded' '' 'seen' "$(@($files | Where-Object { Get-Item -LiteralPath $_.FullName -Stream 'Zone.Identifier' -ErrorAction SilentlyContinue }).Count) files"
Add-Line 'total time' '' 'seen' "$(Get-Seconds $started) seconds"
Write-Output "Results: $results"
exit $script:failed
