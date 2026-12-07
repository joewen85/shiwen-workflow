$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$envMap = @{}
Get-Content -LiteralPath (Join-Path $projectRoot '.env') | ForEach-Object {
  if ($_ -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
    $envMap[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'")
  }
}
$baseUrl = $envMap['COZE_SUPABASE_URL'].TrimEnd('/')
$serviceKey = $envMap['COZE_SUPABASE_SERVICE_ROLE_KEY']
if (-not $baseUrl -or -not $serviceKey) { throw 'Supabase credentials unavailable' }

$headers = @{ apikey = $serviceKey; Prefer = 'return=minimal'; 'User-Agent' = 'workflow-platform-minute-migration/1.0' }
$completeMarker = 'time-unit-minutes-v1-complete'
$progressMarker = 'time-unit-minutes-v1-in-progress'

function Invoke-TableGet([string]$table, [string]$query = 'select=*') {
  $uri = $baseUrl + '/rest/v1/' + $table + '?' + $query
  $response = Invoke-RestMethod -Uri $uri -Headers $headers -Method Get -TimeoutSec 120
  $items = [System.Collections.Generic.List[object]]::new()
  foreach ($item in $response) { $items.Add($item) }
  return $items
}

function Invoke-TablePatch([string]$table, [string]$filter, [hashtable]$body) {
  $uri = $baseUrl + '/rest/v1/' + $table + '?' + $filter
  $json = $body | ConvertTo-Json -Depth 100 -Compress
  $utf8Body = [Text.Encoding]::UTF8.GetBytes($json)
  Invoke-RestMethod -Uri $uri -Headers $headers -Method Patch -ContentType 'application/json; charset=utf-8' -Body $utf8Body -TimeoutSec 120 | Out-Null
}

function Convert-NumericTextTable([string]$table, [string]$field) {
  $changed = 0
  foreach ($row in Invoke-TableGet $table) {
    $text = [string]$row.$field
    $number = 0.0
    if (-not [double]::TryParse($text, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$number)) { continue }
    $minutes = [Math]::Round($number * 60, 2)
    Invoke-TablePatch $table ('id=eq.' + [Uri]::EscapeDataString([string]$row.id)) @{ $field = [string]$minutes }
    $changed++
  }
  return $changed
}

if ((Invoke-TableGet 'health_check' ('select=id&status=eq.' + [Uri]::EscapeDataString($completeMarker) + '&limit=1')).Count -gt 0) {
  Write-Output 'migration_status=already_complete'
  exit 0
}
if ((Invoke-TableGet 'health_check' ('select=id&status=eq.' + [Uri]::EscapeDataString($progressMarker) + '&limit=1')).Count -gt 0) {
  throw 'A previous minute migration stopped while in progress. Restore the verified backup before retrying.'
}

$markerUri = $baseUrl + '/rest/v1/health_check'
Invoke-RestMethod -Uri $markerUri -Headers $headers -Method Post -ContentType 'application/json' -Body (@{ status = $progressMarker } | ConvertTo-Json -Compress) -TimeoutSec 120 | Out-Null

$workflowCount = 0
$beforeWorkflowTotal = 0.0
$afterWorkflowTotal = 0.0
foreach ($row in Invoke-TableGet 'workflows') {
  $canvas = if ($row.canvas_data) { $row.canvas_data } else { [pscustomobject]@{} }
  if ([string]$canvas.timeUnit -eq 'minutes') { continue }
  $estimated = if ($null -eq $row.estimated_time) { $null } else { [double]$row.estimated_time }
  if ($null -ne $estimated) {
    $beforeWorkflowTotal += $estimated
    $estimated = [Math]::Round($estimated * 60, 2)
    $afterWorkflowTotal += $estimated
  }
  if ($canvas.activityTask -and $null -ne $canvas.activityTask.estimatedHours) {
    $canvas.activityTask.estimatedHours = [Math]::Round(([double]$canvas.activityTask.estimatedHours) * 60, 2)
  }
  $canvas | Add-Member -NotePropertyName timeUnit -NotePropertyValue 'minutes' -Force
  Invoke-TablePatch 'workflows' ('id=eq.' + [Uri]::EscapeDataString([string]$row.id)) @{ estimated_time = $estimated; canvas_data = $canvas }
  $workflowCount++
}

$fixedCount = Convert-NumericTextTable 'fixed_works' 'duration'
$meetingRegistrationCount = Convert-NumericTextTable 'meeting_registrations' 'duration'
$meetingRegisterCount = Convert-NumericTextTable 'meeting_registers' 'estimated_time'

$weightCount = 0
foreach ($row in Invoke-TableGet 'estimated_time_weights') {
  $from = if ($null -eq $row.hours_from) { $null } else { [Math]::Round(([double]$row.hours_from) * 60, 2) }
  $to = if ($null -eq $row.hours_to) { $null } else { [Math]::Round(([double]$row.hours_to) * 60, 2) }
  Invoke-TablePatch 'estimated_time_weights' ('id=eq.' + [Uri]::EscapeDataString([string]$row.id)) @{ hours_from = $from; hours_to = $to }
  $weightCount++
}

if ([Math]::Abs($afterWorkflowTotal - ($beforeWorkflowTotal * 60)) -gt 0.01) { throw 'Workflow duration total verification failed' }

Invoke-TablePatch 'health_check' ('status=eq.' + [Uri]::EscapeDataString($progressMarker)) @{
  status = $completeMarker
  checked_at = (Get-Date).ToUniversalTime().ToString('o')
}

Write-Output 'migration_status=complete'
Write-Output ('workflows_converted=' + $workflowCount)
Write-Output ('workflow_total_before_hours=' + $beforeWorkflowTotal)
Write-Output ('workflow_total_after_minutes=' + $afterWorkflowTotal)
Write-Output ('fixed_works_converted=' + $fixedCount)
Write-Output ('meeting_registrations_converted=' + $meetingRegistrationCount)
Write-Output ('meeting_registers_converted=' + $meetingRegisterCount)
Write-Output ('estimated_time_weights_converted=' + $weightCount)
