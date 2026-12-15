; Lunaria Eclipse for Windows — Per-User NSIS Modern UI 2 Installer
; Installs cleanly into %LOCALAPPDATA%\Programs\Lunaria Eclipse without UAC elevation,
; side-by-side with Lunaria Standard, and registers audio/playlist associations and shortcuts.

Unicode True
!include "MUI2.nsh"

!ifndef VERSION
  !define VERSION "1.1.1"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "Lunaria-Eclipse-windows-x64-setup.exe"
!endif
!ifndef EXE_SOURCE
  !define EXE_SOURCE "..\..\src-tauri\target\release\lunaria-eclipse.exe"
!endif

Name "Lunaria Eclipse"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Lunaria Eclipse"
InstallDirRegKey HKCU "Software\LunariaEclipse" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!define MUI_ICON "..\..\src-tauri\icons\icon.ico"
!define MUI_UNICON "..\..\src-tauri\icons\icon.ico"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "..\..\..\LICENSE"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\lunaria-eclipse.exe"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Lunaria Eclipse Desktop Player" SecMain
  SetShellVarContext current
  SetOutPath "$INSTDIR"

  File "/oname=lunaria-eclipse.exe" "${EXE_SOURCE}"
!ifdef WEBVIEW2_DLL
  File "/oname=WebView2Loader.dll" "${WEBVIEW2_DLL}"
!endif
  File "..\..\..\LICENSE"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Remember install location
  WriteRegStr HKCU "Software\LunariaEclipse" "InstallDir" "$INSTDIR"

  ; Start Menu & Desktop Shortcuts
  CreateDirectory "$SMPROGRAMS\Lunaria Eclipse"
  CreateShortcut "$SMPROGRAMS\Lunaria Eclipse\Lunaria Eclipse.lnk" "$INSTDIR\lunaria-eclipse.exe" "" "$INSTDIR\lunaria-eclipse.exe" 0
  CreateShortcut "$SMPROGRAMS\Lunaria Eclipse\Uninstall Lunaria Eclipse.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0
  CreateShortcut "$DESKTOP\Lunaria Eclipse.lnk" "$INSTDIR\lunaria-eclipse.exe" "" "$INSTDIR\lunaria-eclipse.exe" 0

  ; Add/Remove Programs Entry
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "DisplayName" "Lunaria Eclipse (Dark Obsidian Local Audio Player)"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "Publisher" "Lunaria Audio"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "DisplayIcon" "$INSTDIR\lunaria-eclipse.exe,0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse" "NoRepair" 1

  ; Per-user ProgID & Explorer Open-With Associations
  WriteRegStr HKCU "Software\Classes\LunariaEclipse.AudioFile" "" "Lunaria Eclipse Audio File"
  WriteRegStr HKCU "Software\Classes\LunariaEclipse.AudioFile\DefaultIcon" "" "$INSTDIR\lunaria-eclipse.exe,0"
  WriteRegStr HKCU "Software\Classes\LunariaEclipse.AudioFile\shell\open\command" "" '"$INSTDIR\lunaria-eclipse.exe" "%1"'

  !macro REGISTER_EXT EXT
    WriteRegStr HKCU "Software\Classes\${EXT}\OpenWithProgids" "LunariaEclipse.AudioFile" ""
  !macroend

  !insertmacro REGISTER_EXT ".flac"
  !insertmacro REGISTER_EXT ".wav"
  !insertmacro REGISTER_EXT ".alac"
  !insertmacro REGISTER_EXT ".mp3"
  !insertmacro REGISTER_EXT ".m4a"
  !insertmacro REGISTER_EXT ".aac"
  !insertmacro REGISTER_EXT ".ogg"
  !insertmacro REGISTER_EXT ".aiff"
  !insertmacro REGISTER_EXT ".aif"
  !insertmacro REGISTER_EXT ".cue"
  !insertmacro REGISTER_EXT ".m3u"
  !insertmacro REGISTER_EXT ".m3u8"

  ; Refresh Windows Explorer file icon / Open-With associations cache
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  SetShellVarContext current

  Delete "$DESKTOP\Lunaria Eclipse.lnk"
  Delete "$SMPROGRAMS\Lunaria Eclipse\Lunaria Eclipse.lnk"
  Delete "$SMPROGRAMS\Lunaria Eclipse\Uninstall Lunaria Eclipse.lnk"
  RMDir "$SMPROGRAMS\Lunaria Eclipse"

  Delete "$INSTDIR\lunaria-eclipse.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "Software\LunariaEclipse"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LunariaEclipse"
  DeleteRegKey HKCU "Software\Classes\LunariaEclipse.AudioFile"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "LunariaEclipse"

  !macro UNREGISTER_EXT EXT
    DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "LunariaEclipse.AudioFile"
  !macroend

  !insertmacro UNREGISTER_EXT ".flac"
  !insertmacro UNREGISTER_EXT ".wav"
  !insertmacro UNREGISTER_EXT ".alac"
  !insertmacro UNREGISTER_EXT ".mp3"
  !insertmacro UNREGISTER_EXT ".m4a"
  !insertmacro UNREGISTER_EXT ".aac"
  !insertmacro UNREGISTER_EXT ".ogg"
  !insertmacro UNREGISTER_EXT ".aiff"
  !insertmacro UNREGISTER_EXT ".aif"
  !insertmacro UNREGISTER_EXT ".cue"
  !insertmacro UNREGISTER_EXT ".m3u"
  !insertmacro UNREGISTER_EXT ".m3u8"

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
