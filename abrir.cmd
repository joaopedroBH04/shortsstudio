@echo off
cd /d "%~dp0"
start "" http://localhost:4830
node server\index.mjs
pause
