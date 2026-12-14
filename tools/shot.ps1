# Screenshot the running Apple Music Lite window to preview.png
param([string]$Out = "$PSScriptRoot\..\preview.png")
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public class AmlWin { [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
public struct R { public int L,T,Ri,B; } }
'@
$p = Get-Process AppleMusicLite | Select-Object -First 1
[AmlWin]::SetForegroundWindow($p.MainWindowHandle) | Out-Null; Start-Sleep -Milliseconds 800
$r = New-Object AmlWin+R; [AmlWin]::GetWindowRect($p.MainWindowHandle, [ref]$r) | Out-Null
$bmp = New-Object System.Drawing.Bitmap ($r.Ri - $r.L), ($r.B - $r.T)
[System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
$bmp.Save((Resolve-Path (Split-Path $Out)).Path + '\' + (Split-Path $Out -Leaf)); "saved"
