param(
  [string]$Brain = '',
  [switch]$ToolsOnly,
  [switch]$Update,
  [string]$Version = '',
  [switch]$Uninstall,
  [string]$From = '',
  [ValidateSet('', 'git', 'node', 'gh', 'python')][string]$Fallback = '',
  [ValidateSet('', 'en', 'es')][string]$Language = ''
)

@DATA@

$ErrorActionPreference = 'Continue'
$Name = '@NAME@'
$MbNeeded = 1200
$Tools = @('node', 'git', 'gh', 'python', 'markitdown', 'brain')
$Labels = @{ node = 'Node'; git = 'Git'; gh = 'GitHub CLI'; python = 'Python'; markitdown = 'MarkItDown'; brain = 'brain' }
$ByHand = @{ node = 'https://nodejs.org'; git = 'https://git-scm.com/downloads'; gh = 'https://cli.github.com'; python = 'https://www.python.org/downloads' }
$Winget = @{ node = 'OpenJS.NodeJS.LTS'; git = 'Git.Git'; gh = 'GitHub.cli'; python = 'Python.Python.3.13' }
$Elsewhere = @{
  node   = @('%ProgramFiles%\nodejs\node.exe')
  git    = @('%ProgramFiles%\Git\cmd\git.exe', '%LOCALAPPDATA%\Programs\Git\cmd\git.exe')
  gh     = @('%ProgramFiles%\GitHub CLI\gh.exe')
  python = @('%LOCALAPPDATA%\Programs\Python\Python313\python.exe', '%LOCALAPPDATA%\Programs\Python\Python313-arm64\python.exe', '%ProgramFiles%\Python313\python.exe')
}
$Ours = @{ node = 'node\node.exe'; git = 'git\cmd\git.exe'; gh = 'gh\bin\gh.exe'; python = 'python\python.exe'; markitdown = 'markitdown\Scripts\markitdown.exe'; brain = 'cli\bin\brain.js' }
$Steps = 8
$PlaceholderEmail = 'you@brain.example'
$FakeKey = 'AKIA' + 'QZXW7TEST' + 'KEY2345'
$Usage = 'Usage: install-windows.ps1 -Brain <folder> | -ToolsOnly | -Update [-Version <version>] | -Uninstall   [-From <github|owner/name>] [-Fallback <git|node|gh|python>] [-Language <en|es>]'

$Root = Join-Path $env:LOCALAPPDATA $Name
$State = Join-Path $Root 'state'
$Bin = Join-Path $Root 'bin'
$Downloads = Join-Path $Root 'downloads'
$Log = Join-Path $Root 'install.log'
$System32 = Join-Path $env:SystemRoot 'System32'
$PowerShellExe = Join-Path $System32 'WindowsPowerShell\v1.0\powershell.exe'
$PathKey = 'HKCU:\Environment'
$GivenPath = $env:Path
$ThisScript = $PSCommandPath

function Get-Lines([string]$key) { $Data[$key] -split "`r?`n" }

function Get-Text([string]$key, [hashtable]$with = @{}) {
  $line = @(Get-Lines "texts-$Language" | Where-Object { $_.StartsWith("$key`t") })[0]
  $text = $line.Substring($key.Length + 1)
  foreach ($word in $with.Keys) { $text = $text.Replace("{$word}", [string]$with[$word]) }
  $text
}

function Write-ForUser([string[]]$lines) {
  Write-Output ''
  Write-Output '=== Show the user exactly this ==='
  $lines | Where-Object { $_ }
  Write-Output '=== End ==='
}

function Write-ForAgent([string]$line) { Write-Output "For the agent: $line" }
function Write-Log([string]$text) { Add-Content -LiteralPath $Log -Value $text -Encoding UTF8 }
function Get-Again([string]$more) { "powershell -NoProfile -ExecutionPolicy Bypass -File `"$ThisScript`" $more" }

function Write-Step([int]$number, [string]$what) {
  $line = Get-Text 'step' @{ number = $number; count = $Steps; what = $what }
  Write-Output $line
  Set-Content -LiteralPath (Join-Path $State 'progress') -Value $line -Encoding UTF8
}

function Invoke-Logged([string]$program, [string[]]$with) {
  $global:LASTEXITCODE = 1
  try { $script:Said = @(& $program @with 2>&1 | ForEach-Object { "$_" }) } catch { $script:Said = @("$_"); $global:LASTEXITCODE = 1 }
  $code = $global:LASTEXITCODE
  Write-Log "`$ $program $($with -join ' ')`n$($script:Said -join "`n")`nexit $code"
  $code
}

function Get-Stamp([string]$piece) {
  $file = Join-Path $State $piece
  if (Test-Path -LiteralPath $file) { [IO.File]::ReadAllText($file) } else { '' }
}
function Set-Stamp([string]$piece, [string]$text) { [IO.File]::WriteAllText((Join-Path $State $piece), $text) }
function Remove-Stamp([string]$piece) { Remove-Item -LiteralPath (Join-Path $State $piece) -Force -ErrorAction SilentlyContinue }
function Test-UsesFallback([string]$tool) { (Get-Stamp $tool).StartsWith('fallback ') }

