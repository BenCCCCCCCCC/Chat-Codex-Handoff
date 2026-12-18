@echo off
setlocal
set "OPENAI_API_KEY="
node "%~dp0study-teachback-app\local-launch.mjs" %1
if errorlevel 1 pause
endlocal
