; Included by Tauri's NSIS bundler (host/tauri.windows.conf.json).
; Adds CompanyName to both the installer and uninstaller version resources,
; and places the 150x57 header panel at the top-right beside left-aligned text.
VIAddVersionKey "CompanyName" "Align52"
!define MUI_HEADERIMAGE_RIGHT
