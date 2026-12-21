$ErrorActionPreference = "Continue"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " Сборщик EngineeringSurveysTask-01-00.exe (проверка зависимостей и сборка)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Проверка .NET csc.exe
$CscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (Test-Path $CscPath) {
    Write-Host "[OK]   .NET C# компилятор (csc.exe)" -ForegroundColor Green
} else {
    Write-Host "[НЕТ]  Не найден .NET Framework 4.x csc.exe: $CscPath" -ForegroundColor Red
    exit 1
}

# 2. Проверка Python
$PyCmd = $null
foreach ($c in @("python", "py")) {
    try {
        $ver = if ($c -eq "py") { & py -3 --version 2>$null } else { & python --version 2>$null }
        if ($LASTEXITCODE -eq 0 -and $ver) {
            $PyCmd = $c
            Write-Host "[OK]   Python найден: $ver ($c)" -ForegroundColor Green
            break
        }
    } catch {}
}

if (-not $PyCmd) {
    Write-Host "[НЕТ]  Python 3 не найден на этом ПК." -ForegroundColor Yellow
    $ans = Read-Host "Скачать и установить Python 3.11.9 сейчас? (y/n)"
    if ($ans -match "^[yд]") {
        $installed = $false
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Write-Host "Установка через winget..."
            winget install -e --id Python.Python.3.11 --accept-package-agreements --accept-source-agreements
            if ($LASTEXITCODE -eq 0) { $installed = $true }
        }
        if (-not $installed) {
            $pyUrl = "https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe"
            $pySetup = "$env:TEMP\python-3.11.9-amd64.exe"
            Write-Host "Скачивание установщика с python.org..."
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            Invoke-WebRequest -Uri $pyUrl -OutFile $pySetup -UseBasicParsing
            Write-Host "Запуск установки Python (добавление в PATH)..."
            Start-Process -FilePath $pySetup -ArgumentList "/passive InstallAllUsers=0 PrependPath=1 Include_test=0" -Wait
            Remove-Item -Force -ErrorAction SilentlyContinue $pySetup
        }
        $sysPath = [Environment]::GetEnvironmentVariable("Path", "Machine")
        $usrPath = [Environment]::GetEnvironmentVariable("Path", "User")
        $env:Path = "$usrPath;$sysPath;$env:Path"
        foreach ($c in @("python", "py")) {
            try {
                if ($c -eq "py") { & py -3 --version 2>$null } else { & python --version 2>$null }
                if ($LASTEXITCODE -eq 0) { $PyCmd = $c; break }
            } catch {}
        }
    }
}

# 3. Проверка Pillow (для генерации иконки) и пакетов сайта
$HasPillow = $false
if ($PyCmd) {
    $pyArgsPrefix = if ($PyCmd -eq "py") { @("-3") } else { @() }
    & $PyCmd @($pyArgsPrefix + @("-c", "import PIL")) 2>$null
    if ($LASTEXITCODE -eq 0) {
        $HasPillow = $true
        Write-Host "[OK]   Pillow (генерация иконки .ico)" -ForegroundColor Green
    } else {
        Write-Host "[НЕТ]  Pillow (нужен для генерации иконки .ico)" -ForegroundColor Yellow
        $ans = Read-Host "Установить Pillow сейчас (pip install pillow)? (y/n)"
        if ($ans -match "^[yд]") {
            & $PyCmd @($pyArgsPrefix + @("-m", "pip", "install", "pillow"))
            if ($LASTEXITCODE -eq 0) { $HasPillow = $true }
        }
    }

    $missingPkgs = @()
    foreach ($pkg in @("flask", "xmlschema", "lxml", "pypdf")) {
        & $PyCmd @($pyArgsPrefix + @("-c", "import $pkg")) 2>$null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[OK]   Пакет Python: $pkg" -ForegroundColor Green
        } else {
            Write-Host "[НЕТ]  Пакет Python: $pkg (опционально для локальной проверки на этом ПК)" -ForegroundColor Yellow
            $missingPkgs += $pkg
        }
    }
    if ($missingPkgs.Count -gt 0) {
        $ans = Read-Host "Установить недостающие пакеты ($($missingPkgs -join ', '))? (y/n)"
        if ($ans -match "^[yд]") {
            & $PyCmd @($pyArgsPrefix + @("-m", "pip", "install") + $missingPkgs)
        }
    }
}

