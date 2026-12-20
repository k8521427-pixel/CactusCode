
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName Accessibility
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName WindowsBase
$AccessibilityAssemblyPath = [Accessibility.IAccessible].Assembly.Location
$CactusCodeHostSource = @'
@@CACTUSCODE_HOST_CSHARP@@
'@
# Kept apart from $CactusCodeHostSource: elevated cleanup compiles that source alone
# without the UIA client assemblies.
$CactusCodeBoundedUiaSource = @'
@@CACTUSCODE_BOUNDED_UIA_CSHARP@@
'@
$CactusCodeWorkerSource = $CactusCodeHostSource + "`n" + $CactusCodeBoundedUiaSource
$CactusCodeHostRefs = @('System.dll', 'System.Core.dll', 'System.Drawing.dll', $AccessibilityAssemblyPath,
    [System.Windows.Automation.AutomationElement].Assembly.Location,
    [System.Windows.Automation.TreeScope].Assembly.Location,
    [System.Windows.Rect].Assembly.Location)
$CactusCodeHostCacheDir = [string]$env:CACTUSCODE_COMPUTER_HOST_CACHE
$CactusCodeHostBuild = [string]$env:CACTUSCODE_COMPUTER_HOST_BUILD
$CactusCodeHostAssembly = ''
if ($CactusCodeHostCacheDir -and $CactusCodeHostBuild) {
    $CactusCodeHostAssembly = Join-Path $CactusCodeHostCacheDir ('cactuscode-computer-host-' + $CactusCodeHostBuild + '.dll')
}
$CactusCodeHostLoaded = $false
# Loading the cached assembly skips the C# compile that every new worker would
# otherwise repeat; a miss compiles once and publishes it for the next worker.
if ($CactusCodeHostAssembly -and (Test-Path -LiteralPath $CactusCodeHostAssembly)) {
    try { Add-Type -Path $CactusCodeHostAssembly; $CactusCodeHostLoaded = $true } catch { $CactusCodeHostLoaded = $false }
}
if (-not $CactusCodeHostLoaded -and $CactusCodeHostAssembly) {
    try {
        New-Item -ItemType Directory -Force -Path $CactusCodeHostCacheDir | Out-Null
        $CactusCodeHostStaging = $CactusCodeHostAssembly + '.' + [string]$PID + '.tmp'
        Add-Type -ReferencedAssemblies $CactusCodeHostRefs -TypeDefinition $CactusCodeWorkerSource -OutputAssembly $CactusCodeHostStaging
        # A concurrent worker may publish the same build first; either file works.
        Move-Item -LiteralPath $CactusCodeHostStaging -Destination $CactusCodeHostAssembly -Force -ErrorAction SilentlyContinue
        if (Test-Path -LiteralPath $CactusCodeHostStaging) {
            Remove-Item -LiteralPath $CactusCodeHostStaging -Force -ErrorAction SilentlyContinue
        }
        if (Test-Path -LiteralPath $CactusCodeHostAssembly) {
            Add-Type -Path $CactusCodeHostAssembly
            $CactusCodeHostLoaded = $true
        }
    }
    catch { $CactusCodeHostLoaded = $false }
}
if (-not $CactusCodeHostLoaded) {
    Add-Type -ReferencedAssemblies $CactusCodeHostRefs -TypeDefinition $CactusCodeWorkerSource
}
[void][MixWin32]::MakeDpiAware()
$AE = [System.Windows.Automation.AutomationElement]
$TS = [System.Windows.Automation.TreeScope]
$Walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$Sessions = @{}
$script:CurrentSession = $null
$script:CurrentRequest = $null

