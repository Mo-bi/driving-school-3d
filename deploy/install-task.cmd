@echo off
rem Run once on 1号机 as Administrator. Creates a boot-time static server task.
schtasks /create /tn "DS3D-Server" /tr "D:\sites\start-server.cmd" /sc onstart /ru SYSTEM /f
