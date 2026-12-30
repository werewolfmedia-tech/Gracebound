// This entry point is compiled exclusively into the QA target.
// The certificate choice is exercised through a fake. No trust changes here.
using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace GraceboundSetup
{
    internal class SetupTests
    {
        sealed class Scenario : ISetup
        {
            public bool Installed { get; set; }
            public string Folder => @"C:\Users\Player\AppData\Local\Programs\Gracebound";
            public TrustState State = TrustState.Optional;
            public bool FailInstall, DeclineTrust, BlockTrust;
            public int Installs, Requests;
            public TrustState ReadTrust() => State;
            public void Install(Action<string> report)
            {
                Installs++;
                report("Checking package…");
                if (FailInstall) throw new IOException("Simulated installation failure.");
                Installed = true;
            }
            public bool RequestCurrentUserTrust()
            {
                Requests++;
                if (!Installed) throw new InvalidOperationException("Asked for trust before installing.");
                if (BlockTrust) throw new UnauthorizedAccessException();
                return !DeclineTrust;
            }
            public void Launch() => throw new Exception("Unexpected launch");
        }

        static readonly string Output = Path.GetFullPath(".work/setup-tests");
        static readonly List<string> Notes = new List<string>();
        static void Check(bool condition, string message)
        {
            if (!condition) throw new Exception(message);
        }
        static void Save(MainWindow window, string name)
        {
            window.UpdateLayout();
            var root = (FrameworkElement)window.Content;
            var b = new RenderTargetBitmap((int)Math.Ceiling(root.ActualWidth), (int)Math.Ceiling(root.ActualHeight), 96, 96, PixelFormats.Pbgra32);
            b.Render(root);
            var output = new PngBitmapEncoder();
            output.Frames.Add(BitmapFrame.Create(b));
            using (var file = File.Create(Path.Combine(Output, name + ".png"))) output.Save(file);
            Notes.Add(name + " / scrollable height " + window.Scroller.ScrollableHeight);
        }

        static async Task RunCase(Scenario s, bool optIn, string name)
        {
            var window = new MainWindow(s) { Opacity = 0, ShowInTaskbar = false, ShowActivated = false };
            window.Show();
            await window.Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle);
            Check(window.TrustOptIn.IsChecked == false, "Trust was not off by default");
            Check(window.TrustOptIn.IsVisible == (s.State == TrustState.Optional), "Invalid trust toggle state");
            if (name == "install")
            {
                Save(window, "welcome");
                window.ViewDetails.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                await window.Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle);
                Save(window, "details");
                Check(window.CertHash.Text == WindowsSetup.CertDigest && window.Thumbprint.Text == WindowsSetup.SignerId, "Fingerprint mismatch");
                window.Primary.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                Check(window.TrustOptIn.IsChecked == false, "Viewing the certificate opted in");
                window.Height = 560;
                await window.Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle);
                Save(window, "small");
                window.Height = 660;
            }
            if (optIn && s.State == TrustState.Optional) window.TrustOptIn.IsChecked = true;
            if (name == "declined") Save(window, "opt-in");
            if (name == "repair") Save(window, "existing");
            if (name == "blocked") Save(window, "blocked-trust");
            var install = window.InstallAsync();
            await window.InstallAsync(); // double clicks must have no effect
            await install;
            await window.Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle);
            Check(s.Installs == 1, "Incorrect install count");
            Check(s.Requests == (optIn && !s.FailInstall && s.State == TrustState.Optional ? 1 : 0), "Unexpected trust request");
            Check(s.Installed == !s.FailInstall, "Unexpected outcome");
            if (s.FailInstall)
            {
                Check(window.ResultTitle.Text.Contains("attention"), "Error not surfaced");
                window.Primary.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                Check(window.TrustOptIn.IsChecked == false, "Retry retained prior consent");
            }
            else
            {
                Check(window.Primary.Content.ToString() == "Launch Gracebound", "No launch option");
                if (s.DeclineTrust || s.BlockTrust) Check(window.ResultHint.Text.Contains("did not confirm"), "Refusal ignored");
                if (s.Requests == 1 && !s.BlockTrust && !s.DeclineTrust) Check(window.ResultHint.Text.Contains("trusted for your account"), "Incorrect success message");
            }
            Save(window, name);
            window.Close();
        }

        static async Task CheckSetup()
        {
            using (var cert = WindowsSetup.PublicCertificate())
                Check(!cert.HasPrivateKey && cert.Thumbprint == WindowsSetup.SignerId, "Bad public certificate");
            string temp = null;
            WindowsSetup.WithVerifiedPackage(path => temp = path);
            Check(!File.Exists(temp), "Temporary MSI was left behind");
            Notes.Add("Verified embedded public certificate, signed MSI digest and temporary-file cleanup.");
            await RunCase(new Scenario(), false, "install");
            await RunCase(new Scenario(), true, "accepted");
            await RunCase(new Scenario { DeclineTrust = true }, true, "declined");
            await RunCase(new Scenario { BlockTrust = true }, true, "refused");
            await RunCase(new Scenario { State = TrustState.Unavailable }, false, "blocked");
            await RunCase(new Scenario { Installed = true, State = TrustState.AlreadyTrusted }, true, "repair");
            await RunCase(new Scenario { FailInstall = true }, true, "retry");
            Notes.Add("PASS - opt-in, decline, cancel, policy block, default install, failed install, reset, repair.");
        }

        [STAThread]
        public static int Main()
        {
            Directory.CreateDirectory(Output);
            var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            app.DispatcherUnhandledException += (sender, e) =>
            {
                File.WriteAllText(Path.Combine(Output, "report.txt"), e.Exception.ToString());
                e.Handled = true;
                app.Shutdown(1);
            };
            app.Startup += async (_, __) =>
            {
                int code = 0;
                try { await CheckSetup(); }
                catch (Exception e) { code = 1; Notes.Add(e.ToString()); }
                File.WriteAllLines(Path.Combine(Output, "report.txt"), Notes);
                app.Shutdown(code);
            };
            return app.Run();
        }
    }
}