function Get-Pin([string]$tool) {
  foreach ($line in Get-Lines 'pins') {
    $fields = $line -split "`t"
    if ($fields[0] -eq $tool -and $fields[1] -eq $System) { return @{ version = $fields[2]; url = $fields[3]; sha256 = $fields[4] } }
  }
}

function Get-HashOfText([string]$text) {
  $sha = [Security.Cryptography.SHA256]::Create()
  try { ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))) -replace '-', '').ToLowerInvariant() } finally { $sha.Dispose() }
}

function Get-WantedStamp([string]$tool) {
  if ($tool -eq 'markitdown') { return "$(Get-HashOfText $Data["lock-$System"]) $(Get-Stamp 'python')" }
  $pin = Get-Pin $tool
  "$($pin.version) $($pin.sha256)"
}

function Get-Program([string]$tool) {
  if (Test-UsesFallback $tool) { return [Environment]::ExpandEnvironmentVariables((Get-Stamp $tool).Substring(9)) }
  Join-Path $Root $Ours[$tool]
}

function Test-Starts([string]$tool) {
  if ($tool -eq 'brain') { return (Invoke-Logged (Get-Program 'node') @((Get-Program 'brain'), '--version')) -eq 0 }
  (Invoke-Logged (Get-Program $tool) @('--version')) -eq 0
}

function Test-Done([string]$tool) {
  if (-not (Test-Path -LiteralPath (Get-Program $tool))) { return $false }
  (Test-UsesFallback $tool) -or ((Get-Stamp $tool) -eq (Get-WantedStamp $tool))
}

function Find-Elsewhere([string]$tool) {
  foreach ($place in $Elsewhere[$tool]) {
    $file = [Environment]::ExpandEnvironmentVariables($place)
    if (-not (Test-Path -LiteralPath $file)) { continue }
    if ($tool -eq 'node') {
      $found = "$(& $file --version)".TrimStart('v') -as [version]
      if ($null -eq $found -or $found -lt [version]'22.6') { continue }
    }
    return $place
  }
}

