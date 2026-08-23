SIALKOT EXPORT MANAGER - WINDOWS BUILD

EASIEST METHOD (Windows PC)
1. Install Node.js 20 LTS.
2. Extract this ZIP to a normal folder (do not run from inside ZIP).
3. Double-click BUILD-WINDOWS.bat.
4. When complete, open the release folder.
5. The installer will be named similar to:
   Sialkot Export Manager Setup 1.0.0.exe

CLOUD METHOD (GitHub Actions)
1. Create a private GitHub repository.
2. Upload this whole project to the repository.
3. Open Actions -> Build Windows EXE -> Run workflow.
4. After it finishes, download the artifact named:
   Sialkot-Export-Manager-Windows

The included workflow uses a real Windows build runner, which is the most reliable way to compile Electron + better-sqlite3 into a Windows installer.