# 4. Генерация иконки
$IcoPath = "$env:TEMP\tz_icon.ico"
if (Test-Path $IcoPath) { Remove-Item -Force $IcoPath }
if ($PyCmd -and $HasPillow) {
    $pyArgsPrefix = if ($PyCmd -eq "py") { @("-3") } else { @() }
    @"
from PIL import Image, ImageDraw, ImageFont
size = 256
img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([42, 22, 224, 240], radius=18, fill=(15, 23, 42, 45))
d.polygon([(36, 16), (170, 16), (218, 64), (218, 232), (36, 232)], fill=(255, 255, 255, 255), outline=(37, 99, 235, 255), width=6)
d.polygon([(170, 16), (170, 64), (218, 64)], fill=(219, 234, 254, 255), outline=(37, 99, 235, 255), width=5)
d.rounded_rectangle([54, 34, 146, 82], radius=10, fill=(37, 99, 235, 255))
try:
    font_tz = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 34)
except Exception:
    font_tz = ImageFont.load_default()
d.text((100, 57), "ТЗ", fill=(255, 255, 255, 255), font=font_tz, anchor="mm")
for y, x2 in zip([104, 128, 152, 176], [196, 186, 196, 150]):
    d.rounded_rectangle([56, y, x2, y + 10], radius=5, fill=(148, 163, 184, 255))
d.ellipse([142, 164, 232, 254], fill=(16, 185, 129, 255), outline=(255, 255, 255, 255), width=6)
d.line([(166, 210), (182, 226), (210, 192)], fill=(255, 255, 255, 255), width=10, joint="curve")
img.save(r"$IcoPath", format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
"@ | & $PyCmd @pyArgsPrefix -
    Write-Host "[OK]   Иконка сгенерирована" -ForegroundColor Green
}

# 4.5. Автономная сборка через PyInstaller (не требует Python на целевом ПК)
if ($PyCmd) {
    $pyArgsPrefix = if ($PyCmd -eq "py") { @("-3") } else { @() }
    $null = & $PyCmd @($pyArgsPrefix + @("-m", "PyInstaller", "--version")) 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK]   PyInstaller найден — собираю автономный EngineeringSurveysTask-01-00.exe (без требований Python)..." -ForegroundColor Green
        $TmpPi = "$env:TEMP\tz_pyinstaller"
        if (Test-Path $TmpPi) { Remove-Item -Recurse -Force $TmpPi }
        New-Item -ItemType Directory -Path $TmpPi | Out-Null
        $icoArgs = if (Test-Path $IcoPath) { @("--icon", $IcoPath) } else { @() }
        & $PyCmd @($pyArgsPrefix + @(
            "-m", "PyInstaller", "--noconfirm", "--onefile", "--windowed", "--name", "EngineeringSurveysTask-01-00"
        ) + $icoArgs + @(
            "--add-data", "$RootDir\index.html;.",
            "--add-data", "$RootDir\static;static",
            "--add-data", "$RootDir\EngineeringSurveysTask-01-00;EngineeringSurveysTask-01-00",
            "--hidden-import", "xmlschema",
            "--hidden-import", "lxml.etree",
            "--hidden-import", "lxml._elementpath",
            "--hidden-import", "pypdf",
            "--hidden-import", "werkzeug.serving",
            "--collect-data", "xmlschema",
            "--distpath", $RootDir,
            "--workpath", "$TmpPi\work",
            "--specpath", $TmpPi,
            "$RootDir\app.py"
        ))
        $piExit = $LASTEXITCODE
        Remove-Item -Recurse -Force $TmpPi -ErrorAction SilentlyContinue
        if ($piExit -eq 0 -and (Test-Path "$RootDir\EngineeringSurveysTask-01-00.exe")) {
            Write-Host "`n[ГОТОВО] Собран автономный файл: $RootDir\EngineeringSurveysTask-01-00.exe" -ForegroundColor Green
            Get-Item "$RootDir\EngineeringSurveysTask-01-00.exe" | Select-Object Name, Length, LastWriteTime
            exit 0
        }
        Write-Host "[WARN] PyInstaller завершился с кодом $piExit, переключаюсь на C# лаунчер." -ForegroundColor Yellow
    }
}

