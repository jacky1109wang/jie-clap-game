@echo off
setlocal
cd /d "%~dp0game"
echo.
echo   JIE - Clap Duel
echo   Starting local server at http://127.0.0.1:8080/
echo   Close this window to stop the server.
echo.
start "" /b python -m http.server 8080
timeout /t 1 /nobreak >nul
start "" http://127.0.0.1:8080/
pause >nul
endlocal