function Get-WingetProgram { Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\winget.exe' }

function Get-Offer([string]$tool) {
  if (-not $Winget.ContainsKey($tool) -or (Test-UsesFallback $tool)) { return '' }
  if (Test-Path (Get-WingetProgram)) { return Get-Text 'fallback_winget' @{ tool = $Labels[$tool] } }
  Get-Text 'fallback_by_hand' @{ tool = $Labels[$tool]; address = $ByHand[$tool] }
}

function Stop-With([string]$message, [string]$tool) {
  $offer = if ($tool) { Get-Offer $tool } else { '' }
  Write-ForUser @($message, $offer)
  Write-ForAgent "to try again, run: $(Get-Again $Asked)"
  if ($offer) { Write-ForAgent "only after a yes, or once the user installed it by hand, run: $(Get-Again "$Asked -Fallback $tool")" }
  Write-ForAgent "details are in $Log"
  exit 1
}

function Stop-Failed([string]$tool, [string]$why) { Stop-With (Get-Text 'failed' @{ tool = $Labels[$tool]; why = (Get-Text $why) }) $tool }

function Stop-CheckFailed([string]$what) {
  $tool = if ($what -eq 'check_scan') { 'git' } else { '' }
  Stop-With (Get-Text 'check_failed' @{ what = (Get-Text $what) }) $tool
}

function Get-FileSha([string]$file) {
  if (Test-Path -LiteralPath $file) { (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant() } else { '' }
}

function Get-Download([string]$tool) {
  $pin = Get-Pin $tool
  $file = Join-Path $Downloads $tool
  $part = "$file.part"
  if ((Get-FileSha $file) -eq $pin.sha256) { return 'fine' }
  Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
  foreach ($try in 1, 2) {
    $had = $false
    if ((Get-FileSha $part) -ne $pin.sha256) {
      $had = (Test-Path -LiteralPath $part) -and (Get-Item -LiteralPath $part).Length -gt 0
      $code = Invoke-Logged (Join-Path $System32 'curl.exe') @('--fail', '--silent', '--show-error', '--location', '--retry', '3', '--connect-timeout', '30', '--speed-limit', '1000', '--speed-time', '60', '--continue-at', '-', '--output', $part, $pin.url)
      if ($code -ne 0) {
        if ($had -and $try -eq 1) { Remove-Item -LiteralPath $part -Force; continue }
        return 'why_download'
      }
    }
    $got = Get-FileSha $part
    if ($got -eq $pin.sha256) { Move-Item -LiteralPath $part -Destination $file -Force; return 'fine' }
    Write-Log "wrong hash for $($pin.url): $got, not $($pin.sha256)"
    Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue
    if (-not $had) { return 'why_hash' }
  }
  'why_hash'
}

function Remove-Folder([string]$folder) {
  foreach ($try in 1..5) {
    if (-not (Test-Path -LiteralPath $folder)) { return $true }
    Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $folder) { Start-Sleep -Seconds 1 }
  }
  -not (Test-Path -LiteralPath $folder)
}

function Move-Entry([string]$from, [string]$to) {
  foreach ($try in 1..5) {
    try { Move-Item -LiteralPath $from -Destination $to -Force -ErrorAction Stop; return $true } catch { Write-Log "$_"; Start-Sleep -Seconds 1 }
  }
  $false
}

function Expand-Download([string]$tool, [string]$folder, [int]$strip) {
  $new = Join-Path $Root "$folder.new"
  if (-not (Remove-Folder $new)) { return $false }
  New-Item -ItemType Directory -Path $new | Out-Null
  (Invoke-Logged (Join-Path $System32 'tar.exe') @('-xf', (Join-Path $Downloads $tool), '-C', $new, '--strip-components', "$strip")) -eq 0
}

function Set-InPlace([string]$folder) {
  $target = Join-Path $Root $folder
  (Remove-Folder $target) -and (Move-Entry "$target.new" $target)
}

function Complete-Piece([string]$tool, [string]$stamp) {
  if (-not (Test-Starts $tool)) { Remove-Stamp $tool; Stop-Failed $tool 'why_start' }
  Set-Stamp $tool $stamp
  Remove-Item -LiteralPath (Join-Path $Downloads $tool) -Force -ErrorAction SilentlyContinue
}

function Install-Archive([string]$tool, [int]$number) {
  $what = "$($Labels[$tool]) $((Get-Pin $tool).version)"
  Write-Step $number "${what}: $(Get-Text 'tool_download')"
  $got = Get-Download $tool
  if ($got -ne 'fine') { Stop-Failed $tool $got }
  Write-Step $number "${what}: $(Get-Text 'tool_unpack')"
  Remove-Stamp $tool
  $strip = if ($tool -in 'node', 'python') { 1 } else { 0 }
  if (-not ((Expand-Download $tool $tool $strip) -and (Set-InPlace $tool))) { Stop-Failed $tool 'why_disk' }
  Complete-Piece $tool (Get-WantedStamp $tool)
}

function Install-MarkItDown {
  $wanted = Get-WantedStamp 'markitdown'
  $folder = Join-Path $Root 'markitdown'
  $list = Join-Path $Downloads 'markitdown.txt'
  Write-Step 5 "MarkItDown: $(Get-Text 'tool_packages')"
  Remove-Stamp 'markitdown'
  if (-not (Remove-Folder $folder)) { Stop-Failed 'markitdown' 'why_disk' }
  [IO.File]::WriteAllText($list, "$($Data["lock-$System"])`n")
  if ((Invoke-Logged (Get-Program 'python') @('-m', 'venv', $folder)) -ne 0) { Stop-Failed 'markitdown' 'why_disk' }
  $code = Invoke-Logged (Join-Path $folder 'Scripts\python.exe') @('-m', 'pip', 'install', '--isolated', '--disable-pip-version-check', '--no-deps', '--only-binary', ':all:', '--require-hashes', '--cache-dir', (Join-Path $Downloads 'pip'), '-r', $list)
  if ($code -ne 0) {
    $why = if ($script:Said -match 'DO NOT MATCH THE HASHES') { 'why_hash' } else { 'why_packages' }
    Stop-Failed 'markitdown' $why
  }
  Complete-Piece 'markitdown' $wanted
}

function Invoke-Npm([string]$folder, [string[]]$with) {
  $node = Get-Program 'node'
  $npm = Join-Path (Split-Path -Parent $node) 'node_modules\npm\bin\npm-cli.js'
  $settings = Join-Path $Downloads 'npmrc'
  [IO.File]::WriteAllText($settings, '')
  $env:npm_config_userconfig = $settings
  Push-Location -LiteralPath $folder
  Invoke-Logged $node (@($npm) + $with + @('--cache', (Join-Path $Downloads 'npm'), '--no-audit', '--no-fund', '--no-update-notifier'))
  Pop-Location
}

function Complete-Brain([string]$verb, [string]$stamp) {
  Remove-Stamp 'brain'
  if (-not (Expand-Download 'brain' 'cli' 1)) { Stop-Failed 'brain' 'why_disk' }
  if ((Invoke-Npm (Join-Path $Root 'cli.new') @($verb, '--omit=dev', '--ignore-scripts')) -ne 0) {
    $why = if ($script:Said -match 'EINTEGRITY') { 'why_hash' } else { 'why_packages' }
    Stop-Failed 'brain' $why
  }
  if (-not (Set-InPlace 'cli')) { Stop-Failed 'brain' 'why_disk' }
  Complete-Piece 'brain' $stamp
}

function Install-Brain {
  Write-Step 6 "brain $((Get-Pin 'brain').version): $(Get-Text 'tool_download')"
  $got = Get-Download 'brain'
  if ($got -ne 'fine') { Stop-Failed 'brain' $got }
  Complete-Brain 'ci' (Get-WantedStamp 'brain')
}

function Install-OlderBrain {
  New-Item -ItemType Directory -Force -Path $State | Out-Null
  Enter-Turn
  Remove-Folder $Downloads | Out-Null
  New-Item -ItemType Directory -Force -Path $Downloads | Out-Null
  [IO.File]::WriteAllText($Log, '')
  if ((Invoke-Npm $Downloads @('pack', "$(($Data['before'] -split "`t")[1])@$Version")) -ne 0) { Stop-Failed 'brain' 'why_download' }
  $packed = @(Get-ChildItem -LiteralPath $Downloads -Filter '*.tgz')[0]
  if (-not (Move-Entry $packed.FullName (Join-Path $Downloads 'brain'))) { Stop-Failed 'brain' 'why_disk' }
  Complete-Brain 'install' $Version
  Remove-Folder $Downloads | Out-Null
  Write-ForUser @(Get-Text 'older' @{ version = $Version })
}

function Use-Fallback([string]$tool) {
  $found = Find-Elsewhere $tool
  if (-not $found) {
    if (-not (Test-Path (Get-WingetProgram))) { Stop-Failed $tool 'why_download' }
    Invoke-Logged (Get-WingetProgram) @('install', '--id', $Winget[$tool], '-e', '--accept-source-agreements', '--accept-package-agreements') | Out-Null
    $found = Find-Elsewhere $tool
    if (-not $found) { Stop-Failed $tool 'why_download' }
  }
  Set-Stamp $tool "fallback $found"
  if (-not (Test-Starts $tool)) { Remove-Stamp $tool; Stop-Failed $tool 'why_start' }
}

function Write-IfNew([string]$file, [string]$text) {
  if ((Test-Path -LiteralPath $file) -and ([IO.File]::ReadAllText($file) -eq $text)) { return }
  [IO.File]::WriteAllText($file, $text)
}

function Write-Launcher([string]$tool) {
  $forCmd = @{}
  $forSh = @{}
  foreach ($one in 'node', 'git', 'gh', 'brain', $tool) {
    if (Test-UsesFallback $one) {
      $forCmd[$one] = (Get-Stamp $one).Substring(9)
      $forSh[$one] = $forCmd[$one].Replace('%ProgramFiles%', '$PROGRAMFILES').Replace('%LOCALAPPDATA%', '$LOCALAPPDATA').Replace('\', '/')
    } else {
      $forCmd[$one] = "%~dp0..\$($Ours[$one])"
      $forSh[$one] = "`$here/../$($Ours[$one].Replace('\', '/'))"
    }
  }
  $folders = @('node', 'git', 'gh' | ForEach-Object { $forCmd[$_].Substring(0, $forCmd[$_].LastIndexOf('\')) }) -join ';'
  $starts = "`"$($forCmd[$tool])`""
  if ($tool -eq 'brain') { $starts = "`"$($forCmd['node'])`" `"$($forCmd['brain'])`"" }
  $lines = @('@echo off', 'setlocal', "set `"PATH=%~dp0;$folders;%PATH%`"", 'set "BRAIN_INSTALL_SCRIPT=%~dp0..\install.ps1"', "$starts %*")
  Write-IfNew (Join-Path $Bin "$tool.cmd") (($lines -join "`r`n") + "`r`n")
  if ($tool -eq 'brain') {
    $shell = @('#!/bin/sh', 'here="${0%/*}"', "export PATH=`"`$here:`$here/../git/cmd:`$PATH`"", "exec `"$($forSh['node'])`" `"$($forSh['brain'])`" `"`$@`"")
    Write-IfNew (Join-Path $Bin 'brain') (($shell -join "`n") + "`n")
  }
}

function Get-UserPath { (Get-Item $PathKey).GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) }

function Set-UserPath([string]$text) {
  $kind = 'ExpandString'
  try { $kind = (Get-Item $PathKey).GetValueKind('Path') } catch { }
  Set-ItemProperty -Path $PathKey -Name 'Path' -Value $text -Type $kind
  [Environment]::SetEnvironmentVariable("$Name-path-changed", $null, 'User')
}

function Add-PathEntry {
  $current = Get-UserPath
  if (($current -split ';') -contains $Bin) { return }
  $entries = $current.TrimEnd(';')
  $end = $current.Substring($entries.Length)
  Set-UserPath $(if ($current) { "$entries;$Bin$end" } else { $Bin })
  Get-Text 'path_added' @{ files = 'PATH' }
}

function Remove-PathEntry {
  $current = Get-UserPath
  if (($current -split ';') -notcontains $Bin) { return }
  Set-UserPath (($current -split ';' | Where-Object { $_ -ne $Bin }) -join ';')
}

function Remove-Schedule {
  $ours = "`"$(Join-Path $Bin 'brain.cmd')`"".ToLowerInvariant()
  $found = $false
  foreach ($task in @(Get-ScheduledTask -TaskPath '\' -ErrorAction SilentlyContinue)) {
    if (-not @($task.Actions | Where-Object { "$($_.Arguments)".ToLowerInvariant().Contains($ours) }).Count) { continue }
    try {
      Stop-ScheduledTask -TaskPath '\' -TaskName $task.TaskName -ErrorAction SilentlyContinue
      Unregister-ScheduledTask -TaskPath '\' -TaskName $task.TaskName -Confirm:$false -ErrorAction Stop
      $found = $true
    } catch { Write-Log "$_"; continue }
    $tasks = Join-Path $Root 'tasks'
    Remove-Item -LiteralPath (Join-Path $tasks "$($task.TaskName).xml") -Force -ErrorAction SilentlyContinue
    if ((Test-Path -LiteralPath $tasks) -and @(Get-ChildItem -LiteralPath $tasks -Force).Count -eq 0) { Remove-Item -LiteralPath $tasks -Force }
  }
  $found
}

function Get-Names([string]$folder) {
  if (-not (Test-Path -LiteralPath $folder)) { return }
  $ignored = Get-Lines 'ignored'
  Get-ChildItem -LiteralPath $folder -Force | ForEach-Object { $_.Name } | Where-Object { $ignored -notcontains $_ }
}

function Confirm-Folder {
  $unfinished = Test-Path -LiteralPath (Join-Path $Brain '.brain-setup')
  if ($unfinished -or (Test-Path -LiteralPath (Join-Path $Brain 'brain.json'))) { return }
  $names = @(Get-Names $Brain)
  if ($names.Count -eq 0) { return }
  $shown = ($names | Select-Object -First 5) -join ', '
  if ($names.Count -gt 5) { $shown = "$shown $(Get-Text 'and_more' @{ count = $names.Count - 5 })" }
  Write-ForUser @(Get-Text 'not_empty' @{ names = $shown })
  exit 4
}

function Format-Gigabytes([double]$mb) { ($mb / 1000).ToString('0.0', [Globalization.CultureInfo]::InvariantCulture) }

function Confirm-System {
  $windowsVersion = [Environment]::OSVersion.Version
  if ($windowsVersion.Major -lt 10 -or -not (Test-Path (Join-Path $System32 'tar.exe'))) {
    Write-ForUser @(Get-Text 'system_old' @{ needed = 'Windows 10'; version = "Windows $windowsVersion" })
    exit 5
  }
  $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Root))).AvailableFreeSpace / 1MB
  $used = 0
  if (Test-Path -LiteralPath $State) { $used = (Get-ChildItem -LiteralPath $Root -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum / 1MB }
  if (($free + $used) -lt $MbNeeded) {
    Write-ForUser @(Get-Text 'no_space' @{ needed = (Format-Gigabytes $MbNeeded); free = (Format-Gigabytes $free) })
    exit 5
  }
}

function Enter-Turn {
  try { $script:Turn = [IO.File]::Open((Join-Path $State 'running'), 'OpenOrCreate', 'ReadWrite', 'None') } catch {
    Write-ForUser @(Get-Text 'running' @{ what = (Get-Stamp 'progress').Trim() })
    Write-ForAgent "wait for that run, or read $(Join-Path $State 'progress')"
    exit 6
  }
}

function Set-Identity {
  $git = Get-Program 'git'
  $script:Owner = "$(& $git config --global user.name)".Trim()
  $script:Email = "$(& $git config --global user.email)".Trim()
  if (-not $script:Owner) { try { $script:Owner = "$((Get-LocalUser -Name $env:USERNAME -ErrorAction Stop).FullName)".Trim() } catch { } }
  if (-not $script:Owner) { $script:Owner = $env:USERNAME }
  if (-not $script:Email) { $script:Email = $PlaceholderEmail }
  $env:GIT_AUTHOR_NAME = $script:Owner
  $env:GIT_COMMITTER_NAME = $script:Owner
  $env:GIT_AUTHOR_EMAIL = $script:Email
  $env:GIT_COMMITTER_EMAIL = $script:Email
}

function Invoke-Brain([string[]]$with) { Invoke-Logged (Get-Program 'node') (@(Get-Program 'brain') + $with) }
function Invoke-Git([string]$folder, [string[]]$with) { Invoke-Logged (Get-Program 'git') (@('-C', $folder) + $with) }

function Confirm-Tools {
  Write-Step 7 (Get-Text 'checking')
  foreach ($tool in $Tools) { if ((Invoke-Logged (Join-Path $Bin "$tool.cmd") @('--version')) -ne 0) { Remove-Stamp $tool; Stop-Failed $tool 'why_start' } }
  $stamps = ($Tools | ForEach-Object { Get-Stamp $_ }) -join "`n"
  if ((Get-Stamp 'checked') -eq $stamps) { return }
  $scratch = Join-Path $Root 'check'
  if (-not (Remove-Folder $scratch)) { Stop-CheckFailed 'check_brain' }
  New-Item -ItemType Directory -Path $scratch | Out-Null
  $sample = Join-Path $scratch 'sample.pdf'
  [IO.File]::WriteAllText($sample, $Data['sample'].Replace("`r`n", "`n"))
  if ((Invoke-Logged (Join-Path $Bin 'markitdown.cmd') @($sample)) -ne 0 -or -not ($script:Said -match 'The harbour opens in May')) { Stop-CheckFailed 'check_pdf' }
  $try = Join-Path $scratch 'brain'
  if ((Invoke-Brain @('init', $try, '--owner', $Owner)) -ne 0) { Stop-CheckFailed 'check_brain' }
  $file = Join-Path $try 'key.md'
  [IO.File]::WriteAllText($file, "$FakeKey`n")
  Invoke-Git $try @('add', 'key.md') | Out-Null
  if ((Invoke-Git $try @('commit', '-q', '-m', 'a made-up key')) -eq 0) { Stop-CheckFailed 'check_scan' }
  [IO.File]::WriteAllText($file, "no key`n")
  Invoke-Git $try @('add', 'key.md') | Out-Null
  if ((Invoke-Git $try @('commit', '-q', '-m', 'no key')) -ne 0) { Stop-CheckFailed 'check_scan' }
  Remove-Folder $scratch | Out-Null
  Set-Stamp 'checked' $stamps
}

function Find-Copy {
  $gh = Join-Path $Bin 'gh.cmd'
  if ((Invoke-Logged $gh @('auth', 'status', '--hostname', 'github.com')) -ne 0) {
    Write-ForUser @(Get-Text 'sign_in')
    Write-ForAgent "run & `"$gh`" auth login --hostname github.com --git-protocol https --web, and give the user the page and the one-time code it prints. When it ends, run & `"$gh`" auth setup-git, then: $(Get-Again $Asked)"
    exit 3
  }
  if ($From -ne 'github') { return }
  Write-ForUser @(Get-Text 'which_copy')
  Write-ForAgent "list them for the user with & `"$gh`" repo list --visibility private --limit 200. When they have chosen, run: $(Get-Again "-Brain `"$Brain`" -Language $Language -From <owner>/<name>")"
  exit 3
}

function Get-Copy([string]$made) {
  $env:GIT_TERMINAL_PROMPT = '0'
  $env:GIT_SSH_COMMAND = 'ssh -o BatchMode=yes'
  if ((Invoke-Logged (Join-Path $Bin 'gh.cmd') @('repo', 'clone', $From, $made)) -ne 0) { $why = 'copy_failed' }
  elseif (-not (Test-Path -LiteralPath (Join-Path $made 'brain.json'))) { $why = 'copy_no_brain' }
  else { return }
  Remove-Folder (Join-Path $Brain '.brain-setup') | Out-Null
  $script:Asked = "-Brain `"$Brain`" -Language $Language -From github"
  Stop-With (Get-Text $why @{ name = $From }) ''
}

function Set-NameInGit([string]$folder) {
  $identity = @{ name = $Owner; email = $Email }
  foreach ($key in 'name', 'email') {
    Invoke-Git $folder @('config', "user.$key") | Out-Null
    if (-not "$($script:Said)".Trim()) { Invoke-Git $folder @('config', "user.$key", $identity[$key]) | Out-Null }
  }
}

function Update-Copy {
  if ((Invoke-Brain @('upgrade', '--brain', $Brain)) -eq 0) { return }
  Write-ForUser @(Get-Text 'copy_upgrade')
  Write-ForAgent "run & `"$(Join-Path $Bin 'brain.cmd')`" upgrade --brain `"$Brain`", tell the user what its message says, and do what it asks. When it ends well, run: $(Get-Again $Asked)"
  exit 1
}

function Test-Scanned([string]$folder) {
  if ((Invoke-Git $folder @('rev-parse', '--git-path', 'hooks/pre-commit')) -ne 0) { return $false }
  $hook = [IO.Path]::Combine($folder, "$(@($script:Said)[0])")
  (Test-Path -LiteralPath $hook) -and [regex]::IsMatch([IO.File]::ReadAllText($hook), "(?m)$($Data['scan'])")
}

function Stop-NotScanned {
  Write-ForUser @(Get-Text 'unscanned')
  Write-ForAgent "run & `"$(Join-Path $Bin 'brain.cmd')`" upgrade --brain `"$Brain`" and read what it says about the secret scan. Tell the user why it isn't on, and add the line it gives to their own hook only after a yes. If it says nothing about it, the folder isn't in Git: tell the user, and ask before you run git init. When it is on, run: $(Get-Again $Asked)"
  exit 1
}

function New-Brain {
  $staging = Join-Path $Brain '.brain-setup'
  $made = Join-Path $staging 'brain'
  if (-not (Test-Path -LiteralPath $staging) -and (Test-Path -LiteralPath (Join-Path $Brain 'brain.json'))) { Write-Step 8 (Get-Text 'brain_there'); Set-NameInGit $Brain }
  else {
    if ($From) { Find-Copy; Write-Step 8 (Get-Text 'bringing') } else { Write-Step 8 (Get-Text 'making') }
    $readyFile = Join-Path $staging 'ready'
    if (-not (Test-Path -LiteralPath $readyFile) -or [IO.File]::ReadAllText($readyFile) -ne $From) {
      if (-not (Remove-Folder $staging)) { Stop-CheckFailed 'check_brain' }
      New-Item -ItemType Directory -Force -Path $staging | Out-Null
      if ($From) { Get-Copy $made }
      elseif ((Invoke-Brain @('init', $made, '--owner', $Owner)) -ne 0) { Stop-CheckFailed 'check_brain' }
      Set-NameInGit $made
      if (-not $From) {
        $commands = 0
        $commands += Invoke-Brain @('log', 'setup', '-', 'step=started', 'result=done', '--brain', $made, '--json')
        $commands += Invoke-Brain @('log', 'setup', '-', 'step=prerequisites', 'result=done', '--brain', $made, '--json')
        $commands += Invoke-Git $made @('add', '--all')
        $commands += Invoke-Git $made @('commit', '-q', '-m', 'setup: prerequisites')
        if ($commands -ne 0) { Stop-CheckFailed 'check_brain' }
      }
      [IO.File]::WriteAllText($readyFile, $From)
    }
    foreach ($entry in @(Get-ChildItem -LiteralPath $made -Force)) {
      $target = Join-Path $Brain $entry.Name
      if (Test-Path -LiteralPath $target) {
        Write-ForUser @(Get-Text 'in_the_way' @{ name = $entry.Name })
        Write-ForAgent "when the user moved it, run: $(Get-Again $Asked)"
        exit 1
      }
      if (-not (Move-Entry $entry.FullName $target)) { Stop-CheckFailed 'check_brain' }
    }
    if (-not (Remove-Folder $staging)) { Stop-CheckFailed 'check_brain' }
  }
  if ($From -or -not (Test-Scanned $Brain)) { Update-Copy }
  if (-not (Test-Scanned $Brain)) { Stop-NotScanned }
  if ((Invoke-Brain @('status', '--brain', $Brain, '--json')) -ne 0 -or -not ($script:Said -match '"ok": *true')) { Stop-CheckFailed 'check_brain' }
}

function Write-Ready {
  $ours = $env:Path
  $env:Path = $GivenPath
  $restart = if ((Invoke-Logged (Join-Path $Bin 'brain.cmd') @('--version')) -eq 0) { '' } else { Get-Text 'ready_restart' }
  $env:Path = $ours
  $open = if ((Get-Location).ProviderPath.TrimEnd('\') -eq $Brain) { Get-Text 'ready_here' } else { Get-Text 'ready_there' @{ folder = $Brain } }
  Write-ForUser @((Get-Text 'ready'), $open, $restart)
  Write-ForAgent "in this chat, start the tools by their full path: `"$(Join-Path $Bin 'brain.cmd')`", and git, gh, node, python and markitdown beside it"
  if ($From) { Write-ForAgent "what stays on the other computer is the schedule, the Notion token and the connections to apps. Connect Notion here when the user asks for something that needs it, and leave the schedule off until a catch-up has ended well here" }
}

function Install-Tools {
  $number = 0
  foreach ($tool in $Tools) {
    $number += 1
    if ($tool -eq $Fallback -and -not (Test-UsesFallback $tool)) { Use-Fallback $tool }
    if (Test-Done $tool) { Write-Step $number "$($Labels[$tool]): $(Get-Text 'tool_ready')"; continue }
    if ($tool -eq 'markitdown') { Install-MarkItDown }
    elseif ($tool -eq 'brain') { Install-Brain }
    else { Install-Archive $tool $number }
  }
  New-Item -ItemType Directory -Force -Path $Bin | Out-Null
  foreach ($tool in $Tools) { Write-Launcher $tool }
}

function Install-All {
  if ($Brain) { Confirm-Folder }
  Confirm-System
  New-Item -ItemType Directory -Force -Path $State, $Downloads | Out-Null
  Enter-Turn
  [IO.File]::WriteAllText($Log, '')
  $kept = Join-Path $Root 'install.ps1'
  if ((Get-FileSha $kept) -ne (Get-FileSha $ThisScript)) { Copy-Item -LiteralPath $ThisScript -Destination $kept -Force }
  Set-Stamp 'language' $Language
  Install-Tools
  $env:Path = "$Bin;$(Split-Path -Parent (Get-Program 'node'));$(Split-Path -Parent (Get-Program 'git'));$(Split-Path -Parent (Get-Program 'gh'));$env:Path"
  Set-Identity
  Confirm-Tools
  Remove-Folder $Downloads | Out-Null
  Add-PathEntry
  if (-not $Brain) { Write-ForUser @(Get-Text 'updated' @{ version = (Get-Pin 'brain').version }); return }
  New-Brain
  Write-Ready
}

function Update-All {
  if ($Version -and $Version -ne 'latest') {
    if ($Version -notmatch '^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') { [Console]::Error.WriteLine($Usage); exit 2 }
    if ([version]($Version -split '-')[0] -lt [version]($Data['before'] -split "`t")[0]) { Install-OlderBrain; return }
  }
  $address = if ($Version -and $Version -ne 'latest') { "$($Data['address'])/download/v$Version/install-windows.ps1" } else { "$($Data['address'])/latest/download/install-windows.ps1" }
  New-Item -ItemType Directory -Force -Path $State | Out-Null
  Enter-Turn
  $script:Turn.Close()
  $folder = Join-Path $env:TEMP ([Guid]::NewGuid())
  New-Item -ItemType Directory -Path $folder | Out-Null
  $file = Join-Path $folder 'install-windows.ps1'
  & (Join-Path $System32 'curl.exe') --fail --silent --show-error --location --retry 3 --connect-timeout 30 --output $file $address
  if ($LASTEXITCODE -ne 0) { Write-ForUser @(Get-Text 'failed' @{ tool = 'brain'; why = (Get-Text 'why_download') }); exit 1 }
  Remove-Stamp 'brain'
  & $PowerShellExe -NoProfile -ExecutionPolicy Bypass -File $file -ToolsOnly -Language $Language
  exit $LASTEXITCODE
}

function Uninstall-All {
  if (-not (Test-Path -LiteralPath $State)) { Write-ForUser @(Get-Text 'uninstalled_nothing'); return }
  $signIn = @()
  $git = Get-Program 'git'
  if (Test-Path -LiteralPath $git) {
    foreach ($site in 'https://github.com', 'https://gist.github.com') {
      $helpers = "$(& $git config --global --get-all "credential.$site.helper")".Replace('/', '\')
      if ($helpers.Contains($Root)) { $signIn += "git config --global --unset-all credential.$site.helper" }
    }
  }
  $ghFolder = Join-Path $env:LOCALAPPDATA 'GitHub CLI'
  $ghLeft = if (Test-Path -LiteralPath $ghFolder) { Get-Text 'left_gh' @{ folder = $ghFolder } } else { '' }
  $schedule = if (Remove-Schedule) { Get-Text 'uninstalled_schedule' } else { '' }
  Remove-PathEntry
  foreach ($piece in 'node', 'git', 'gh', 'python', 'markitdown', 'cli') { Remove-Folder (Join-Path $Root $piece) | Out-Null; Remove-Folder (Join-Path $Root "$piece.new") | Out-Null }
  foreach ($folder in $Bin, $Downloads, (Join-Path $Root 'check'), $State) { Remove-Folder $folder | Out-Null }
  Remove-Item -LiteralPath (Join-Path $Root 'install.ps1'), $Log -Force -ErrorAction SilentlyContinue
  if (@(Get-ChildItem -LiteralPath $Root -Force).Count -eq 0) { Remove-Item -LiteralPath $Root -Force }
  $signInLeft = if ($signIn.Count -gt 0) { Get-Text 'left_sign_in' @{ command = ($signIn -join '; ') } } else { '' }
  Write-ForUser @((Get-Text 'uninstalled'), $schedule, $ghLeft, $signInLeft)
}

if (-not $Language) { $Language = 'en'; if ((Get-Content -LiteralPath (Join-Path $State 'language') -ErrorAction SilentlyContinue) -eq 'es') { $Language = 'es' } }
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-ForUser @(Get-Text 'not_allowed')
  exit 5
}
if (@($Brain, $ToolsOnly.IsPresent, $Update.IsPresent, $Uninstall.IsPresent | Where-Object { $_ }).Count -ne 1 -or ($From -and (-not $Brain -or $From -notmatch '^(github|[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._][A-Za-z0-9._-]*)$'))) { [Console]::Error.WriteLine($Usage); exit 2 }
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
$env:PYTHONUTF8 = '1'
$env:Path = "$System32;$env:SystemRoot;$(Join-Path $System32 'WindowsPowerShell\v1.0')"
foreach ($variable in 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'NODE_OPTIONS', 'PYTHONHOME', 'PYTHONPATH') { Remove-Item "Env:$variable" -ErrorAction SilentlyContinue }
$chip = "$env:PROCESSOR_ARCHITEW6432$env:PROCESSOR_ARCHITECTURE"
$System = if ($chip -match 'ARM64' -or "$([Environment]::GetEnvironmentVariable('PROCESSOR_IDENTIFIER'))" -match '^ARM') { 'windows-arm64' } else { 'windows-x64' }
if ($Brain) {
  $Brain = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Brain).TrimEnd('\')
  $Asked = "-Brain `"$Brain`" -Language $Language$(if ($From) { " -From $From" })"
} elseif ($Update) { $Asked = "-Update$(if ($Version) { " -Version $Version" }) -Language $Language" }
else { $Asked = "-ToolsOnly -Language $Language" }

if ($Update) { Update-All }
elseif ($Uninstall) { Uninstall-All }
else { Install-All }
exit 0
