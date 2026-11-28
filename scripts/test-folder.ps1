# Reserve a unique name for a Windows fixture. Callers create it inside try
# and remove it in finally, including when a PowerShell pipeline is stopped.
function Get-FixtureFolder([string]$Prefix) {
    Join-Path ([IO.Path]::GetTempPath()) ($Prefix + '-' + [guid]::NewGuid().ToString('N'))
}
function Remove-FixtureFolder([string]$Folder) {
    if (Test-Path -LiteralPath $Folder) {
        Remove-Item -LiteralPath $Folder -Recurse -Force -ErrorAction Stop
    }
}
