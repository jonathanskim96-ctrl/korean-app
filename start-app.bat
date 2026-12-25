@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from nodejs.org, then open this file again.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number); process.exit((a===22&&b>=12)||a===24||a>=26?0:1)"
if errorlevel 1 (
  echo Your Node.js is too old or not supported. This app needs version 22.12 or newer in version 22, any version 24, or version 26 or newer. Versions 23 and 25 don't work. Install the current LTS version from nodejs.org, then open this file again.
  pause
  exit /b 1
)
node scripts\check-port.mjs 5317
if errorlevel 11 (
  echo Something else is using port 5317, so the app can't start. Close that program, then open this file again.
  pause
  exit /b 1
)
if errorlevel 10 (
  echo The app is already running. Opening it in the browser.
  call :open
  pause
  exit /b 0
)
rem Install on the first run, after an unfinished install, or when package-lock.json changed.
set "MARKER=node_modules\.installed-lock.json"
if not exist "%MARKER%" goto install
fc /b package-lock.json "%MARKER%" >nul 2>nul
if errorlevel 1 goto install
goto run
:install
echo Installing. This needs the internet and can take a few minutes.
if exist "%MARKER%" del "%MARKER%"
call npm install
if errorlevel 1 goto failed
copy /y package-lock.json "%MARKER%" >nul
:run
call :open
call npm start
if errorlevel 1 goto failed
exit /b 0
:failed
echo.
echo The app could not start. It may already be open in another window, or port 5317 is in use.
echo Close the other window and try again. The details are above.
pause
exit /b 1

:open
rem In the background: wait until the address answers, then open Chrome, or the default browser.
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "$u='http://localhost:5317'; for($i=0; $i -lt 180; $i++){ try { $null = Invoke-WebRequest -UseBasicParsing $u -TimeoutSec 2; $c = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Google\Chrome\Application\chrome.exe' } | Where-Object { Test-Path $_ } | Select-Object -First 1; if($c){ Start-Process $c $u } else { Start-Process $u }; break } catch { Start-Sleep -Seconds 1 } }"
exit /b 0
