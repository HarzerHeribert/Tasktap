# “Terminals first”. Operate only the disposable fixture host and its tray popup.
param([Parameter(Mandatory)][string]$App,[Parameter(Mandatory)][string]$Core,[Parameter(Mandatory)][string]$Driver)
$ErrorActionPreference='Stop'
. $Driver
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class FixtureTray {
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr prev,string cls,string title);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr win,out int pid);
  [DllImport("user32")] public static extern bool PostMessage(IntPtr win,uint msg,IntPtr w,IntPtr l);
  [DllImport("user32")] static extern IntPtr SendMessage(IntPtr win,uint msg,IntPtr w,IntPtr l);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetMenuString(IntPtr menu,uint item,StringBuilder text,int size,uint flags);
  [DllImport("user32")] public static extern IntPtr GetForegroundWindow();
  public static IntPtr Window(string cls,int pid) {
    IntPtr at=IntPtr.Zero; int owner;
    while ((at=FindWindowEx(IntPtr.Zero,at,cls,null))!=IntPtr.Zero) {
      GetWindowThreadProcessId(at,out owner); if(owner==pid) return at;
    }
    return IntPtr.Zero;
  }
  [DllImport("user32")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32")] public static extern IntPtr WindowFromPoint(System.Drawing.Point point);
  [DllImport("user32")] public static extern void mouse_event(uint flags,uint dx,uint dy,uint data,UIntPtr extra);
  public static string First(IntPtr win) {
    var menu=SendMessage(win,0x1e1,IntPtr.Zero,IntPtr.Zero);
    var label=new StringBuilder(512); GetMenuString(menu,0,label,512,0x400); return label.ToString();
  }
}
'@
$tmp=Join-Path $env:TEMP ('tasktap-status-'+[guid]::NewGuid())
$project=Join-Path $tmp 'Tea card'
$agent=Join-Path $tmp 'agents'
$homeDir=Join-Path $tmp 'home'
New-Item -ItemType Directory $project,$agent,$homeDir | Out-Null
Copy-Item $Core "$agent\fixture-agent.exe"
Copy-Item $Core "$agent\fixture.exe"
Set-Content "$project\clock.steps" "event:ready`nevent:turn_started`nask:Which cue starts the timer?`nevent:turn_finished:Cue checked"
function Status {
    Send 'state'
    $s=ConvertFrom-Json (Until '"event":"state"' 5)
    if (($s.windows -join ',') -ne 'workspace') {throw "Unexpected windows: $($s.windows)"}
    $s.status
}
function Await-Status([scriptblock]$test) {
    for($i=0;$i -lt 80;$i++) { $s=Status; if(& $test $s){return $s}; Start-Sleep -Milliseconds 120 }
    throw "Status did not arrive: $($s | ConvertTo-Json -Compress)"
}
function Only-Menu([string]$want) {
    $helper=[FixtureTray]::Window('tray_icon_app',$proc.Id)
    if($helper -eq [IntPtr]::Zero){throw 'No fixture tray icon window'}
    # The right-button release Shell sends to this fixture's tray icon.
    [void][FixtureTray]::PostMessage($helper,6002,1,0x205)
    for($i=0;$i -lt 40;$i++) {
        $menu=[FixtureTray]::Window('#32768',$proc.Id)
        if($menu -ne [IntPtr]::Zero){break}
        Start-Sleep -Milliseconds 100
    }
    if($menu -eq [IntPtr]::Zero){throw 'The native tray menu did not open'}
    $label=[FixtureTray]::First($menu)
    if($label -notlike $want){throw "Unexpected first native menu item: $label"}
    Write-Host "Native menu: $label"
    $menu
}
$peer=[Windows.Forms.Form]::new()
$peer.Text='Tasktap foreground fixture'
function Show-Peer {
    $peer.TopMost=$true
    $peer.Show()
    $peer.Activate()
    [void][FixtureTray]::SetForegroundWindow($peer.Handle)
    [Windows.Forms.Application]::DoEvents()
    if ([FixtureTray]::GetForegroundWindow() -ne $peer.Handle) {
        $point=$peer.PointToScreen([Drawing.Point]::new(24,24))
        if ([FixtureTray]::WindowFromPoint($point) -ne $peer.Handle){throw 'The fixture window cannot receive the foreground click'}
        $cursor=[Windows.Forms.Cursor]::Position
        try {
            [void][FixtureTray]::SetCursorPos($point.X,$point.Y)
            [FixtureTray]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
            [FixtureTray]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
            Start-Sleep -Milliseconds 150
        } finally {[Windows.Forms.Cursor]::Position=$cursor}
    }
    if ([FixtureTray]::GetForegroundWindow() -ne $peer.Handle){throw 'Windows did not focus the foreground fixture'}
    $peer.TopMost=$false
}
$vars=@{HOME=$homeDir;USERPROFILE=$homeDir;CLAUDE_CONFIG_DIR="$homeDir\.claude";CODEX_HOME="$homeDir\.codex";TASKTAP_DATA="$tmp\data";TASKTAP_PICK=$project;TASKTAP_CORE_EXE=$Core;TASKTAP_CORE_BUILD=(Get-Content (Join-Path (Split-Path $Core) 'build.txt') -Raw).Trim();PATH="$agent;$env:SystemRoot\System32;$env:SystemRoot\System32\WindowsPowerShell\v1.0"}
try {
    Start-App $App $vars 180
    if(-not (Until '"event":"ready"' 30)){throw 'The fixture host did not start'}
    Send 'call put {"c":"prefs","id":"setup_hidden","patch":true}'
    Send 'call agents.detect {}'
    for($i=0;$i -lt 60;$i++){
        if ((Js '!!window.__ws?.ui.ready' 2) -eq $true){break}
        Start-Sleep -Milliseconds 150
    }
    $folder=$project.Replace('\','\\')
    $null=Js "__ws.call('project.add',{id:__ws.uuid7(),folder:'$folder'})" 
    for($i=0;$i -lt 40;$i++) {
      $projectId=Js "[...__ws.records.projects.values()].find(p=>p.kind==='folder')?.id"
      if($projectId){break}; Start-Sleep -Milliseconds 200
    }
    if(-not $projectId){throw ('The fixture project did not open: '+(($seen | Select-Object -Last 16) -join ' '))}
    Write-Host "Rest: $((Status).description); windows: workspace"
    Show-Peer
    $null=Js "__ws.call('thought.capture',{id:__ws.uuid7(),project_id:'$projectId',agent:'fixture',source:'typed',text:'script:clock.steps',strokes:[]})"
    $s=Await-Status {param($row) $row.prompts.Count -eq 1}
    $term=$s.prompts[0].terminal
    $menu=Only-Menu '*Fixture*Tea card*Which cue starts the timer?*'
    foreach($key in 0x28,0x0D){[void][FixtureTray]::PostMessage($menu,0x100,$key,0);[void][FixtureTray]::PostMessage($menu,0x101,$key,0)}
    $keyboard=$false
    for($i=0;$i -lt 40 -and -not $keyboard;$i++){
      $keyboard=Js "(__ws.current()?.id==='$term' && document.activeElement===__ws.engines.get('$term')?.term.textarea)"
      if(-not $keyboard){Start-Sleep -Milliseconds 120}
    }
    if(-not $keyboard){throw 'The selected terminal did not receive the keyboard'}
    Send 'affirm'
    $null=Await-Status {param($row) $row.description -eq 'Tasktap'}
    Show-Peer
    # A refused fixture transcription still exercises the real meter and its failure item.
    Send 'call put {"c":"prefs","id":"speech_by","patch":{"model":"fixture","server":"http://127.0.0.1:1"}}'
    $null=Js "(__speech.talk.source='tone',true)"
    Send 'capture-down'
    $s=Await-Status {param($row) $row.level -gt 0 -and $row.description -eq 'Tasktap recording'}
    Write-Host "Recording: $($s.level); windows: workspace"
    Send 'capture-up'
    $s=Await-Status {param($row) $row.description -eq 'Tasktap' -and $row.error}
    $menu=Only-Menu $s.error
    [void][FixtureTray]::PostMessage($menu,0x100,0x1b,0)
    Write-Host 'The tray returned to rest. Only the fixture workspace existed throughout.'
} finally {
    $peer.Close()
    if($proc -and -not $proc.HasExited){
      Send 'call core.retire {"when":"now"}'; Send 'quit'
      if(-not $proc.WaitForExit(5000)){$proc.Kill($true)}
    }
    Start-Sleep -Milliseconds 500
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
