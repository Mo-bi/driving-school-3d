@echo off
rem Optional fullscreen launcher for the shop PC. Do not add this to startup unless the store asks.
rem Edit SITE to the LAN address of the server before use.
set "SITE=http://YOUR-SERVER-IP:8080/"
start "" "C:\Program Files\Edge\App\msedge.exe" --kiosk "%SITE%" --edge-kiosk-type=fullscreen --user-data-dir="C:\EdgeKiosk" --no-first-run --disable-features=msEdgeFirstRunExperience
