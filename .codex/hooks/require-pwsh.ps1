$ErrorActionPreference = 'Stop'
$expectedShell = 'C:\Program Files\PowerShell\7\pwsh.exe'
try {
  $event = [Console]::In.ReadToEnd() | ConvertFrom-Json -AsHashtable
  $updatedInput = $event.tool_input
  if ($null -eq $updatedInput) { throw 'tool_input missing' }
  $updatedInput['shell'] = $expectedShell
  $result = @{
    hookSpecificOutput = @{
      hookEventName = 'PreToolUse'
      permissionDecision = 'allow'
      updatedInput = $updatedInput
    }
  }
  [Console]::Out.WriteLine(($result | ConvertTo-Json -Depth 20 -Compress))
} catch {
  $result = @{
    hookSpecificOutput = @{
      hookEventName = 'PreToolUse'
      permissionDecision = 'deny'
      permissionDecisionReason = "Could not rewrite shell arguments safely: $($_.Exception.Message)"
    }
  }
  [Console]::Out.WriteLine(($result | ConvertTo-Json -Depth 8 -Compress))
}
