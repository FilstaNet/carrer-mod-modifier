// Tiers Mod launcher stub. One file: carries the mod (launcher + engine hooks + UI + Tier B data) and a private Node runtime
// as an embedded zip. On start it unpacks them once into %LOCALAPPDATA%, then starts the ORIGINAL "RL Career Hub.exe" (next to
// this file, else the installed one) through launcher/start.js (which attaches to the game in memory; no game file is changed).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Program
{
    const string Title = "RL Career Hub - Modifier";
    const string GameExe = "RL Career Hub.exe";

    static string self;

    // Where the installer puts the game: its default folder, and what it tells Windows (the player may choose another folder).
    static List<string> InstalledGames()
    {
        var found = new List<string> { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "RL Career Hub", GameExe) };
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            try
            {
                using (var list = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
                {
                    if (list == null) continue;
                    foreach (var name in list.GetSubKeyNames())
                        using (var app = list.OpenSubKey(name))
                        {
                            var title = app == null ? null : app.GetValue("DisplayName") as string;
                            var icon = app == null ? null : app.GetValue("DisplayIcon") as string; // "C:\...\RL Career Hub.exe,0"
                            if (title != null && icon != null && title.StartsWith("RL Career Hub", StringComparison.OrdinalIgnoreCase)) found.Add(icon.Split(',')[0].Trim('"'));
                        }
                }
            }
            catch (Exception) { /* not readable: the other places still count */ }
        }
        return found;
    }

    // The game next to this file wins (a second copy of the game can be used that way), then the installed one. null = none.
    static string FindGame(string besideDir, IEnumerable<string> installed)
    {
        var places = new List<string> { Path.Combine(besideDir, GameExe) };
        places.AddRange(installed);
        foreach (var p in places) if (p.EndsWith("\\" + GameExe, StringComparison.OrdinalIgnoreCase) && File.Exists(p)) return p;
        return null;
    }

    static bool PortListening(int port)
    {
        foreach (var end in IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners()) if (end.Port == port) return true;
        return false;
    }

    // Every build unpacks into its own folder (about 90 MB, mostly Node), so the earlier ones are removed. Only folders this launcher
    // made are touched (settings and anything else stay), and none while the game runs: it may still read files from one.
    static void RemoveOldVersions(string current)
    {
        try
        {
            if (Process.GetProcessesByName("RL Career Hub").Length > 0) return;
            foreach (var d in Directory.GetDirectories(Path.GetDirectoryName(current)))
            {
                if (String.Equals(d, current, StringComparison.OrdinalIgnoreCase) || !Regex.IsMatch(Path.GetFileName(d), @"^[0-9]+(-[0-9a-f]{8})?(\.tmp)?$")) continue;
                try { File.Delete(Path.Combine(d, "node.exe")); Directory.Delete(d, true); } // node first: a half-removed folder is unpacked again
                catch (Exception) { /* in use: the next start tries again */ }
            }
        }
        catch (Exception) { /* tidying must never stop the game from starting */ }
    }

    [STAThread]
    static int Main()
    {
        self = Application.ExecutablePath; // read before an update renames this running exe
        int rc = Run();
        if (rc == 75) { Process.Start(new ProcessStartInfo(self) { UseShellExecute = false }); return 0; } // updated itself: start the new copy (mutex is free by now)
        return rc;
    }

    static int Run()
    {
        bool first;
        using (var mutex = new Mutex(true, "RLCareerHubTiersModLauncher", out first))
        {
            if (!first) { MessageBox.Show("The Modifier is already starting.\nPass the game's start screen, then it finishes by itself. If it does not, close the game and try again.", Title); return 0; }
            try
            {
                string game = FindGame(AppDomain.CurrentDomain.BaseDirectory, InstalledGames());
                if (game == null)
                {
                    MessageBox.Show("RL Career Hub was not found.\n\nInstall the game, or put this file in the same folder as \"" + GameExe + "\" and start it from there.", Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return 1;
                }
                // A running game cannot be attached to, unless this launcher started it and gave up waiting: its debug port is then still open.
                int port;
                if (!int.TryParse(Environment.GetEnvironmentVariable("BTIER_PORT"), out port) || port <= 0) port = 9339; // as in launcher/start.js
                if (Process.GetProcessesByName("RL Career Hub").Length > 0 && !PortListening(port))
                {
                    MessageBox.Show("RL Career Hub is already running.\n\nClose it, then start the Modifier again.", Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return 1;
                }

                var asm = Assembly.GetExecutingAssembly();
                long size;
                using (var s = asm.GetManifestResourceStream("mod.zip")) size = s.Length;
                // size alone is not enough: two builds can differ by nothing in size, and the new one would then run the old files
                string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RLCareerHubTiersMod", size + "-" + asm.ManifestModule.ModuleVersionId.ToString("N").Substring(0, 8));
                string node = Path.Combine(root, "node.exe");
                if (!File.Exists(node))
                {
                    string tmpDir = root + ".tmp";
                    if (Directory.Exists(tmpDir)) Directory.Delete(tmpDir, true);
                    Directory.CreateDirectory(Path.GetDirectoryName(root));
                    string zip = Path.Combine(Path.GetTempPath(), "tiersmod-" + Guid.NewGuid().ToString("N") + ".zip");
                    using (var s = asm.GetManifestResourceStream("mod.zip")) using (var f = File.Create(zip)) s.CopyTo(f);
                    ZipFile.ExtractToDirectory(zip, tmpDir);
                    File.Delete(zip);
                    if (Directory.Exists(root)) Directory.Delete(root, true);
                    Directory.Move(tmpDir, root);
                }
                RemoveOldVersions(root);

                var psi = new ProcessStartInfo(node, "\"" + Path.Combine(root, "launcher", "start.js") + "\" \"" + game + "\"")
                {
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WorkingDirectory = root
                };
                psi.EnvironmentVariables["TIERSMOD_EXE"] = self;
                using (var p = Process.Start(psi))
                {
                    p.WaitForExit(); // returns once the mod is attached (after the game's start screen) or failed
                    if (p.ExitCode == 75) return 75;
                    if (p.ExitCode != 0)
                    {
                        string log = Path.Combine(Path.GetTempPath(), "btier-injector.log");
                        MessageBox.Show("The mod could not attach to the game (is another copy of the game already open?).\n\nClose the game and try again.\nLog: " + log, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                        return 1;
                    }
                }
                return 0;
            }
            catch (Exception e)
            {
                MessageBox.Show("Could not start:\n" + e.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }
    }
}
