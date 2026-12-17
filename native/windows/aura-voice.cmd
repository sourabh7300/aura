@echo off
rem ---------------------------------------------------------------------------
rem  AURA Desktop — Jarvis-style voice + PC control on this computer.
rem  Say "Aura" to wake it, then: open notepad, volume up, take a screenshot,
rem  system status, remind me in 10 minutes to ..., lock computer.
rem
rem  usage:  aura-voice.cmd            start the desktop agent window
rem ---------------------------------------------------------------------------
setlocal
set "HERE=%~dp0"
for %%P in ("%HERE%..\..\aura_voice.py") do set "AGENT=%%~fP"
if not exist "%AGENT%" (
  echo AURA: aura_voice.py not found at %AGENT%
  exit /b 1
)
where py >nul 2>nul
if %errorlevel%==0 (
  start "" py "%AGENT%"
) else (
  start "" python "%AGENT%"
)
exit /b 0
