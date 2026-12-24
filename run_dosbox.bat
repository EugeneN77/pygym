@echo off
rem Starts DOSBox Staging with C: mounted to the Games folder.
rem If DOSBox Staging is installed somewhere else, change DOSBOX below.

set "DOSBOX=C:\Program Files\DOSBox Staging\dosbox.exe"
set "GAMES=C:\Users\Emilia81\Desktop\Games"

if not exist "%DOSBOX%" (
    echo DOSBox Staging not found at "%DOSBOX%".
    echo Edit this file and set DOSBOX to the path of dosbox.exe.
    pause
    exit /b 1
)

start "" "%DOSBOX%" -c "mount c \"%GAMES%\"" -c "c:" -c "dir /w"
