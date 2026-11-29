Option Explicit
Dim fso, shell, root, logDirectory, launchDay, launchMs, launchTime, stamp, command, q, npmCommand, loggedCommand
Do
  launchDay = Date
  launchMs = CLng(Fix(Timer * 1000))
Loop Until launchDay = Date
launchTime = DateAdd("s", Fix(launchMs / 1000), launchDay)

Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
shell.CurrentDirectory = root
logDirectory = fso.BuildPath(root, "data\logs")
On Error Resume Next
If Not fso.FolderExists(fso.BuildPath(root, "data")) Then fso.CreateFolder fso.BuildPath(root, "data")
If Not fso.FolderExists(logDirectory) Then fso.CreateFolder logDirectory
On Error GoTo 0

stamp = Year(launchDay) & Right("0" & Month(launchDay), 2) & Right("0" & Day(launchDay), 2)
shell.Environment("PROCESS")("PM_DESKTOP_LOG") = fso.BuildPath(logDirectory, "desktop-" & stamp & ".log")
shell.Environment("PROCESS")("PM_DESKTOP_FALLBACK_LOG") = fso.BuildPath(logDirectory, "desktop-" & stamp & "-alt.log")
shell.Environment("PROCESS")("PM_DESKTOP_SHORTCUT_START") = Year(launchDay) & "-" & Right("0" & Month(launchDay), 2) & "-" & _
  Right("0" & Day(launchDay), 2) & "T" & Right("0" & Hour(launchTime), 2) & ":" & Right("0" & Minute(launchTime), 2) & ":" & _
  Right("0" & Second(launchTime), 2) & "." & Right("00" & (launchMs Mod 1000), 3)

q = Chr(34)
npmCommand = "call npm.cmd run desktop:start"
loggedCommand = "if not defined PM_DESKTOP_LOG_OPEN ((set " & q & "PM_DESKTOP_LOG_OPEN=1" & q & " & " & npmCommand & ") >> "
command = q & shell.ExpandEnvironmentStrings("%ComSpec%") & q & " /d /v:off /s /c " & q & _
  "set " & q & "PM_DESKTOP_LOG_OPEN=" & q & " & " & loggedCommand & q & "%PM_DESKTOP_LOG%" & q & " 2>&1) & " & _
  loggedCommand & q & "%PM_DESKTOP_FALLBACK_LOG%" & q & " 2>&1) & " & _
  "if not defined PM_DESKTOP_LOG_OPEN " & npmCommand & q
shell.Run command, 0, False
