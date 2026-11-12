# WP-NECO 翻訳「高品質モード」サーバーの起動（Windows）。setup-windows.ps1 の後に使います。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
if ( -not ( Test-Path 'neco-8b.conf' ) ) { throw '先に setup-windows.ps1 を実行してください。' }
$conf = @{}
Get-Content -Encoding UTF8 'neco-8b.conf' | ForEach-Object { if ( $_ -match '^([A-Z]+)=(.*)$' ) { $conf[ $matches[1] ] = $matches[2] } }
$server = Get-ChildItem -Recurse -Filter 'llama-server.exe' runtime | Select-Object -First 1
if ( -not $server ) { throw 'runtime\ に llama-server.exe がありません。setup-windows.ps1 をやり直してください。' }
if ( -not ( Test-Path $conf.MODEL ) ) { throw "モデルがありません：$($conf.MODEL)" }
# Options differ between llama.cpp releases: optional ones are passed only when supported.
$help = ( & $server.FullName --help 2>&1 | Out-String )
function Test-Option( [string]$Name ) { return $help -match ( [regex]::Escape( $Name ) + '\b' ) }
$serverArgs = @(
	'--model', $conf.MODEL,
	'--jinja', '--chat-template-file', $conf.TEMPLATE,
	'--alias', 'plamo-3-translate',
	'--ctx-size', '16384', '--parallel', '1',
	'--host', '127.0.0.1', '--port', $conf.PORT
)
foreach ( $flag in @( '--no-prefill-assistant', '--no-context-shift', '--offline', '--no-webui' ) ) {
	if ( Test-Option $flag ) { $serverArgs += $flag }
}
if ( Test-Option '--cors-origins' ) {
	$serverArgs += @( '--cors-origins', $conf.ORIGINS )
	if ( Test-Option '--no-cors-credentials' ) { $serverArgs += '--no-cors-credentials' }
} else {
	Write-Host '注意：この llama.cpp には接続元（CORS）を絞る設定がありません。サーバーはこの PC（127.0.0.1）からの接続だけを受け付けます。'
}
if ( $conf.DEVICE ) { $serverArgs += @( '--device', $conf.DEVICE ) }
Write-Host 'PLaMo 3 Translate 8B を起動しています。翻訳中はこのウィンドウを開いたままにしてください。'
Write-Host "接続先： http://127.0.0.1:$($conf.PORT)　許可したオリジン： $($conf.ORIGINS)"
& $server.FullName @args
