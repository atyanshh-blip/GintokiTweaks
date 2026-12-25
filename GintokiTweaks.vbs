' -------------------------------------------------------------
'  Gintoki Tweaks - launcher (no console window)
'  Starts the local engine; gintoki.py asks Windows for administrator
'  rights (UAC) and opens the interface in a dedicated Edge app window.
' -------------------------------------------------------------
Option Explicit

Dim fso, sh, here, script, exe
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

here = fso.GetParentFolderName(WScript.ScriptFullName)
script = fso.BuildPath(here, "gintoki.py")

If Not fso.FileExists(script) Then
  MsgBox "gintoki.py was not found next to this launcher." & vbCrLf & _
         "Keep the whole GintokiTweaks folder together and try again.", 16, "Gintoki Tweaks"
  WScript.Quit 1
End If

Function FindPython()
  Dim dirs, i, d, p
  FindPython = ""
  On Error Resume Next

  ' 1) pythonw.exe on PATH (ignore the Microsoft Store stub)
  dirs = Split(sh.ExpandEnvironmentStrings("%PATH%"), ";")
  For i = 0 To UBound(dirs)
    d = Trim(Replace(dirs(i), """", ""))
    If Len(d) > 0 And InStr(1, d, "WindowsApps", vbTextCompare) = 0 Then
      p = fso.BuildPath(d, "pythonw.exe")
      If Err.Number = 0 Then
        If fso.FileExists(p) Then FindPython = p : Exit Function
      End If
      Err.Clear
    End If
  Next

  ' 2) common install locations
  For Each p In Array( _
      sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Python\Python314\pythonw.exe"), _
      sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Python\Python313\pythonw.exe"), _
      sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Python\Python312\pythonw.exe"), _
      sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Python\Python311\pythonw.exe"), _
      sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Python\Python310\pythonw.exe"), _
      "C:\Python314\pythonw.exe", "C:\Python313\pythonw.exe", _
      "C:\Python312\pythonw.exe", "C:\Python311\pythonw.exe", "C:\Python310\pythonw.exe", _
      "C:\Program Files\Python312\pythonw.exe", "C:\Program Files\Python311\pythonw.exe")
    Err.Clear
    If fso.FileExists(p) Then FindPython = p : Exit Function
  Next

  On Error GoTo 0
End Function

exe = FindPython()

If exe = "" Then
  MsgBox "Gintoki Tweaks needs Python 3.10 or newer, but pythonw.exe was not found." & vbCrLf & vbCrLf & _
         "Install Python from https://www.python.org/downloads/ (tick ""Add python.exe to PATH"")" & vbCrLf & _
         "and launch GintokiTweaks again.", 16, "Gintoki Tweaks"
  WScript.Quit 1
End If

sh.CurrentDirectory = here
On Error Resume Next
sh.Run """" & exe & """ """ & script & """", 0, False
If Err.Number <> 0 Then
  MsgBox "Could not start Gintoki Tweaks:" & vbCrLf & Err.Description, 16, "Gintoki Tweaks"
  WScript.Quit 1
End If
