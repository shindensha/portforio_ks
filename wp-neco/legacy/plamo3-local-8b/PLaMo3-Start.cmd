@echo off
setlocal
cd /d "%~dp0"
title PLaMo 3 Translate
set "MODEL=model\plamo-3-translate-8b-Q4_K_M.gguf"
set "URL=http://127.0.0.1:18763"
if not exist "%MODEL%" (
    echo Model file is missing: %MODEL%
    pause
    exit /b 1
)
if /i "%~1"=="--test" goto serve
curl.exe --noproxy "*" -fsS --max-time 2 "%URL%/index.html" 2>nul | findstr /c:"plamo3-local-translate" >nul
if not errorlevel 1 (
    start "" "%URL%/index.html"
    exit /b 0
)
echo Loading PLaMo 3 Translate. Keep this window open while translating.
echo Close this window to stop the local server.
start "" /b powershell.exe -NoLogo -NoProfile -Command "$url = '%URL%'; for ($i = 0; $i -lt 120; $i++) { try { $page = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri ($url + '/index.html'); if ($page.Content.Contains('plamo3-local-translate')) { Start-Process ($url + '/index.html'); break } } catch {}; Start-Sleep -Seconds 1 }"
:serve
"runtime\llama-server.exe" --model "%MODEL%" --chat-template-file "model\chat_template.jinja" --no-prefill-assistant --alias plamo-3-translate --device Vulkan0 --ctx-size 16384 --parallel 1 --no-context-shift --offline --host 127.0.0.1 --port 18763 --path "web" --cors-origins "%URL%" --no-cors-credentials
set "RESULT=%ERRORLEVEL%"
if /i not "%~1"=="--test" if not "%RESULT%"=="0" pause
exit /b %RESULT%
