# The host has already run the appropriate profiles unless -NoProfile was
# requested. Keep user functions, key bindings and profile variables intact.
[Console]::InputEncoding = [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$global:__bbClock = $null
$global:__bbHistoryId = $null
$global:__bbReadLine = $function:PSConsoleHostReadLine
try {
    PSReadLine\Set-PSReadLineOption -HistorySaveStyle SaveNothing -ErrorAction Stop
} catch {
    Remove-Module PSReadLine -ErrorAction SilentlyContinue
    $global:__bbReadLine = $null
}

if (Get-Module PSReadLine) {
    # Use a child scope for local options, even with a strict user profile.
    & {
        Set-StrictMode -Off
        $parameters = (Get-Command PSReadLine\Set-PSReadLineOption).Parameters
        $current = PSReadLine\Get-PSReadLineOption
        # Compare against this version's defaults rather than assuming that
        # every profile configures (or doesn't configure) the line editor.
        try { $defaults = [Microsoft.PowerShell.PSConsoleReadLineOptions]::new($Host.Name, $false) }
        catch {
            try { $defaults = [Microsoft.PowerShell.PSConsoleReadLineOptions]::new($Host.Name) }
            catch { $defaults = $null }
        }
        $isolated = [Environment]::GetCommandLineArgs() -contains '-NoProfile'
        if ($parameters.ContainsKey('Colors') -and ($defaults -or $isolated)) {
            $colors = @{
                Command='Blue'; Parameter='Yellow'; String='Green'; Variable='Magenta'
                Operator='Magenta'; Comment='DarkGray'; Keyword='Cyan'; Error='Red'
            }
            foreach ($key in @($colors.Keys)) {
                $property = "${key}Color"
                if ($defaults -and $current.$property -ne $defaults.$property) { $colors.Remove($key) }
            }
            if ($colors.Count) {
                PSReadLine\Set-PSReadLineOption -Colors $colors -ErrorAction SilentlyContinue
            }
        }
        if ($parameters.ContainsKey('PredictionSource')) {
            # Don't replace a profile's history filter or predictor. Otherwise
            # suggest only simple commands from this session, never credentials.
            if (!$current.AddToHistoryHandler -or $current.AddToHistoryHandler -eq $defaults.AddToHistoryHandler) {
                PSReadLine\Set-PSReadLineOption -AddToHistoryHandler {
                    param([string]$line)
                    return $line.Length -le 160 -and
                        $line -match '^(git|cargo|npm|pnpm|yarn|bun|go|rustup|node|python3?|make|cmake|ls|pwd|cd|tree|which|find|rg|cat|head|tail|mkdir|clear|Get-ChildItem|Set-Location|Get-Command)( [\w./~\\-]+)+$' -and
                        $line -notmatch '(auth|token|secret|pass|key|private|credential|cookie|login|\.env|\.npmrc|\.ssh|\.aws|\.config|\.netrc|[\w-]{32})'
                } -ErrorAction SilentlyContinue
                if (![Console]::IsOutputRedirected -and
                    ($isolated -or ($current.PredictionSource -eq 'None' -and $defaults.PredictionSource -eq 'None'))) {
                    # PSReadLine can throw even with SilentlyContinue on a host
                    # without VT support. Keep editing and prompt integration.
                    try { PSReadLine\Set-PSReadLineOption -PredictionSource History -ErrorAction Stop }
                    catch { }
                }
            }
        }
    }
    if (!$global:__bbReadLine) { $global:__bbReadLine = $function:PSConsoleHostReadLine }
}
# Delegate actual editing to the active reader, including profile wrappers.
# The input itself never goes into the OSC messages.
if ($global:__bbReadLine) {
    function global:PSConsoleHostReadLine {
        $line = & $global:__bbReadLine
        if (![string]::IsNullOrWhiteSpace($line)) {
            [Console]::Write("$([char]27)]633;C$([char]7)")
            $global:__bbClock = [Diagnostics.Stopwatch]::StartNew()
        }
        return $line
    }
}

function global:Get-BinBotBranch {
    if ($PWD.Provider.Name -ne 'FileSystem') { return '' }
    $root = [IO.DirectoryInfo]$PWD.Path
    while ($root -and !(Test-Path -LiteralPath (Join-Path $root.FullName '.git'))) {
        $root = $root.Parent
    }
    if (!$root) { return '' }
    $git = Get-Command git.exe -CommandType Application -ErrorAction Ignore | Select-Object -First 1
    if (!$git -or $git.Source.StartsWith($root.FullName.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { return '' }
    $exe = $git.Source
    $systemConfig = $env:GIT_CONFIG_NOSYSTEM
    $globalConfig = $env:GIT_CONFIG_GLOBAL
    try {
        $env:GIT_CONFIG_NOSYSTEM = '1'
        $env:GIT_CONFIG_GLOBAL = 'NUL'
        if (& $exe config --get-regexp '^filter\..*\.(clean|process)$' 2>$null) {
            return (& $exe symbolic-ref --short HEAD 2>$null)
        }
        $lines = @(& $exe --no-optional-locks --no-pager -c 'core.fsmonitor=false' -c 'core.hooksPath=NUL' status '--porcelain=v1' -b '--ignore-submodules=all' 2>$null | Select-Object -First 2)
    } finally {
        $env:GIT_CONFIG_NOSYSTEM = $systemConfig
        $env:GIT_CONFIG_GLOBAL = $globalConfig
    }
    if (!$lines.Count) { return '' }
    $name = $lines[0] -replace '^## (No commits yet on |Initial commit on )?', '' -replace '\.\.\..*$', ''
    if ($lines.Count -gt 1) { $name += '*' }
    return $name
}

# Use the built-in BinBot prompt for the stock host only. Keep profile
# prompts (including modules) between the same OSC input markers.
$global:__bbPrompt = $function:prompt
if ($global:__bbPrompt -and !$global:__bbPrompt.File -and
    $global:__bbPrompt.ToString() -match '(?s)^\s*"PS .*\$nestedPromptLevel.*System.Management.Automation.dll-help.xml') {
    $global:__bbPrompt = $null
}
function global:prompt {
    $ok = $?
    Set-StrictMode -Off
    $nativeCode = $global:LASTEXITCODE
    $esc = [char]27
    $bel = [char]7
    $osc = "$esc]633;"
    $result = ''
    $color = 32
    $entry = Get-History -Count 1
    # -Command itself can appear as an entry at startup. Never report a
    # completion for it before the first user prompt.
    if ($global:__bbClock -or ($null -ne $global:__bbHistoryId -and $entry -and $entry.Id -ne $global:__bbHistoryId)) {
        if ($global:__bbClock) {
            $ms = $global:__bbClock.ElapsedMilliseconds
            $global:__bbClock = $null
        } else {
            # Get-History still provides completion timing without PSReadLine.
            $ms = [long]($entry.EndExecutionTime - $entry.StartExecutionTime).TotalMilliseconds
        }
        $code = 0
        if (!$ok) {
            $color = 31
            $code = if ($nativeCode) { $nativeCode } else { 1 }
            $result = "  $esc[31m✗ Exit $code$esc[0m"
        }
        if ($ms -ge 1000) {
            if (!$result) { $result = "  $esc[32m✓$esc[0m" }
            $result += " $esc[90m$('{0:F2}' -f ($ms / 1000))s$esc[0m"
        }
        [Console]::Write("${osc}D;$code;$ms$bel")
    }
    $global:__bbHistoryId = if ($entry) { $entry.Id } else { 0 }
    $cwd = $PWD.Path -replace '\p{Cc}', ''
    try { $branch = [string](Get-BinBotBranch) -replace '\p{Cc}', '' }
    catch { $branch = '' }
    finally { $global:LASTEXITCODE = $nativeCode }
    [Console]::Write("${osc}P;Cwd=$cwd$bel${osc}P;Branch=$branch$bel${osc}A$bel")
    if ($global:__bbPrompt) {
        try {
            $custom = & $global:__bbPrompt
            return ($custom -join '') + "${osc}B$bel"
        } catch {
            # A broken theme must not leave the terminal without a prompt.
        } finally {
            $global:LASTEXITCODE = $nativeCode
        }
    }
    $width = [Math]::Max(24, [Console]::WindowWidth - 42)
    if ($cwd.Length -gt $width) { $cwd = '…' + $cwd.Substring($cwd.Length - $width + 1) }
    if ($branch.Length -gt 24) { $branch = '…' + $branch.Substring($branch.Length - 23) }
    if ($branch) { $branch = "  $esc[35m$branch$esc[0m" }
    return "$esc[34mPS $cwd$esc[0m$branch$result`r`n$esc[${color}m❯$esc[0m ${osc}B$bel"
}
