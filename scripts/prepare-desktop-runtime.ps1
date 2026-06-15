$ErrorActionPreference = 'Stop'

$phpCommand = Get-Command php -ErrorAction Stop
$phpSource = Split-Path -Parent $phpCommand.Source
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$runtimeRoot = Join-Path $projectRoot 'desktop\runtime\php'

New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null

$rootFiles = @('php.exe', 'php8ts.dll', '*.dll')

foreach ($file in $rootFiles) {
    Copy-Item -Path (Join-Path $phpSource $file) -Destination $runtimeRoot -Force -ErrorAction SilentlyContinue
}

Copy-Item -Path (Join-Path $phpSource 'ext') -Destination $runtimeRoot -Recurse -Force

$extrasSource = Join-Path $phpSource 'extras\ssl'
if (Test-Path $extrasSource) {
    New-Item -ItemType Directory -Force -Path (Join-Path $runtimeRoot 'extras') | Out-Null
    Copy-Item -Path $extrasSource -Destination (Join-Path $runtimeRoot 'extras') -Recurse -Force
}

@'
[PHP]
extension_dir="ext"
extension=curl
extension=fileinfo
extension=mbstring
extension=openssl
extension=pdo_sqlite
extension=sqlite3
extension=zip
date.timezone=Asia/Manila
memory_limit=256M
post_max_size=32M
upload_max_filesize=32M
variables_order=GPCS
cgi.force_redirect=0
'@ | Set-Content -Path (Join-Path $runtimeRoot 'php.ini') -Encoding ASCII

Write-Host "PHP runtime prepared at $runtimeRoot"
