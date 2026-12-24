@echo off
chcp 65001 >nul
title Atlas
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Atlas a besoin de Node.js, un logiciel gratuit.
  echo   La page de telechargement va s'ouvrir : installez la version LTS,
  echo   puis double-cliquez de nouveau sur Atlas.
  echo.
  start "" https://nodejs.org/fr/download
  pause
  exit /b 1
)
node scripts\start.mjs
if errorlevel 1 pause
