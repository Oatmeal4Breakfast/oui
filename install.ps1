#Requires -Version 5.1
<#
.SYNOPSIS
  Install the oui CLI from GitHub Releases.
.PARAMETER Version
  Release version to install, e.g. "0.1.0" or "v0.1.0". Defaults to latest.
.PARAMETER InstallDir
  Directory to install oui.exe into.
.PARAMETER NoPathUpdate
  Skip adding the install directory to the user PATH.
#>
[CmdletBinding()]
param(
    [string]$Version = "latest",
    [string]$InstallDir = "",
    [switch]$NoPathUpdate
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$repo = if ($env:OUI_REPO) { $env:OUI_REPO } else { "Oatmeal4Breakfast/oui" }

if (-not $InstallDir) {
    $localAppData = $env:LOCALAPPDATA
    if (-not $localAppData) {
        $localAppData = Join-Path $env:USERPROFILE "AppData\Local"
    }
    $InstallDir = Join-Path $localAppData "Programs\oui"
}

# RuntimeInformation.OSArchitecture returns $null in some Windows PowerShell
# 5.1 sessions, so use the environment variables Windows always sets instead.
$rawArchitecture = if ($env:PROCESSOR_ARCHITEW6432) {
    $env:PROCESSOR_ARCHITEW6432
}
elseif ($env:PROCESSOR_ARCHITECTURE) {
    $env:PROCESSOR_ARCHITECTURE
}
else {
    ""
}

switch ($rawArchitecture.Trim().ToUpperInvariant()) {
    "AMD64" { $asset = "oui-windows-x64.exe" }
    "ARM64" { $asset = "oui-windows-arm64.exe" }
    "X86" {
        throw "oui: 32-bit Windows is not supported. Download the x64 binary from https://github.com/$repo/releases."
    }
    default {
        throw "oui: could not determine the Windows architecture (PROCESSOR_ARCHITECTURE='$env:PROCESSOR_ARCHITECTURE', PROCESSOR_ARCHITEW6432='$env:PROCESSOR_ARCHITEW6432')."
    }
}

$baseUrl = if ($env:OUI_BASE_URL) {
    $env:OUI_BASE_URL.TrimEnd("/")
}
else {
    "https://github.com/$repo/releases"
}

if ($Version -eq "latest") {
    $url = "$baseUrl/latest/download/$asset"
}
else {
    $tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
    $url = "$baseUrl/download/$tag/$asset"
}

# Windows PowerShell 5.1 may still default to an older TLS version.
try {
    [Net.ServicePointManager]::SecurityProtocol =
        [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
}
catch {
    # Newer PowerShell versions already negotiate TLS correctly.
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$destination = Join-Path $InstallDir "oui.exe"
$temp = Join-Path ([System.IO.Path]::GetTempPath()) ("oui-" + [guid]::NewGuid().ToString("N") + ".exe")

Write-Host "Downloading $url..."
try {
    Invoke-WebRequest -Uri $url -OutFile $temp -UseBasicParsing
    Move-Item -Path $temp -Destination $destination -Force
    if (Get-Command Unblock-File -ErrorAction SilentlyContinue) {
        Unblock-File -Path $destination
    }
}
finally {
    if (Test-Path $temp) {
        Remove-Item -Force $temp -ErrorAction SilentlyContinue
    }
}

if (-not $NoPathUpdate) {
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $entries = @($userPath -split ";" | Where-Object { $_ })
    if ($entries -notcontains $InstallDir) {
        $entries += $InstallDir
        [Environment]::SetEnvironmentVariable("Path", ($entries -join ";"), "User")
        Write-Host "Added $InstallDir to your user PATH. Restart your terminal to use it."
    }

    $sessionEntries = @($env:Path -split ";" | Where-Object { $_ })
    if ($sessionEntries -notcontains $InstallDir) {
        $env:Path = "$env:Path;$InstallDir"
    }
}

try {
    & $destination --version
}
catch {
    Write-Warning "Installed oui, but running it failed: $_"
}
Write-Host "Installed oui to $destination"
