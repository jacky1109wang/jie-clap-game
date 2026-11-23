using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("JIE - Clap Duel 1.0-alpha_test")]
[assembly: AssemblyDescription("JIE - Clap Duel 1.0-alpha_test single-player build")]
[assembly: AssemblyProduct("JIE - Clap Duel")]
[assembly: AssemblyInformationalVersion("1.0-alpha_test")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

internal static class Program
{
    private const string ResourceName = "JieClapDuel.Standalone.html";

    [STAThread]
    private static void Main(string[] args)
    {
        try
        {
            string appData = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "JieClapDuel");
            Directory.CreateDirectory(appData);
            string htmlPath = Path.Combine(appData, "jie-clap-duel.html");
            ExtractGame(htmlPath);

            if (args.Length > 0 &&
                (args[0] == "--extract-only" || args[0] == "/extract-only"))
            {
                return;
            }

            string edge = FindEdge();
            if (edge != null)
            {
                ProcessStartInfo info = new ProcessStartInfo();
                info.FileName = edge;
                info.Arguments = "--app=\"" + new Uri(htmlPath).AbsoluteUri + "\" --window-size=1440,960";
                info.UseShellExecute = false;
                Process.Start(info);
                return;
            }

            ProcessStartInfo browser = new ProcessStartInfo();
            browser.FileName = htmlPath;
            browser.UseShellExecute = true;
            Process.Start(browser);
        }
        catch (Exception error)
        {
            MessageBox.Show(
                "The game could not be started.\r\n\r\n" + error.Message,
                "JIE - Clap Duel",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
        }
    }

    private static void ExtractGame(string destination)
    {
        Assembly assembly = Assembly.GetExecutingAssembly();
        using (Stream resource = assembly.GetManifestResourceStream(ResourceName))
        {
            if (resource == null)
            {
                throw new InvalidOperationException("Embedded game resource is missing.");
            }

            string temporary = destination + ".tmp";
            using (FileStream output = new FileStream(temporary, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                resource.CopyTo(output);
            }
            File.Copy(temporary, destination, true);
            File.Delete(temporary);
        }
    }

    private static string FindEdge()
    {
        string[] candidates = new string[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                @"Microsoft\Edge\Application\msedge.exe")
        };

        foreach (string candidate in candidates)
        {
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }
        return null;
    }
}
