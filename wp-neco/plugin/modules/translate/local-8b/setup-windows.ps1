# WP-NECO 翻訳「高品質モード」導入ツール（Windows）— 設計書 §7.5.11、D-37
#
# 1. llama.cpp の公式リリース（GitHub: ggml-org/llama.cpp、Vulkan 版）から llama-server を取得
# 2. PLaMo 3 Translate 8B（GGUF）を Hugging Face の公式配布元から取得（利用条件への同意が必要）
# 3. 翻訳に使う WordPress 管理画面のオリジンを設定（CORS）
#
# どのファイルもハッシュ（SHA-256）を配布元の公表値と照合してから使います。
# 使い方：このフォルダーで PowerShell を開き  powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
param(
	[string]$Origins = '',
	[string]$Repo = 'pfnet/plamo-3-translate-8b-GGUF',
	[string]$Quant = 'Q4_K_M'
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$headers = @{ 'User-Agent' = 'wp-neco-local-8b-setup' }

function Test-Hash( [string]$Path, [string]$Expected ) {
	if ( -not $Expected ) { throw "配布元がハッシュを公表していないため、$Path を検証できません。" }
	$actual = ( Get-FileHash -Algorithm SHA256 -Path $Path ).Hash.ToLower()
	if ( $actual -ne $Expected.ToLower() ) {
		Remove-Item -Force $Path
		throw "ハッシュが一致しません：$Path（取得し直してください）"
	}
}

function Get-File( [string]$Url, [string]$Out ) {
	if ( Get-Command Start-BitsTransfer -ErrorAction SilentlyContinue ) {
		Start-BitsTransfer -Source $Url -Destination $Out -DisplayName 'WP-NECO 8B'
	} else {
		Invoke-WebRequest -UseBasicParsing -Headers $headers -Uri $Url -OutFile $Out
	}
}

Write-Host '== 1/3 llama.cpp（公式リリース）を取得します'
$release = Invoke-RestMethod -Headers $headers -Uri 'https://api.github.com/repos/ggml-org/llama.cpp/releases/latest'
$asset = $release.assets | Where-Object { $_.name -match '^llama-.*-bin-win-vulkan-x64\.zip$' } | Select-Object -First 1
if ( -not $asset ) { throw 'Windows 用（Vulkan）の llama.cpp が最新リリースに見つかりません。' }
$zip = Join-Path $root 'runtime.zip'
Get-File $asset.browser_download_url $zip
Test-Hash $zip ( ( $asset.digest -replace '^sha256:', '' ) )
if ( Test-Path runtime ) { Remove-Item -Recurse -Force runtime }
Expand-Archive -Path $zip -DestinationPath runtime
Remove-Item -Force $zip
Set-Content -Encoding UTF8 -Path 'runtime\VERSION.txt' -Value "$($release.tag_name) $($asset.name) $($asset.digest)"
Write-Host "   llama.cpp $($release.tag_name) を runtime\ に置きました。"

Write-Host '== 2/3 PLaMo 3 Translate 8B を取得します'
$tree = Invoke-RestMethod -Headers $headers -Uri "https://huggingface.co/api/models/$Repo/tree/main"
$model = $tree | Where-Object { $_.path -match "$Quant\.gguf$" } | Select-Object -First 1
if ( -not $model ) { throw "$Repo に $Quant の GGUF が見つかりません。" }
Write-Host ''
Write-Host 'PLaMo 3 Translate は「PLaMo Community License」で提供されています。'
Write-Host "利用条件： https://huggingface.co/$Repo"
Write-Host '商用利用には条件があります。必ず全文を読んでから同意してください。'
$answer = Read-Host '利用条件に同意してモデルを取得しますか？（yes / no）'
if ( $answer -ne 'yes' ) { Write-Host '中止しました。'; exit 1 }
New-Item -ItemType Directory -Force model | Out-Null
$modelPath = Join-Path 'model' ( Split-Path -Leaf $model.path )
if ( -not ( Test-Path $modelPath ) ) {
	Write-Host "   $($model.path)（約 $([math]::Round($model.size / 1GB, 1)) GB）を取得しています…"
	Get-File "https://huggingface.co/$Repo/resolve/main/$($model.path)" $modelPath
}
Test-Hash $modelPath $model.lfs.oid
$template = $tree | Where-Object { $_.path -eq 'chat_template.jinja' } | Select-Object -First 1
if ( $template ) {
	Get-File "https://huggingface.co/$Repo/resolve/main/chat_template.jinja" 'model\chat_template.jinja'
} else {
	Copy-Item -Force 'chat_template.jinja' 'model\chat_template.jinja'
}
foreach ( $name in @( 'LICENSE', 'LICENSE-ja', 'LICENSE.txt' ) ) {
	if ( $tree | Where-Object { $_.path -eq $name } ) {
		Get-File "https://huggingface.co/$Repo/resolve/main/$name" ( Join-Path 'model' $name )
	}
}

Write-Host '== 3/3 WordPress 管理画面のオリジンを設定します'
while ( $Origins -notmatch '^https?://[A-Za-z0-9.-]+(:\d{2,5})?(,https?://[A-Za-z0-9.-]+(:\d{2,5})?)*$' ) {
	$Origins = Read-Host '管理画面のオリジン（例：https://example.com 。複数はカンマ区切り）'
}
@(
	"MODEL=$modelPath",
	'TEMPLATE=model\chat_template.jinja',
	'PORT=18763',
	"ORIGINS=$Origins",
	'DEVICE='
) | Set-Content -Encoding UTF8 'neco-8b.conf'
Write-Host ''
Write-Host '導入が終わりました。start-windows.cmd をダブルクリックするとサーバーが起動します。'
Write-Host 'WordPress の「WP-NECO → 翻訳 → 高品質モード」で「使う」を有効にしてください。'