# 5. Упаковка файлов сайта в ZIP
$ZipPath = "$env:TEMP\site_payload.zip"
if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$Staging = "$env:TEMP\tz_site_stage"
if (Test-Path $Staging) { Remove-Item -Recurse -Force $Staging }
New-Item -ItemType Directory -Path $Staging | Out-Null

foreach ($f in @("app.py", "dictionaries.py", "index.html", "presets.py", "README.md", "requirements.txt", "start.bat", "xml_builder.py", "xml_parser.py")) {
    if (Test-Path "$RootDir\$f") { Copy-Item "$RootDir\$f" "$Staging\$f" }
}
if (Test-Path "$RootDir\static") { Copy-Item -Recurse "$RootDir\static" "$Staging\static" }
if (Test-Path "$RootDir\EngineeringSurveysTask-01-00") { Copy-Item -Recurse "$RootDir\EngineeringSurveysTask-01-00" "$Staging\EngineeringSurveysTask-01-00" }
[System.IO.Compression.ZipFile]::CreateFromDirectory($Staging, $ZipPath)
Remove-Item -Recurse -Force $Staging

# 6. Компиляция C# лаунчера в EngineeringSurveysTask-01-00.exe
$CsPath = "$env:TEMP\TzMinstroyLauncher.cs"
$CsCode = @'
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace TzMinstroyLauncher
{
    static class Program
    {
        private static Process _serverProc;
        private static string _workDir;

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string exeDir = Path.GetDirectoryName(Application.ExecutablePath);
            if (File.Exists(Path.Combine(exeDir, "app.py")) && File.Exists(Path.Combine(exeDir, "index.html")))
            {
                _workDir = exeDir;
            }
            else
            {
                _workDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TzMinstroy");
                ExtractEmbeddedSite(_workDir);
            }

            string pyCmd = FindPythonCommand();
            if (pyCmd == null)
            {
                var ans = MessageBox.Show(
                    "Python не найден на этом компьютере.\n\nСкачать и установить Python 3.11 автоматически?",
                    "Требуется Python",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (ans != DialogResult.Yes) return;
                if (!InstallPythonAuto())
                {
                    OpenUrlOrCopy("https://www.python.org/downloads/");
                    return;
                }
                RefreshPathFromRegistry();
                pyCmd = FindPythonCommand();
                if (pyCmd == null)
                {
                    MessageBox.Show("Python установлен! Перезапустите программу.", "Готово", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
            }

            int port = PickFreePort(5000);
            EnsureDependencies(pyCmd);
            StartServer(pyCmd, port);
            WaitForPort("127.0.0.1", port, 10000);
            string url = "http://127.0.0.1:" + port + "/";
            OpenUrlOrCopy(url);

            Application.Run(new LauncherForm(url));
            StopServer();
        }

        static int PickFreePort(int preferred)
        {
            try
            {
                var l = new TcpListener(IPAddress.Loopback, preferred);
                l.Start();
                l.Stop();
                return preferred;
            }
            catch
            {
                var l = new TcpListener(IPAddress.Loopback, 0);
                l.Start();
                int p = ((IPEndPoint)l.LocalEndpoint).Port;
                l.Stop();
                return p;
            }
        }

        static void ExtractEmbeddedSite(string targetDir)
        {
            Directory.CreateDirectory(targetDir);
            string tmpZip = Path.Combine(Path.GetTempPath(), "tz_site_payload.zip");
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("site_payload.zip"))
            using (FileStream fs = new FileStream(tmpZip, FileMode.Create, FileAccess.Write))
            {
                s.CopyTo(fs);
            }
            using (ZipArchive arc = ZipFile.OpenRead(tmpZip))
            {
                foreach (ZipArchiveEntry entry in arc.Entries)
                {
                    string dest = Path.Combine(targetDir, entry.FullName);
                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(dest);
                    }
                    else
                    {
                        Directory.CreateDirectory(Path.GetDirectoryName(dest));
                        entry.ExtractToFile(dest, true);
                    }
                }
            }
            try { File.Delete(tmpZip); } catch { }
        }

        static string FindPythonCommand()
        {
            foreach (string cmd in new[] { "python", "py" })
            {
                try
                {
                    var psi = new ProcessStartInfo(cmd, cmd == "py" ? "-3 --version" : "--version")
                    {
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true
                    };
                    using (var p = Process.Start(psi))
                    {
                        p.WaitForExit(3000);
                        if (p.ExitCode == 0) return cmd;
                    }
                }
                catch { }
            }
            return null;
        }

        static bool InstallPythonAuto()
        {
            try
            {
                var p = Process.Start(new ProcessStartInfo("winget", "install -e --id Python.Python.3.11 --accept-package-agreements --accept-source-agreements") { UseShellExecute = true });
                if (p != null) { p.WaitForExit(); if (p.ExitCode == 0) return true; }
            }
            catch { }
            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                string tmpSetup = Path.Combine(Path.GetTempPath(), "python-3.11.9-amd64.exe");
                using (var wc = new WebClient())
                {
                    wc.DownloadFile("https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe", tmpSetup);
                }
                var inst = Process.Start(new ProcessStartInfo(tmpSetup, "/passive InstallAllUsers=0 PrependPath=1 Include_test=0") { UseShellExecute = true });
                if (inst != null) { inst.WaitForExit(); return inst.ExitCode == 0; }
            }
            catch { }
            return false;
        }

        static void RefreshPathFromRegistry()
        {
            string sysPath = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\Session Manager\Environment", "Path", "") as string ?? "";
            string usrPath = Registry.GetValue(@"HKEY_CURRENT_USER\Environment", "Path", "") as string ?? "";
            Environment.SetEnvironmentVariable("PATH", usrPath + ";" + sysPath + ";" + Environment.GetEnvironmentVariable("PATH"));
        }

        static void EnsureDependencies(string pyCmd)
        {
            try
            {
                string argPrefix = pyCmd == "py" ? "-3 " : "";
                var psi = new ProcessStartInfo(pyCmd, argPrefix + "-c \"import flask, xmlschema, lxml, pypdf\"")
                {
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                using (var p = Process.Start(psi))
                {
                    p.WaitForExit(5000);
                    if (p.ExitCode == 0) return;
                }

                string reqPath = Path.Combine(_workDir, "requirements.txt");
                if (!File.Exists(reqPath)) return;

                var ans = MessageBox.Show(
                    "Не установлены дополнительные пакеты (flask, xmlschema, lxml).\nУстановить их сейчас? (Если нажать «Нет», сайт запустится во встроенном режиме.)",
                    "Зависимости Python",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (ans == DialogResult.Yes)
                {
                    var pip = Process.Start(new ProcessStartInfo(pyCmd, argPrefix + "-m pip install -r \"" + reqPath + "\"")
                    {
                        WorkingDirectory = _workDir,
                        UseShellExecute = true
                    });
                    if (pip != null) pip.WaitForExit();
                }
            }
            catch { }
        }

        static void StartServer(string pyCmd, int port)
        {
            string args = (pyCmd == "py" ? "-3 " : "") + "\"" + Path.Combine(_workDir, "app.py") + "\"";
            var psi = new ProcessStartInfo(pyCmd, args)
            {
                WorkingDirectory = _workDir,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            psi.EnvironmentVariables["TZ_PORT"] = port.ToString();
            _serverProc = Process.Start(psi);
        }

        static void StopServer()
        {
            try
            {
                if (_serverProc != null && !_serverProc.HasExited) _serverProc.Kill();
            }
            catch { }
        }

        static void WaitForPort(string host, int port, int timeoutMs)
        {
            int elapsed = 0;
            while (elapsed < timeoutMs)
            {
                try
                {
                    using (var client = new TcpClient()) { client.Connect(host, port); return; }
                }
                catch { Thread.Sleep(250); elapsed += 250; }
            }
        }

        static string FindBrowserExe()
        {
            string[] candidates = new[]
            {
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files\Mozilla Firefox\firefox.exe",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Yandex\YandexBrowser\Application\browser.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\Opera\opera.exe"),
                @"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
            };
            foreach (string b in candidates)
            {
                if (File.Exists(b)) return b;
            }
            try
            {
                using (var k = Registry.ClassesRoot.OpenSubKey(@"http\shell\open\command"))
                {
                    string cmd = k != null ? k.GetValue("") as string : null;
                    if (!string.IsNullOrEmpty(cmd))
                    {
                        string exe = cmd.StartsWith("\"") ? cmd.Split('"')[1] : cmd.Split(' ')[0];
                        if (File.Exists(exe) && !exe.ToLower().Contains("launchwinapp")) return exe;
                    }
                }
            }
            catch { }
            return null;
        }

        public static void OpenUrlOrCopy(string url)
        {
            string b = FindBrowserExe();
            if (b != null)
            {
                Process.Start(b, url);
                return;
            }
            try { Clipboard.SetText(url); } catch { }
            MessageBox.Show("Сервер запущен по адресу:\n" + url + "\n\nБраузер не найден в системе. Адрес скопирован в буфер обмена.", "Сервер запущен", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }

        class LauncherForm : Form
        {
            public LauncherForm(string url)
            {
                Text = "ТЗ на инженерные изыскания (Сервер)";
                Size = new Size(420, 175);
                FormBorderStyle = FormBorderStyle.FixedSingle;
                MaximizeBox = false;
                StartPosition = FormStartPosition.CenterScreen;
                try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

                var lbl = new Label
                {
                    Text = "Локальный сервер запущен:\n" + url + "\n\nРабочая папка:\n" + _workDir,
                    Location = new Point(16, 14),
                    Size = new Size(375, 70)
                };
                var btnOpen = new Button { Text = "Открыть сайт", Location = new Point(16, 94), Size = new Size(120, 32) };
                btnOpen.Click += (s, e) => OpenUrlOrCopy(url);

                var btnStop = new Button { Text = "Остановить сервер и выйти", Location = new Point(150, 94), Size = new Size(235, 32) };
                btnStop.Click += (s, e) => Close();

                Controls.Add(lbl);
                Controls.Add(btnOpen);
                Controls.Add(btnStop);
            }
        }
    }
}
'@
Set-Content -Path $CsPath -Value $CsCode -Encoding UTF8

$OutExe = "$RootDir\EngineeringSurveysTask-01-00.exe"
$cscArgs = @("/nologo", "/target:winexe", "/out:$OutExe", "/resource:$ZipPath,site_payload.zip",
    "/reference:System.Windows.Forms.dll", "/reference:System.Drawing.dll",
    "/reference:System.IO.Compression.dll", "/reference:System.IO.Compression.FileSystem.dll", $CsPath)
if (Test-Path $IcoPath) { $cscArgs = @("/win32icon:$IcoPath") + $cscArgs }

& $CscPath @cscArgs
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ОШИБКА] Ошибка компиляции csc.exe" -ForegroundColor Red
    exit 1
}

Remove-Item -Force -ErrorAction SilentlyContinue $CsPath, $ZipPath, $IcoPath
Write-Host ""
Write-Host "[ГОТОВО] Собран файл: $OutExe" -ForegroundColor Green
Get-Item $OutExe | Select-Object Name, Length, LastWriteTime
