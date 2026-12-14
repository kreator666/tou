Add-Type -AssemblyName System.Windows.Forms

$signature = @'
[DllImport("user32.dll")]
public static extern bool SetWindowPos(System.IntPtr hWnd, System.IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
[DllImport("user32.dll")]
public static extern bool GetWindowRect(System.IntPtr hWnd, out RECT rect);
[DllImport("user32.dll")]
public static extern bool SetForegroundWindow(System.IntPtr hWnd);
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
'@
Add-Type -MemberDefinition $signature -Name Win32Pos -Namespace Win32

$proc = Get-Process | Where-Object { $_.MainWindowTitle -like '*Android Emulator*' } | Select-Object -First 1
$hwnd = $proc.MainWindowHandle

# Bring to front
[Win32.Win32Pos]::SetForegroundWindow($hwnd) | Out-Null

# Move to (50, 30) and resize to 450x900
$SWP_SHOWWINDOW = 0x0040
$HWND_TOP = [IntPtr]::Zero
[Win32.Win32Pos]::SetWindowPos($hwnd, $HWND_TOP, 50, 30, 450, 900, $SWP_SHOWWINDOW) | Out-Null

$rect = New-Object Win32.Win32Pos+RECT
[Win32.Win32Pos]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
Write-Output ("Final: ({0},{1}) size {2}x{3}" -f $rect.Left, $rect.Top, ($rect.Right - $rect.Left), ($rect.Bottom - $rect.Top))
