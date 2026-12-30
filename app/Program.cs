using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace Gracebound;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var test = args.Contains("--self-test");
        using var mutex = new Mutex(true, test ? "Local\\GraceboundVerify" : "Local\\GraceboundTracker", out bool first);
        if (!first)
        {
            if (!test) MessageBox.Show("Gracebound is already running. Switch to it with Alt + Tab.", "Gracebound");
            return 2;
        }
        var app = new Application();
        return app.Run(new Desktop(test));
    }
}

internal sealed class Desktop : Window
{
    private const string Origin = "https://gracebound.local/";
    private readonly bool testing;
    private readonly bool emptyTest;
    private const string RuntimeUrl = "https://developer.microsoft.com/en-us/microsoft-edge/webview2/#download-section";
    private readonly bool watchTest = Environment.GetCommandLineArgs().Contains("--watch-test");
    private DateTime? firstVerified;
    private readonly WebView2 view = new();
    private readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromSeconds(3) };
    private readonly string home;
    private string StateFile => Path.Combine(home, "journal.json");
    private string SourcesFile => Path.Combine(home, "source.json");
    private string Copies => Path.Combine(home, "Backups");
    private readonly string defaultFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "EldenRing");
    private string? source;
    private DateTime loadedAt;
    private bool reading, closed, manual, automatic;
    private readonly JsonSerializerOptions json = JsonSerializerOptions.Web;
    private readonly Assembly assets = typeof(Desktop).Assembly;
    private CoreWebView2 Browser => view.CoreWebView2;
    private bool ready;
    private string? pendingError;

    internal Desktop(bool test)
    {
        testing = test;
        emptyTest = test && Environment.GetCommandLineArgs().Contains("--empty-profile");
        home = test ? Path.GetFullPath(emptyTest ? ".work/empty-test" : ".work/native-test") :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Gracebound");
        if (emptyTest) defaultFolder = Path.Combine(home, "NoSteamData");
        Title = "Gracebound   ·   Elden Ring build companion";
        Background = new SolidColorBrush(Color.FromRgb(15, 19, 19));
        Width = Math.Min(1440, SystemParameters.WorkArea.Width);
        Height = Math.Min(945, SystemParameters.WorkArea.Height);
        MinWidth = Math.Min(900, SystemParameters.WorkArea.Width);
        MinHeight = Math.Min(600, SystemParameters.WorkArea.Height);
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        if (test) { Opacity = 0; ShowActivated = false; ShowInTaskbar = false; }
        view.DefaultBackgroundColor = System.Drawing.Color.FromArgb(15, 19, 19);
        Content = view;
        Loaded += async (_, _) => await Start();
        Closed += (_, _) => { closed = true; timer.Stop(); view.Dispose(); };
    }

    private async Task Start()
    {
        try
        {
            Directory.CreateDirectory(home);
            try
            {
                if (!emptyTest && File.Exists(SourcesFile))
                {
                    var settings = JsonSerializer.Deserialize<Options>(File.ReadAllText(SourcesFile), json);
                    automatic = settings?.Automatic ?? false;
                    if (settings?.File is string path && Allowed(path)) { source = path; manual = true; }
                }
            }
            catch (Exception) { pendingError = "Could not read save preferences. Using Steam discovery."; }
            if (string.IsNullOrWhiteSpace(CoreWebView2Environment.GetAvailableBrowserVersionString()))
                throw new WebView2RuntimeNotFoundException();
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(home, "WebView"),
                new CoreWebView2EnvironmentOptions("--disable-features=msEdgeSidebarV2 --disable-background-networking"));
            if (closed) return;
            await view.EnsureCoreWebView2Async(env);
            var core = Browser;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.IsSwipeNavigationEnabled = false;
            core.Settings.IsBuiltInErrorPageEnabled = false;
            core.Settings.IsWebMessageEnabled = true;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsZoomControlEnabled = true;
            core.NavigationStarting += (_, e) => { e.Cancel = e.Uri != Origin && e.Uri != Origin + "index.html"; };
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.DownloadStarting += (_, e) => e.Cancel = true;
            core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (_, e) =>
            {
                string path = e.Request.Uri.StartsWith(Origin, StringComparison.Ordinal) ? e.Request.Uri[Origin.Length..] : "/";
                if (path == "") path = "index.html";
                var stream = assets.GetManifestResourceStream(path);
                string mime = Path.GetExtension(path) switch
                {
                    ".html" => "text/html; charset=utf-8",
                    ".css" => "text/css; charset=utf-8",
                    ".js" or ".mjs" => "text/javascript; charset=utf-8",
                    ".json" => "application/json; charset=utf-8",
                    ".png" => "image/png",
                    ".svg" => "image/svg+xml",
                    ".woff2" => "font/woff2",
                    ".ttf" => "font/ttf",
                    _ => "text/plain; charset=utf-8"
                };
                e.Response = env.CreateWebResourceResponse(stream, stream == null ? 404 : 200, stream == null ? "Not Found" : "OK",
                    $"Content-Type: {mime}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
            };
            core.WebMessageReceived += OnMessage;
            timer.Tick += async (_, _) => await Refresh(false);
            core.Navigate(Origin);
            if (testing)
            {
                await Task.Delay(TimeSpan.FromSeconds(watchTest ? 240 : 30));
                if (!closed) Finish("Timeout waiting for the desktop interface", 1);
            }
        }
        catch (WebView2RuntimeNotFoundException) when (!testing)
        {
            if (closed) return;
            var openPage = MessageBox.Show(this,
                "Gracebound needs Microsoft Edge WebView2 to show the tracker.\n\n" +
                "Install Microsoft's Evergreen Runtime, then open Gracebound again. " +
                "Open the official Microsoft download page now?",
                "Gracebound · Missing WebView2 Runtime", MessageBoxButton.YesNo,
                MessageBoxImage.Information, MessageBoxResult.No);
            if (openPage == MessageBoxResult.Yes)
            {
                try { Process.Start(new ProcessStartInfo(RuntimeUrl) { UseShellExecute = true }); }
                catch (Exception) { MessageBox.Show(this, "Open this link in your browser\n\n" + RuntimeUrl, "Gracebound"); }
            }
            Close();
        }
        catch (Exception ex)
        {
            if (closed) return;
            if (testing) Finish(ex.ToString(), 1);
            else
            {
                MessageBox.Show($"Gracebound could not start. Please check Microsoft Edge WebView2 Runtime and local storage.\n\n{ex.Message}", "Gracebound");
                Close();
            }
        }
    }

    private void Finish(string result, int code)
    {
        File.WriteAllText(Path.Combine(home, "result.txt"), result);
        Application.Current.Shutdown(code);
    }

    private void Post(object value)
    {
        if (!closed) Browser.PostWebMessageAsJson(JsonSerializer.Serialize(value, json));
    }
    private static bool Allowed(string file) => Path.IsPathFullyQualified(file) &&
        (file.EndsWith(".sl2", StringComparison.OrdinalIgnoreCase) || file.EndsWith(".sl2.bak", StringComparison.OrdinalIgnoreCase));

    private static void WriteJson(string file, string text)
    {
        var tmp = file + ".new";
        using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            fs.Write(System.Text.Encoding.UTF8.GetBytes(text));
            fs.Flush(true);
        }
        if (File.Exists(file)) File.Replace(tmp, file, file + ".previous", true);
        else File.Move(tmp, file);
    }

    private JsonElement? Journal()
    {
        foreach (string name in new[] { StateFile, StateFile + ".previous" })
        {
            if (!File.Exists(name)) continue;
            try
            {
                var obj = JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(name));
                if (obj.ValueKind == JsonValueKind.Object) return obj;
            }
            catch (Exception) { pendingError = "The journal could not be read. Tried the previous local copy."; }
        }
        return null;
    }

    private record Options(string? File, bool Automatic);
    private void SaveOptions() => WriteJson(SourcesFile, JsonSerializer.Serialize(new Options(manual ? source : null, automatic), json));

    private void Info() => Post(new
    {
        type = "info",
        manual,
        automatic,
        folder = home,
        filename = source == null ? null : Path.GetFileName(source),
        copies = Directory.Exists(Copies) ? Directory.EnumerateFiles(Copies, "*.sl2").Count() : 0
    });

    private async void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (closed || (e.Source != Origin && e.Source != Origin + "index.html")) return;
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var msg = doc.RootElement;
            var type = msg.GetProperty("type").GetString();
            switch (type)
            {
                case "ready":
                    ready = true;
                    Post(new { type = "init", journal = emptyTest ? null : Journal(), testing, watchTest, emptyTest,
                        version = assets.GetName().Version?.ToString(3) });
                    Info();
                    if (pendingError != null) Post(new { type = "notice", message = pendingError });
                    await Refresh(true);
                    if (!closed) timer.Start();
                    break;
                case "persist":
                    var content = msg.GetProperty("value");
                    if (content.ValueKind == JsonValueKind.Object && content.GetRawText().Length <= 32 * 1024 * 1024)
                        WriteJson(StateFile, content.GetRawText());
                    else throw new InvalidDataException("Journal is too large.");
                    break;
                case "refresh": await Refresh(true); break;
                case "choose" when !testing && !reading:
                    var dialog = new OpenFileDialog
                    {
                        Title = "Open a PC save for read-only tracking",
                        CheckFileExists = true,
                        Filter = "Elden Ring save|*.sl2;*.sl2.bak",
                        Multiselect = false
                    };
                    if (Directory.Exists(defaultFolder)) dialog.InitialDirectory = defaultFolder;
                    if (dialog.ShowDialog(this) == true && Allowed(dialog.FileName))
                    {
                        var chosen = dialog.FileName;
                        await Task.Run(() => SaveReader.Parse(SaveReader.ReadStable(chosen), chosen, File.GetLastWriteTimeUtc(chosen)));
                        source = chosen; manual = true; loadedAt = default;
                        SaveOptions(); Info(); await Refresh(true);
                    }
                    break;
                case "discover" when !reading:
                    source = null; manual = false; loadedAt = default;
                    SaveOptions(); Info(); await Refresh(true); break;
                case "automatic":
                    automatic = msg.GetProperty("enabled").GetBoolean();
                    SaveOptions(); Info(); break;
                case "backup" when !testing && !reading: await Refresh(true, true); break;
                case "folder" when !testing:
                    Directory.CreateDirectory(Copies);
                    Process.Start(new ProcessStartInfo { FileName = Copies, UseShellExecute = true }); break;
                case "verified" when testing:
                    if (watchTest && firstVerified == null)
                    {
                        firstVerified = loadedAt;
                        File.WriteAllText(Path.Combine(home, "result.txt"), "Initial snapshot at " + loadedAt.ToString("o"));
                        break;
                    }
                    if (watchTest && firstVerified == loadedAt) break;
                    await Task.Delay(350);
                    if (closed) return;
                    using (var shot = File.Create(Path.Combine(home, emptyTest ? "welcome.png" : "overview.png")))
                        await Browser.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
                    Finish(JsonSerializer.Serialize(new { firstVerified, loadedAt, report = msg.GetProperty("report") }, json), 0);
                    break;
                case "failure" when testing: Finish(msg.GetProperty("message").GetString() ?? "Error", 1); break;
                default: if (reading) Post(new { type = "notice", message = "A save is being read. Try again shortly." }); break;
            }
        }
        catch (Exception ex)
        {
            if (testing) Finish(ex.ToString(), 1);
            else Post(new { type = "notice", message = ex.Message });
        }
    }

    private string? Discover() => !Directory.Exists(defaultFolder) ? null :
        Directory.EnumerateFiles(defaultFolder, "ER0000.sl2", new EnumerationOptions
        {
            RecurseSubdirectories = true,
            MaxRecursionDepth = 1,
            IgnoreInaccessible = true,
            AttributesToSkip = FileAttributes.ReparsePoint
        }).OrderByDescending(File.GetLastWriteTimeUtc).FirstOrDefault();

    private bool IsLivePath(string file)
    {
        var parent = Directory.GetParent(Path.GetFullPath(file));
        return Path.GetFileName(file).Equals("ER0000.sl2", StringComparison.OrdinalIgnoreCase) &&
            (string.Equals(parent?.FullName, defaultFolder, StringComparison.OrdinalIgnoreCase) ||
             string.Equals(parent?.Parent?.FullName, defaultFolder, StringComparison.OrdinalIgnoreCase));
    }

    private async Task Refresh(bool force, bool backup = false)
    {
        if (closed || !ready || reading) return;
        reading = true;
        try
        {
            string? file = manual ? source : Discover();
            if (file == null || !File.Exists(file)) throw new FileNotFoundException("No Steam save found. Start a character in Elden Ring or choose an existing PC save.");
            var stamp = File.GetLastWriteTimeUtc(file);
            if (!force && file == source && loadedAt == stamp) return;
            bool auto = automatic && !testing && !backup && !manual;
            var result = await Task.Run(() =>
            {
                Thread.Sleep(125);
                var b = SaveReader.ReadStable(file);
                if (File.GetLastWriteTimeUtc(file) != stamp) throw new IOException("Save updated during import. Checking again shortly.");
                var snapshot = SaveReader.Parse(b, file, stamp);
                // A backup can contain past versions of the live characters. Give it
                // separate journals and goals. Picking the real Steam file preserves both.
                if (manual && !IsLivePath(file))
                    snapshot = SaveReader.SeparateCopy(snapshot, file);
                string? copy = null;
                if (backup || auto)
                {
                    try
                    {
                        copy = new BackupStore(Copies, TimeProvider.System).Save(b, file, stamp, backup);
                    }
                    catch (Exception ex) { copy = "Backup skipped. " + ex.Message; }
                }
                return (snapshot, copy);
            });
            if (closed) return;
            loadedAt = stamp;
            source = file;
            Info();
            Post(new { type = "snapshot", save = result.snapshot, refresh = force });
            if (result.copy != null) Post(new { type = "notice", message = result.copy });
        }
        catch (Exception ex)
        {
            loadedAt = default;
            Post(new { type = "waiting", message = ex.Message });
        }
        finally { reading = false; }
    }
}