function Get-SessionState($id) {
    $key = if ($id) { [string]$id } else { 'default' }
    if (-not $Sessions.ContainsKey($key)) {
        $Sessions[$key] = @{
            Map                  = @{}
            Generation           = 0
            Continuation         = $null
            LastFocus            = [IntPtr]::Zero
            HeldPointerTargets   = @{}
            HeldKeys             = @{}
            CursorTheme          = $null
            # Top-level window handle -> owner identity, for windows seen taking
            # the foreground during their own accessibility value write.
            ValueWriteActivators = @{}
        }
    }
    return $Sessions[$key]
}

function Get-CurrentSession {
    if ($null -eq $script:CurrentSession) { throw 'computer session is not initialized' }
    return $script:CurrentSession
}

function Await-WinRt($operation, [Type]$resultType, [int]$timeoutMilliseconds = -1) {
    if ($null -eq $script:WinRtAsTaskGeneric) {
        $script:WinRtAsTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
                Where-Object {
                    $_.Name -eq 'AsTask' -and
                    $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Count -eq 1 -and
                    $_.GetParameters().Count -eq 2 -and
                    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' -and
                    $_.GetParameters()[1].ParameterType -eq [Threading.CancellationToken]
                })[0]
    }
    $asTask = $script:WinRtAsTaskGeneric.MakeGenericMethod($resultType)
    $cancellation = [Threading.CancellationTokenSource]::new()
    try {
        $task = $asTask.Invoke($null, @($operation, $cancellation.Token))
        $grace = if ($timeoutMilliseconds -lt 0) { 0 } else { [Math]::Min(100, $timeoutMilliseconds) }
        $wait = if ($timeoutMilliseconds -lt 0) { -1 } else { $timeoutMilliseconds - $grace }
        if (-not $task.Wait($wait)) {
            $timeout = [TimeoutException]::new('winrt_timeout|WinRT operation exceeded its remaining capture budget')
            try {
                $cancellation.Cancel()
                # Completion can be cancelled or faulted; neither turns timeout into success.
                try { [void]$task.Wait($grace) } catch {}
                $timeout.Data['WinRtCancellation'] = if ($task.IsCompleted) { 'settled' } else { 'unconfirmed' }
            }
            catch { $timeout.Data['WinRtCancellation'] = 'failed' }
            throw $timeout
        }
        return $task.Result
    }
    finally { $cancellation.Dispose() }
}

function Resolve-WindowInfo($title, $windowId) {
    if ($windowId) {
        $handle = [MixWin32]::ParseWindowId([string]$windowId)
        if (-not [MixWin32]::IsWindowHandle($handle)) { throw "window_id is stale or invalid: $windowId" }
        return [MixWin32]::Info($handle)
    }
    if (-not $title) {
        $handle = [MixWin32]::Foreground()
        if (-not [MixWin32]::IsWindowHandle($handle)) { throw 'foreground window not found' }
        return [MixWin32]::Info($handle)
    }
    $exact = New-Object System.Collections.ArrayList
    $partial = New-Object System.Collections.ArrayList
    foreach ($info in [MixWin32]::Windows()) {
        if ($info.Title -eq $title) { [void]$exact.Add($info) }
        elseif ($info.Title -and $info.Title.ToLower().Contains(([string]$title).ToLower())) { [void]$partial.Add($info) }
    }
    if ($exact.Count -eq 1) { return $exact[0] }
    if ($exact.Count -gt 1) {
        $ids = @($exact | ForEach-Object { $_.Id }) -join ' | '
        throw "window title is ambiguous: $title (ids: $ids); use window_id"
    }
    if ($partial.Count -eq 1) { return $partial[0] }
    if ($partial.Count -gt 1) {
        $candidates = @($partial | ForEach-Object { "$($_.Id) $($_.Title)" }) -join ' | '
        throw "window title is ambiguous: $title (matches: $candidates); use window_id"
    }
    throw "window not found: $title"
}

function Find-Window($title, $windowId) {
    $info = Resolve-WindowInfo $title $windowId
    try { return $AE::FromHandle($info.Handle) } catch { throw "window has no UI Automation root: $($info.Id) $($info.Title)" }
}

