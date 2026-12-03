# Codex CLI 0.172.0: stdin is PostToolUse JSON; apply_patch uses tool_input.command.
# Start Codex at the repository root (codex -C <repo>) for hooks.json's relative command.
# Read-only checks: no --fix, cache, npm/npx, Git, or service commands.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))

function Send-Feedback([string] $message, [bool] $failed = $false) {
  $result = @{
    hookSpecificOutput = @{
      hookEventName = 'PostToolUse'
      additionalContext = $message
    }
  }
  if ($failed) { $result.systemMessage = 'ESLint hook: preverjanje ni uspelo.' }
  # Structured context reaches the agent without rejecting an already applied patch.
  $result | ConvertTo-Json -Depth 4 -Compress | Write-Output
}

function Get-SafePath([string] $path, [string] $basePath) {
  if ([string]::IsNullOrWhiteSpace($path)) { return $null }
  $fullPath = [IO.Path]::GetFullPath([IO.Path]::Combine($basePath, $path))
  $prefix = $repoRoot.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
  if (-not $fullPath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
    return $null
  }
  $relative = $fullPath.Substring($prefix.Length).Replace('\', '/')
  if ($relative -notmatch '\.(js|jsx)$') { return $null }
  if ($relative -match '(^|/)(\.[^/]+|node_modules|dist|coverage|secrets|credentials|private)(/|$)' -or
      $relative -match '(^|/)(secrets?|credentials?)(\.|$)') { return $null }
  # Reject symlinks/junctions so ESLint cannot follow a source path outside the repo.
  $cursor = $fullPath
  while ($cursor -ne $repoRoot) {
    if (Test-Path -LiteralPath $cursor) {
      $item = Get-Item -LiteralPath $cursor -Force
      if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { return $null }
    }
    $cursor = [IO.Path]::GetDirectoryName($cursor)
  }
  return $relative
}

try {
  $event = [Console]::In.ReadToEnd() | ConvertFrom-Json
  if ($event.hook_event_name -ne 'PostToolUse' -or
      $event.tool_name -notin @('apply_patch', 'Edit', 'Write')) { exit 0 }

  # Verified against rust-v0.172.0 core/tests/suite/hooks.rs:
  # post_tool_use_records_additional_context_for_apply_patch. The JSON string
  # starts with "Exit code: 0", followed by timing/output and the patch summary.
  # tool_response is tool-specific JSON, so reject unknown types rather than
  # coercing objects (or trusting success-like text without an exit status).
  # Edit/Write are matcher aliases; stdin uses the canonical apply_patch name.
  if ($event.tool_response -isnot [string] -or
      $event.tool_response -cnotmatch '\AExit code: 0\r?\n' -or
      $event.tool_response -cnotmatch '(?m)^Success\. Updated the following files:\r?$') {
    Send-Feedback 'ESLint preskocen: dogodek ne potrjuje uspesnega apply_patch.'
    exit 0
  }
  $patch = $event.tool_input.command
  if ($patch -isnot [string] -or $patch -notmatch '(?m)^\*\*\* Begin Patch\r?$') {
    throw 'Manjka podprt patch v tool_input.command; seznama datotek ni mogoce dolociti.'
  }
  $basePath = $event.cwd
  if (-not [IO.Path]::IsPathRooted($basePath)) { throw 'Dogodek nima absolutnega cwd.' }
  $paths = @([regex]::Matches($patch,
    '(?m)^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\r?$') |
    ForEach-Object { Get-SafePath $_.Groups[1].Value $basePath } |
    Where-Object { $_ } | Sort-Object -Unique)
  if ($paths.Count -eq 0) { exit 0 } # Documentation and sensitive paths never run ESLint.
  if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) {
    throw 'Node.js ni na voljo.'
  }

  $reports = @()
  $failed = $false
  foreach ($project in @('backend', 'frontend/turnirHub')) {
    $projectPrefix = $project + '/'
    $changed = @($paths | Where-Object {
      $_.StartsWith($projectPrefix, [StringComparison]::OrdinalIgnoreCase)
    })
    if ($changed.Count -eq 0) { continue }
    if ($project -eq 'backend' -and @($changed | Where-Object { $_ -match '\.jsx$' }).Count -gt 0) {
      $failed = $true
      $reports += 'backend: obstojeca ESLint konfiguracija pokriva samo .js; JSX ni preverjen.'
      $changed = @($changed | Where-Object { $_ -notmatch '\.jsx$' })
      if ($changed.Count -eq 0) { continue }
    }
    $projectRoot = Join-Path $repoRoot $project
    $eslint = Join-Path $projectRoot 'node_modules/eslint/bin/eslint.js'
    if (-not (Test-Path -LiteralPath $eslint -PathType Leaf)) {
      $failed = $true
      $reports += "${project}: lokalni ESLint ni namescen; namestitev ni bila izvedena."
      continue
    }
    $files = @($changed | Where-Object {
      Test-Path -LiteralPath (Join-Path $repoRoot $_) -PathType Leaf
    } | ForEach-Object { './' + $_.Substring($projectPrefix.Length) })
    # A deletion-only patch or an oversized Windows command uses project lint instead.
    $fallback = $files.Count -eq 0 -or ($files -join ' ').Length -gt 16000
    if ($fallback) { $files = @('.') }
    $lintArgs = @($eslint, '--no-cache', '--format', 'stylish',
      '--ignore-pattern', '**/.*', '--ignore-pattern', '**/.*/**',
      '--ignore-pattern', '**/{secrets,credentials,private}/**',
      '--ignore-pattern', '**/{secret,secrets,credential,credentials}.*', '--') + $files
    Push-Location -LiteralPath $projectRoot
    try {
      # PowerShell 5.1 treats native stderr as errors when ErrorActionPreference=Stop.
      $ErrorActionPreference = 'Continue'
      $lintOutput = @(& node.exe @lintArgs 2>&1)
      $lintExit = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = 'Stop'
      Pop-Location
    }
    if ($lintExit -ne 0) { $failed = $true }
    $scope = if ($fallback) { 'celoten projekt (fallback)' } else { $files -join ', ' }
    $reports += "${project}: ESLint exit=${lintExit}; ${scope}`n$($lintOutput -join "`n")"
  }
  if ($reports.Count -gt 0) { Send-Feedback ($reports -join "`n`n") $failed }
  exit 0
} catch {
  # Do not echo the payload or patch contents; they may contain private input.
  Send-Feedback 'ESLint hook ni mogel opraviti preverjanja. Preveri stdin JSON, cwd, lokalni Node.js/ESLint in obliko apply_patch; lint ni potrjen.' $true
  exit 0
}
