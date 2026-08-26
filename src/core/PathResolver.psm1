# PathResolver Module - Smart Environment Path Resolution Engine
# Monitors registry hives and programmatically updates the live process environment PATH
# without requiring system reboot or spawning blocking sub-shells

function Initialize-PathResolver {
    <#
    .SYNOPSIS
    Initialize the smart path resolution engine
    
    .DESCRIPTION
    Establishes monitoring for system and user environment variables,
    caches current PATH, and sets up registry watchers for tool installations
    #>
    
    param([string]$LogPath = "$env:TEMP\PathResolver.log")
    
    Write-Host "[PathResolver] Initializing smart environment path resolution..." -ForegroundColor Cyan
    
    $Global:PathResolverState = @{
        OriginalPath = $env:Path
        SystemRegistryPath = "HKLM:\System\CurrentControlSet\Control\Session Manager\Environment"
        UserRegistryPath = "HKCU:\Environment"
        CachedPaths = @()
        LastUpdateTime = Get-Date
        LogFile = $LogPath
    }
    
    # Cache initial paths
    $Global:PathResolverState.CachedPaths = @(
        Get-EnvironmentPathFromRegistry -Scope Machine
        Get-EnvironmentPathFromRegistry -Scope User
    )
    
    Write-Host "[PathResolver] ✓ Initialized with $(($Global:PathResolverState.CachedPaths | Measure-Object).Count) paths cached" -ForegroundColor Green
}

function Get-EnvironmentPathFromRegistry {
    <#
    .SYNOPSIS
    Retrieve PATH environment variable from registry hive
    
    .PARAMETER Scope
    Registry scope: Machine or User
    #>
    
    param(
        [ValidateSet('Machine', 'User')]
        [string]$Scope = 'User'
    )
    
    try {
        $regPath = if ($Scope -eq 'Machine') {
            "HKLM:\System\CurrentControlSet\Control\Session Manager\Environment"
        } else {
            "HKCU:\Environment"
        }
        
        $pathValue = (Get-ItemProperty -Path $regPath -Name Path -ErrorAction SilentlyContinue).Path
        return $pathValue -split ';' | Where-Object { $_ }
    }
    catch {
        Write-Host "[PathResolver] Warning: Failed to read $Scope registry PATH: $($_.Exception.Message)" -ForegroundColor Yellow
        return @()
    }
}

function Get-NewPathsFromRegistry {
    <#
    .SYNOPSIS
    Scan registry for newly added paths since last call
    
    .DESCRIPTION
    Performs deep registry sweep comparing current paths against cached entries.
    Returns only new paths detected (e.g., CUDA bin directory, Python Scripts folder).
    #>
    
    $currentMachinePaths = Get-EnvironmentPathFromRegistry -Scope Machine
    $currentUserPaths = Get-EnvironmentPathFromRegistry -Scope User
    $allCurrentPaths = $currentMachinePaths + $currentUserPaths
    
    $newPaths = @()
    
    foreach ($path in $allCurrentPaths) {
        if ($path -and $Global:PathResolverState.CachedPaths -notcontains $path) {
            $newPaths += $path
            Write-Host "[PathResolver] Detected new path: $path" -ForegroundColor Green
        }
    }
    
    return $newPaths
}

