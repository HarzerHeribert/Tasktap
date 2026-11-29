# Record only the fixture's own window and its native menu. PrintWindow asks the
# owning process to draw, so another app covering Tasktap never enters the film.
param([int]$Owner,[long]$Workspace,[string]$Evidence)
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class FixtureFilm {
    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left,Top,Right,Bottom; }
    [DllImport("user32")] public static extern bool GetWindowRect(IntPtr w,out Rect r);
    [DllImport("user32")] public static extern bool PrintWindow(IntPtr w,IntPtr dc,uint flags);
    [DllImport("user32")] public static extern uint GetWindowThreadProcessId(IntPtr w,out int pid);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr previous,string cls,string title);
    public static IntPtr Menu(int pid) {
        IntPtr w=IntPtr.Zero; int owner;
        while((w=FindWindowEx(IntPtr.Zero,w,"#32768",null))!=IntPtr.Zero) {
            GetWindowThreadProcessId(w,out owner); if(owner==pid)return w;
        }
        return IntPtr.Zero;
    }
}
'@
for($i=0;$i -lt 400 -and -not(Test-Path "$Evidence\stop");$i++) {
    $at=[FixtureFilm]::Menu($Owner)
    $source='menu'
    if($at -eq [IntPtr]::Zero){$at=[IntPtr]$Workspace;$source='workspace'}
    $pidOfWindow=0
    [void][FixtureFilm]::GetWindowThreadProcessId($at,[ref]$pidOfWindow)
    if($pidOfWindow -ne $Owner){break}
    $r=[FixtureFilm+Rect]::new()
    [void][FixtureFilm]::GetWindowRect($at,[ref]$r)
    $w=$r.Right-$r.Left
    $h=$r.Bottom-$r.Top
    if($w -le 0 -or $h -le 0){Start-Sleep -Milliseconds 100;continue}
    $frame=[Drawing.Bitmap]::new($w,$h)
    $g=[Drawing.Graphics]::FromImage($frame)
    $dc=$g.GetHdc()
    try {
        $ms=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        $ok=[FixtureFilm]::PrintWindow($at,$dc,2)
    } finally {$g.ReleaseHdc($dc);$g.Dispose()}
    try {
        if($ok) {
            $name=('{0:D5}-{1}-{2}.png' -f $i,$ms,$source)
            $frame.Save((Join-Path $Evidence $name),[Drawing.Imaging.ImageFormat]::Png)
        }
    } finally {$frame.Dispose()}
    Start-Sleep -Milliseconds 180
}
