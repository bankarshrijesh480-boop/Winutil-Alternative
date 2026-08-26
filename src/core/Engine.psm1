# NexusUtil Core Engine Module
# Orchestration micro-kernel managing multi-threaded background synchronization,
# error collection matrices, and real-time console output streaming

function Initialize-NexusEngine {
    <#
    .SYNOPSIS
    Initializes the NexusUtil core engine with thread-safe operations
    
    .DESCRIPTION
    Sets up synchronized hashtables, error collection matrices, and console
    streaming infrastructure for multi-threaded background operations
    #>
    
    Write-Host "[Engine] Initializing NexusUtil Core Engine..." -ForegroundColor Cyan
    
    # Thread-safe global state management
    $Global:EngineState = [hashtable]::Synchronized(@{
        IsRunning = $true
        BackgroundJobs = @()
        ErrorMatrix = @()
        ConsoleBuffer = @()
        ProcessQueue = @()
        LockObject = New-Object System.Object
    })
    
    # Initialize console streaming pipeline
    $Global:ConsoleStream = [System.Collections.Queue]::Synchronized((New-Object System.Collections.Queue))
    
    Write-Host "[Engine] ✓ Engine initialized successfully" -ForegroundColor Green
}

function Add-EngineError {
    <#
    .SYNOPSIS
    Thread-safe error collection and logging
    
    .PARAMETER ErrorRecord
    The error record to collect
    
    .PARAMETER Context
    Context describing where the error occurred
    #>
    param(
        [System.Management.Automation.ErrorRecord]$ErrorRecord,
        [string]$Context = "Unknown"
    )
    
    [System.Threading.Monitor]::Enter($Global:EngineState.LockObject)
    try {
        $errorEntry = @{
            Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss.fff"
            Context = $Context
            Exception = $ErrorRecord.Exception.Message
            StackTrace = $ErrorRecord.ScriptStackTrace
            Category = $ErrorRecord.CategoryInfo.Category
        }
        
        $Global:EngineState.ErrorMatrix += $errorEntry
        Write-StreamToConsole "[ERROR] [$Context] $($ErrorRecord.Exception.Message)" -Color Red
    }
    finally {
        [System.Threading.Monitor]::Exit($Global:EngineState.LockObject)
    }
}

function Write-StreamToConsole {
    <#
    .SYNOPSIS
    Thread-safe console output streaming with color support
    
    .PARAMETER Message
    The message to stream
    
    .PARAMETER Color
    The console color for the message
    #>
    param(
        [string]$Message,
        [ValidateSet('Red', 'Green', 'Yellow', 'Cyan', 'White', 'Gray')]
        [string]$Color = 'White'
    )
    
    $streamEntry = @{
        Timestamp = Get-Date -Format "HH:mm:ss"
        Message = $Message
        Color = $Color
    }
    
    $Global:ConsoleStream.Enqueue($streamEntry)
    Write-Host $Message -ForegroundColor $Color
}

function Invoke-BackgroundOperation {
    <#
    .SYNOPSIS
    Execute an operation in a background thread with error handling
    
    .PARAMETER OperationName
    Name identifier for this operation
    
    .PARAMETER ScriptBlock
    The script block to execute
    
    .PARAMETER Arguments
    Arguments to pass to the script block
    #>
    param(
        [string]$OperationName,
        [scriptblock]$ScriptBlock,
        [object[]]$Arguments = @()
    )
    
    Write-StreamToConsole "[Engine] Starting background operation: $OperationName" -Color Cyan
    
    $job = @{
        Name = $OperationName
        StartTime = Get-Date
        Status = "Running"
        Job = $null
    }
    
    try {
        # Execute script block with error handling
        $result = & $ScriptBlock @Arguments
        
        $job.Status = "Completed"
        $job.EndTime = Get-Date
        $job.Result = $result
        
        Write-StreamToConsole "[Engine] ✓ Background operation completed: $OperationName" -Color Green
    }
    catch {
        $job.Status = "Failed"
        $job.EndTime = Get-Date
        $job.Error = $_
        
        Add-EngineError -ErrorRecord $_ -Context "BackgroundOperation:$OperationName"
    }
    
    [System.Threading.Monitor]::Enter($Global:EngineState.LockObject)
    try {
        $Global:EngineState.BackgroundJobs += $job
    }
    finally {
        [System.Threading.Monitor]::Exit($Global:EngineState.LockObject)
    }
    
    return $job
}

function Get-ConsoleStreamOutput {
    <#
    .SYNOPSIS
    Retrieve all queued console output since last call
    
    .DESCRIPTION
    Thread-safe dequeuing of all console stream entries for UI updates
    #>
    
    $output = @()
    
    while ($Global:ConsoleStream.Count -gt 0) {
        $output += $Global:ConsoleStream.Dequeue()
    }
    
    return $output
}

function Get-EngineErrorMatrix {
    <#
    .SYNOPSIS
    Retrieve complete error collection matrix
    
    .DESCRIPTION
    Returns all collected errors from the engine state
    #>
    
    return $Global:EngineState.ErrorMatrix
}

function Get-BackgroundJobStatus {
    <#
    .SYNOPSIS
    Get status of all background jobs
    #>
    
    return $Global:EngineState.BackgroundJobs | Select-Object Name, Status, StartTime, EndTime
}

function Stop-NexusEngine {
    <#
    .SYNOPSIS
    Gracefully shutdown the core engine
    #>
    
    Write-StreamToConsole "[Engine] Initiating graceful shutdown..." -Color Yellow
    
    $Global:EngineState.IsRunning = $false
    
    # Wait for any pending background operations
    $timeout = [datetime]::Now.AddSeconds(10)
    while ($Global:EngineState.BackgroundJobs | Where-Object { $_.Status -eq "Running" } -and [datetime]::Now -lt $timeout) {
        Start-Sleep -Milliseconds 100
    }
    
    Write-StreamToConsole "[Engine] ✓ Engine shutdown complete" -ForegroundColor Green
}

# Export module functions
Export-ModuleMember -Function @(
    'Initialize-NexusEngine',
    'Add-EngineError',
    'Write-StreamToConsole',
    'Invoke-BackgroundOperation',
    'Get-ConsoleStreamOutput',
    'Get-EngineErrorMatrix',
    'Get-BackgroundJobStatus',
    'Stop-NexusEngine'
)