function Update-ProcessPathEnvironment {
    <#
    .SYNOPSIS
    Refresh the live process environment PATH without spawning sub-shell
    
    .DESCRIPTION
    Programmatically updates the current PowerShell session's `$env:Path` variable
    with newly discovered paths from registry. Executes synchronously in current thread.
    #>
    
    Write-Host "[PathResolver] Scanning registry for path updates..." -ForegroundColor Cyan
    
    try {
        # Get all paths from both registry scopes
        $systemPaths = Get-EnvironmentPathFromRegistry -Scope Machine
        $userPaths = Get-EnvironmentPathFromRegistry -Scope User
        
        # Combine and deduplicate
        $allPaths = @()
        $allPaths += $systemPaths
        $allPaths += $userPaths
        $allPaths = $allPaths | Select-Object -Unique | Where-Object { $_ }
        
        # Update current session PATH
        $env:Path = $allPaths -join ';'
        
        # Log update
        $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        $logEntry = "[$timestamp] PATH updated with $($allPaths.Count) entries"
        Add-Content -Path $Global:PathResolverState.LogFile -Value $logEntry -ErrorAction SilentlyContinue
        
        Write-Host "[PathResolver] ✓ Environment PATH refreshed in current session ($($allPaths.Count) entries)" -ForegroundColor Green
        return $true
    }
    catch {
        Write-Host "[PathResolver] ✗ Failed to update PATH: $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

function Verify-ToolBinaryPath {
    <#
    .SYNOPSIS
    Verify that a tool's binary is accessible in the current PATH
    
    .PARAMETER ToolName
    Name of the tool to verify
    
    .PARAMETER BinaryName
    Executable name (e.g., 'ollama.exe', 'python.exe')
    #>
    
    param(
        [string]$ToolName,
        [string]$BinaryName
    )
    
    $binaryPath = Get-Command $BinaryName -ErrorAction SilentlyContinue
    
    if ($binaryPath) {
        Write-Host "[PathResolver] ✓ $ToolName binary verified at: $($binaryPath.Source)" -ForegroundColor Green
        return $true
    }
    else {
        Write-Host "[PathResolver] ✗ $ToolName binary not found in PATH" -ForegroundColor Red
        return $false
    }
}

function Resolve-ToolPath {
    <#
    .SYNOPSIS
    Resolve the full path to a tool's installation directory
    
    .PARAMETER ToolName
    Name of the tool to resolve
    #>
    
    param([string]$ToolName)
    
    # Search common installation paths
    $searchPaths = @(
        "$env:ProgramFiles\$ToolName",
        "$env:ProgramFiles\*$ToolName*",
        "${env:ProgramFiles(x86)}\$ToolName",
        "${env:ProgramFiles(x86)}\*$ToolName*",
        "$env:LocalAppData\$ToolName",
        "$env:LocalAppData\*$ToolName*"
    )
    
    foreach ($pattern in $searchPaths) {
        $found = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) {
            return $found.FullName
        }
    }
    
    return $null
}

function Watch-RegistryPath {
    <#
    .SYNOPSIS
    Monitor registry for PATH modifications (asynchronous watcher)
    
    .PARAMETER IntervalSeconds
    How often to poll registry for changes (default: 30 seconds)
    #>
    
    param([int]$IntervalSeconds = 30)
    
    Write-Host "[PathResolver] Starting registry monitoring (every $IntervalSeconds seconds)..." -ForegroundColor Cyan
    
    $script:RegistryWatchActive = $true
    
    while ($script:RegistryWatchActive) {
        Start-Sleep -Seconds $IntervalSeconds
        
        $newPaths = Get-NewPathsFromRegistry
        
        if ($newPaths.Count -gt 0) {
            Write-Host "[PathResolver] Detected $($newPaths.Count) new path entries" -ForegroundColor Yellow
            Update-ProcessPathEnvironment
        }
    }
}

function Stop-RegistryWatch {
    <#
    .SYNOPSIS
    Stop the registry monitoring watcher
    #>
    
    $script:RegistryWatchActive = $false
    Write-Host "[PathResolver] Registry watch stopped" -ForegroundColor Cyan
}

# Export module functions
Export-ModuleMember -Function @(
    'Initialize-PathResolver',
    'Get-EnvironmentPathFromRegistry',
    'Get-NewPathsFromRegistry',
    'Update-ProcessPathEnvironment',
    'Verify-ToolBinaryPath',
    'Resolve-ToolPath',
    'Watch-RegistryPath',
    'Stop-RegistryWatch'
)
