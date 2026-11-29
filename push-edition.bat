@echo off
rem Publishes the latest edition to GitHub. Double-click it, or let Windows Task Scheduler run it each morning.
cd /d "%~dp0"
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set TODAY=%%d
git pull --rebase --autostash
git add -A
git commit -m "Edition %TODAY%"
git push
if "%1"=="" pause
