@echo off
rem Installs the built app on the Android phone that is connected with a USB cable.
rem Double-click it, or run it from a terminal. Running it again installs a newer
rem version over the old one and keeps the player's progress.
rem "install.bat old" updates the old app (app.hexfold) instead, see README.md.
setlocal EnableExtensions DisableDelayedExpansion
title Install Hexfold
cd /d "%~dp0"
set "APK=%~dp0build\outputs\apk\release\hexfold-release.apk"
set "APP=com.beckmansdigital.hexfold"
if /i "%~1"=="old" set "APK=%~dp0build\outputs\apk\release\hexfold-old-release.apk"
if /i "%~1"=="old" set "APP=app.hexfold"
set "LOG=%TEMP%\hexfold-install.txt"

if not exist "%APK%" echo The app has not been built yet. See "On a phone" in README.md.
if not exist "%APK%" goto fail

rem --- Find adb, Android's tool for talking to a phone. Set ADB yourself to use another one.
if defined ADB goto haveadb
if exist "%~dp0platform-tools\adb.exe" set "ADB=%~dp0platform-tools\adb.exe"
if not defined ADB for %%I in (adb.exe) do set "ADB=%%~$PATH:I"
if not defined ADB if defined ANDROID_HOME if exist "%ANDROID_HOME%\platform-tools\adb.exe" set "ADB=%ANDROID_HOME%\platform-tools\adb.exe"
if not defined ADB if defined ANDROID_SDK_ROOT if exist "%ANDROID_SDK_ROOT%\platform-tools\adb.exe" set "ADB=%ANDROID_SDK_ROOT%\platform-tools\adb.exe"
if not defined ADB if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if defined ADB goto haveadb

echo This needs adb, Google's free tool for talking to an Android phone.
echo It was not found on this PC. It can be downloaded from Google now
echo (dl.google.com, a few MB) into the platform-tools folder next to this script.
echo By downloading you accept Google's terms: https://developer.android.com/studio/terms
echo.
set "ANSWER="
set /p "ANSWER=Download it? [y/n] "
if /i not "%ANSWER%"=="y" goto fail
echo Downloading...
curl.exe -L --fail -o "%TEMP%\platform-tools.zip" "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
if errorlevel 1 (
  echo The download failed. Check your internet connection and try again.
  goto fail
)
tar.exe -xf "%TEMP%\platform-tools.zip" -C "%~dp0."
del "%TEMP%\platform-tools.zip" >nul 2>&1
set "ADB=%~dp0platform-tools\adb.exe"
if not exist "%ADB%" (
  echo The download could not be unpacked.
  goto fail
)

:haveadb
echo Using %ADB%
call "%ADB%" start-server >nul 2>&1

rem --- Which phone?
:look
set "SERIAL="
set "WAITING="
set "OFFLINE="
set /a COUNT=0
call "%ADB%" devices > "%LOG%" 2>&1
for /f "usebackq tokens=1,2" %%A in ("%LOG%") do (
  if "%%B"=="device" call :found "%%A"
  if "%%B"=="unauthorized" set "WAITING=1"
  if "%%B"=="offline" set "OFFLINE=1"
)
if %COUNT%==1 goto install
if %COUNT% GTR 1 goto choose

echo.
if defined WAITING (
  echo The phone is connected, but has not given permission yet.
  echo Unlock it and tap "Allow" on the question about USB debugging.
) else if defined OFFLINE (
  echo The phone is connected but does not respond. Unplug the cable and plug it in again.
) else (
  echo No phone found. Check that:
  echo   1. The phone is connected with a USB cable that can transfer data.
  echo   2. USB debugging is on. On the phone: Settings, About phone, tap "Build number"
  echo      seven times. Then Settings, System, Developer options, USB debugging.
  echo   3. The phone is unlocked, and you tapped "Allow" when it asked.
)
echo.
set "ANSWER="
set /p "ANSWER=Press Enter to try again, or type q to stop: "
if /i "%ANSWER%"=="q" goto fail
goto look

:choose
echo.
echo More than one device is connected:
for /f "usebackq tokens=1,2" %%A in ("%LOG%") do if "%%B"=="device" echo   %%A
set "SERIAL="
set /p "SERIAL=Type or paste the one to use: "
if not defined SERIAL goto look
findstr /b /l /c:"%SERIAL%" "%LOG%" >nul 2>&1
if errorlevel 1 (
  echo That device is not in the list.
  goto look
)

rem --- Install and start
:install
echo.
echo Installing on %SERIAL%...
call "%ADB%" -s "%SERIAL%" install -r "%APK%" > "%LOG%" 2>&1
findstr /b /c:"Success" "%LOG%" >nul
if not errorlevel 1 goto done
type "%LOG%"
echo.
findstr /c:"UPDATE_INCOMPATIBLE" "%LOG%" >nul
if not errorlevel 1 goto otherkey
findstr /c:"VERSION_DOWNGRADE" "%LOG%" >nul
if not errorlevel 1 goto newer
findstr /c:"USER_RESTRICTED" "%LOG%" >nul
if not errorlevel 1 echo The phone refused. Some brands need "Install via USB" switched on in Developer options.
findstr /c:"OLDER_SDK" "%LOG%" >nul
if not errorlevel 1 echo This phone is too old. Hexfold needs Android 7 or newer.
echo Installing did not work. The message above says why.
goto fail

:otherkey
echo Hexfold is already on this phone, but was signed with a different key.
echo It has to be removed first.
goto replace
:newer
echo There is a newer version of Hexfold on this phone.
echo To install this one, the newer one has to be removed first.
:replace
echo This also deletes the progress in the game on the phone.
set "ANSWER="
set /p "ANSWER=Remove it and install this version? [y/n] "
if /i not "%ANSWER%"=="y" goto fail
call "%ADB%" -s "%SERIAL%" uninstall %APP% >nul 2>&1
goto install

:done
echo Installed. Starting Hexfold on the phone...
call "%ADB%" -s "%SERIAL%" shell am start -n %APP%/com.beckmansdigital.hexfold.MainActivity >nul 2>&1
del "%LOG%" >nul 2>&1
echo Have fun!
echo.
pause
exit /b 0

:fail
echo.
echo Hexfold was not installed.
pause
exit /b 1

:found
set "SERIAL=%~1"
set /a COUNT+=1
exit /b 0
