# Creates the Start Menu shortcut for Apple Music Lite (run in your own PowerShell)
$exe = Join-Path $PSScriptRoot '..\app\AppleMusicLite.exe' | Resolve-Path
$lnk = Join-Path ([Environment]::GetFolderPath('Programs')) 'Apple Music Lite.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = "$exe"; $s.WorkingDirectory = Split-Path "$exe"; $s.IconLocation = "$exe,0"; $s.Description = 'Apple Music Lite'
$s.Save()
"Start Menu shortcut: $lnk  exists=$(Test-Path $lnk)"
