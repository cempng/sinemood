' Izleme Rehberi izleyicisini (tepsi simgesi) pencere acmadan baslatir.
' "open" argumaniyla cagrilirsa ayar sayfasini da acar.
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = root
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File """ & root & "\tools\tray.ps1"" -Root """ & root & """"
If WScript.Arguments.Count > 0 Then
  If WScript.Arguments(0) = "open" Then cmd = cmd & " -OpenSettings"
End If
sh.Run cmd, 0, False
