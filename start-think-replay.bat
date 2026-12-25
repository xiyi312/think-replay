@echo off
setlocal
cd /d "%~dp0"
title Think Replay - Keep this window open

rem Pure ASCII on purpose: avoids GBK/UTF-8 garbled text in Windows cmd.
rem Any node.exe (even old Node 10) can run bin\think-replay.js, which then finds
rem a modern Node 18+ automatically (including WorkBuddy's bundled Node).

set "NODE_EXE="

rem 1) Prefer WorkBuddy / WorkBuddy AI bundled modern Node first (newest version folder)
for /f "delims=" %%D in ('dir /b /ad /o-n "%USERPROFILE%\.workbuddy\binaries\node\versions" 2^>nul') do (
  if not defined NODE_EXE if exist "%USERPROFILE%\.workbuddy\binaries\node\versions\%%D\node.exe" (
    "%USERPROFILE%\.workbuddy\binaries\node\versions\%%D\node.exe" -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)" >nul 2>&1
    if not errorlevel 1 set "NODE_EXE=%USERPROFILE%\.workbuddy\binaries\node\versions\%%D\node.exe"
  )
)
if not defined NODE_EXE (
  for /f "delims=" %%D in ('dir /b /ad /o-n "%USERPROFILE%\.workbuddy-ai\binaries\node\versions" 2^>nul') do (
    if not defined NODE_EXE if exist "%USERPROFILE%\.workbuddy-ai\binaries\node\versions\%%D\node.exe" (
      "%USERPROFILE%\.workbuddy-ai\binaries\node\versions\%%D\node.exe" -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)" >nul 2>&1
      if not errorlevel 1 set "NODE_EXE=%USERPROFILE%\.workbuddy-ai\binaries\node\versions\%%D\node.exe"
    )
  )
)

rem 2) Any node on PATH or common install dirs (bin\think-replay.js will find modern node itself)
if not defined NODE_EXE (
  for %%N in (node.exe) do (
    if not defined NODE_EXE if not "%%~$PATH:N"=="" set "NODE_EXE=%%~$PATH:N"
  )
  if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
  if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
)

if not defined NODE_EXE (
  echo.
  echo  [Think Replay] No Node.js runtime found on this computer.
  echo  - If you have WorkBuddy installed, open WorkBuddy once and then try again.
  echo  - Or install Node.js LTS ^(20 or 22^) from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)

echo Starting Think Replay... Your browser will open automatically.
echo Keep this window OPEN while using the page. Closing it stops Think Replay.
echo.

if exist "%~dp0bin\think-replay.mjs" (
  "%NODE_EXE%" -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)" >nul 2>&1
  if not errorlevel 1 (
    "%NODE_EXE%" "%~dp0bin\think-replay.mjs" serve %*
  ) else (
    "%NODE_EXE%" "%~dp0bin\think-replay.js" serve %*
  )
) else (
  "%NODE_EXE%" "%~dp0bin\think-replay.js" serve %*
)
set "RC=%ERRORLEVEL%"
echo.
echo Think Replay has stopped ^(exit code %RC%^).
pause
endlocal
