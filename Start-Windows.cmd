@echo off
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%LocalAppData%\Programs\nodejs;%PATH%"

call :check_node
if not errorlevel 1 goto :start

echo Novel Outline Workspace requires Node.js 22.18 or newer.
where winget.exe >nul 2>&1
if errorlevel 1 goto :node_website
choice /C YN /N /M "Install Node.js LTS from Windows Package Manager? [Y/N] "
if errorlevel 2 goto :node_website
winget install --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 goto :node_website
call :check_node
if errorlevel 1 goto :node_website

:start
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto :failed
)
echo Open http://127.0.0.1:5191/ when ready. Keep this window open while writing.
call npm.cmd run dev -- --open
if errorlevel 1 goto :failed
exit /b 0

:check_node
where node.exe >nul 2>&1
if errorlevel 1 exit /b 1
where npm.cmd >nul 2>&1
if errorlevel 1 exit /b 1
node.exe -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a*1000+b>=22018 ? 0 : 1)"
exit /b %errorlevel%

:node_website
echo Install Node.js LTS, then double-click Start-Windows.cmd again.
start "" "https://nodejs.org/en/download"
pause
exit /b 1

:failed
echo Startup failed. Read the error above, then see README.md.
pause
exit /b 1
