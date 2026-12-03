@echo off
cd /d D:\sites\driving-school-3d
D:\sites\_runtime\python38\python.exe -u serve.py --port 8080 --root D:\sites\driving-school-3d >> D:\sites\server.log 2>&1
