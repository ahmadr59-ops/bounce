@echo off
setlocal
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
echo Starting BOUNCE! preview server on http://localhost:4180 ...
start "" http://localhost:4180/
npm.cmd run preview -- --port 4180 --host
endlocal
