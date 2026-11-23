@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ==========================================
echo   「结」拍手对战 - 制作未签名 EXE
echo ==========================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\build_exe.ps1"
if errorlevel 1 (
  echo.
  echo 制作失败。请查看上方错误信息，或阅读 BUILD_EXE.md。
  pause
  exit /b 1
)
echo.
echo 完成：build\unsigned\JieClapDuel-unsigned.exe
echo.
pause
