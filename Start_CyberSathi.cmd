@echo off
title Start CyberSathi
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Web Design\cybersathi-web\start-cybersathi.ps1"
if errorlevel 1 (
  echo.
  echo CyberSathi could not start. Read the message above.
  pause
)
