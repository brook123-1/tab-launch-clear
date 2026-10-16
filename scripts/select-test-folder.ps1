param([Parameter(Mandatory=$true)][string]$ProfilePath, [Parameter(Mandatory=$true)][string]$Folder)
$ErrorActionPreference = 'Stop'
# Test-only: target controls inside our isolated browser, never type globally.
$testRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')) + [IO.Path]::DirectorySeparatorChar
$resolvedFolder = (Resolve-Path -LiteralPath $Folder).Path
if (-not $resolvedFolder.StartsWith($testRoot, [StringComparison]::OrdinalIgnoreCase) -or (Split-Path $resolvedFolder -Leaf) -notlike '.tabout-notes-test-files-*') { throw 'Refusing a non-test folder' }
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class NotesTestPicker {
 [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 public delegate bool EnumProc(IntPtr hwnd, IntPtr data);
 [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, EnumProc callback, IntPtr data);
 [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr hwnd);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd, StringBuilder text, int max);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr hwnd, int msg, IntPtr w, string value);
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd, int msg, IntPtr w, IntPtr l);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
 [DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr hwnd, ref Point point);
 [StructLayout(LayoutKind.Sequential)] public struct Point { public int X; public int Y; }
 [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
 public static IntPtr Child(IntPtr parent, int id, string className) {
   IntPtr result=IntPtr.Zero;
   EnumChildWindows(parent,(h,d)=>{var cls=new StringBuilder(256);GetClassName(h,cls,256);if(GetDlgCtrlID(h)==id && cls.ToString()==className){result=h;return false;}return true;},IntPtr.Zero);
   return result;
 }
}
'@
[NotesTestPicker]::SetProcessDPIAware() | Out-Null
$deadline = [DateTime]::UtcNow.AddSeconds(25)
$dialog = $null
while ([DateTime]::UtcNow -lt $deadline -and -not $dialog) {
  $ids = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('chrome.exe','msedge.exe') -and $_.CommandLine -like "*$ProfilePath*" } | ForEach-Object { [int]$_.ProcessId })
  $windows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($window in $windows) {
    if ($ids -notcontains $window.Current.ProcessId) { continue }
    if ($window.Current.ClassName -eq '#32770') { $dialog = $window; break }
    $dialog = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ClassNameProperty, '#32770'))
    if ($dialog) { break }
  }
  if (-not $dialog) { Start-Sleep -Milliseconds 200 }
}
if (-not $dialog) { throw 'No directory picker from the test browser was found' }
$windowHandle = [IntPtr]$dialog.Current.NativeWindowHandle
$filename = [NotesTestPicker]::Child($windowHandle, 1152, 'Edit')
$confirm = [NotesTestPicker]::Child($windowHandle, 1, 'Button')
if ($filename -eq [IntPtr]::Zero -or $confirm -eq [IntPtr]::Zero) { throw 'Native picker controls not found' }
[NotesTestPicker]::SendMessage($filename, 0x000C, [IntPtr]::Zero, $resolvedFolder) | Out-Null
[NotesTestPicker]::SetForegroundWindow($windowHandle) | Out-Null
Start-Sleep -Milliseconds 200
[NotesTestPicker]::PostMessage($confirm, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 200
  $windows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($window in $windows) {
    if ($ids -notcontains $window.Current.ProcessId) { continue }
    $buttons = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button))
    foreach ($button in $buttons) {
      if ($button.Current.Name -match '^(Allow|Save changes|Keep it|Keep changes|\u4fdd\u6301\u73b0\u72b6|\u4fdd\u7559\u66f4\u6539|\u5141\u8bb8|\u4fdd\u5b58\u66f4\u6539|\u7f16\u8f91\u6587\u4ef6)(\s|$)') {
        try {
          $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
          $button.SetFocus()
          (New-Object -ComObject WScript.Shell).SendKeys(' ')
          [NotesTestPicker]::SetForegroundWindow([IntPtr]$window.Current.NativeWindowHandle) | Out-Null
          $rect = $button.Current.BoundingRectangle
          if ($rect.Width -gt 0 -and $rect.Height -gt 0) {
            "Test browser confirmation: $($button.Current.Name)"
            $point = New-Object NotesTestPicker+Point
            $point.X = [int]($rect.X + $rect.Width / 2); $point.Y = [int]($rect.Y + $rect.Height / 2)
            [NotesTestPicker]::ScreenToClient([IntPtr]$window.Current.NativeWindowHandle, [ref]$point) | Out-Null
            $position = [IntPtr](($point.Y -shl 16) -bor ($point.X -band 0xffff))
            [NotesTestPicker]::PostMessage([IntPtr]$window.Current.NativeWindowHandle, 0x0201, [IntPtr]1, $position) | Out-Null
            [NotesTestPicker]::PostMessage([IntPtr]$window.Current.NativeWindowHandle, 0x0202, [IntPtr]::Zero, $position) | Out-Null
            [NotesTestPicker]::SetCursorPos([int]($rect.X + $rect.Width / 2), [int]($rect.Y + $rect.Height / 2)) | Out-Null
            [NotesTestPicker]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
            [NotesTestPicker]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
            'Clicked isolated test permission'
          }
        } catch { $_.Exception.Message }
      }
    }
  }
}
'Selected isolated test folder'
