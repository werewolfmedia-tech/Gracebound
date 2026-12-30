using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Threading;

namespace GraceboundSetup
{
    internal enum TrustState { Optional, AlreadyTrusted, Unavailable }

    internal interface ISetup
    {
        bool Installed { get; }
        string Folder { get; }
        TrustState ReadTrust();
        void Install(Action<string> report);
        bool RequestCurrentUserTrust();
        void Launch();
    }

    internal sealed class WindowsSetup : ISetup
    {
        internal const string ProductCode = "{211300E8-6B98-4FFF-ACBE-E679AE0D3083}";
        internal const string SignerId = "3F6A355022A7D48B5BEDFEC951C36CCDB08EEFFF";
        internal const string CertDigest = "5F4045E6483607437B5D89F9163064305A0CED9E2D7326121B639421F3526B66";
        internal const string AppDigest = "04E77773B80E04B5D3D471B58A0B358C4CC374E208E389DAA73735C609FE2D01";
        private static readonly Assembly Assets = typeof(WindowsSetup).Assembly;
        private static string Special(Environment.SpecialFolder which)
        {
            string path = Environment.GetFolderPath(which, Environment.SpecialFolderOption.DoNotVerify);
            if (string.IsNullOrWhiteSpace(path) || !Path.IsPathRooted(path))
                throw new IOException("Windows could not locate the " + which + " folder for this account.");
            return path;
        }

        public string Folder { get; } = Path.Combine(Special(Environment.SpecialFolder.LocalApplicationData), "Programs", "Gracebound");
        private string Executable => Path.Combine(Folder, "Gracebound.exe");
        public bool Installed => MsiQueryProductState(ProductCode) == 5;
        private bool installationVerified;

        [DllImport("msi.dll", CharSet = CharSet.Unicode)]
        private static extern int MsiQueryProductState(string product);
        [DllImport("msi.dll", CharSet = CharSet.Unicode)]
        private static extern uint MsiInstallProduct(string packagePath, string options);
        [DllImport("msi.dll")]
        private static extern int MsiSetInternalUI(int level, IntPtr owner);

        private static Stream Resource(string name) => Assets.GetManifestResourceStream(name)
            ?? throw new InvalidDataException("Setup is missing " + name + ". Ask the sender for a fresh copy.");

        private static string Digest(Stream input)
        {
            using (var hash = SHA256.Create())
                return BitConverter.ToString(hash.ComputeHash(input)).Replace("-", "");
        }

        internal static void RequireHash(string path, string expected)
        {
            using (var input = File.OpenRead(path))
                if (!String.Equals(Digest(input), expected, StringComparison.Ordinal))
                    throw new InvalidDataException("The integrity check failed for " + Path.GetFileName(path) +
                        ". Keep Windows protections enabled and ask the sender for a fresh copy.");
        }

        internal static X509Certificate2 PublicCertificate()
        {
            using (var input = Resource("Gracebound-Friends.cer"))
            using (var buffer = new MemoryStream())
            {
                input.CopyTo(buffer);
                buffer.Position = 0;
                if (Digest(buffer) != CertDigest) throw new InvalidDataException("Unexpected certificate fingerprint.");
                var cert = new X509Certificate2(buffer.ToArray());
                var usage = cert.Extensions.OfType<X509EnhancedKeyUsageExtension>().Single().EnhancedKeyUsages;
                var flags = cert.Extensions.OfType<X509KeyUsageExtension>().Single().KeyUsages;
                if (cert.HasPrivateKey || cert.Thumbprint != SignerId ||
                    cert.Extensions.OfType<X509BasicConstraintsExtension>().Single().CertificateAuthority ||
                    flags != X509KeyUsageFlags.DigitalSignature ||
                    usage.Count != 1 || usage[0].Value != "1.3.6.1.5.5.7.3.3")
                {
                    cert.Dispose();
                    throw new InvalidDataException("Invalid Gracebound code-signing certificate.");
                }
                return cert;
            }
        }

        private static bool Present(X509Store store)
        {
            foreach (var match in store.Certificates.Find(X509FindType.FindByThumbprint, SignerId, false))
            {
                using (var data = new MemoryStream(match.RawData))
                    if (Digest(data) == CertDigest) return true;
            }
            return false;
        }

        public TrustState ReadTrust()
        {
            try
            {
                using (var cert = PublicCertificate())
                using (var roots = new X509Store(StoreName.Root, StoreLocation.CurrentUser))
                {
                    roots.Open(OpenFlags.ReadOnly | OpenFlags.OpenExistingOnly);
                    if (Present(roots)) return TrustState.AlreadyTrusted;
                    if (DateTime.Now < cert.NotBefore || DateTime.Now > cert.NotAfter)
                        return TrustState.Unavailable;
                    return TrustState.Optional;
                }
            }
            catch (Exception) { return TrustState.Unavailable; }
        }

        // Called only from an explicit, visible opt-in after installation. Windows
        // handles the certificate prompt. A refusal is a successful app install.
        public bool RequestCurrentUserTrust()
        {
            if (!installationVerified || ReadTrust() != TrustState.Optional)
                return ReadTrust() == TrustState.AlreadyTrusted;
            RequireHash(Executable, AppDigest);
            using (var cert = PublicCertificate())
            using (var signer = new X509Certificate2(X509Certificate.CreateFromSignedFile(Executable)))
            using (var installer = new X509Certificate2(X509Certificate.CreateFromSignedFile(Assets.Location)))
            using (var roots = new X509Store(StoreName.Root, StoreLocation.CurrentUser))
            {
                if (!cert.RawData.SequenceEqual(signer.RawData) || !cert.RawData.SequenceEqual(installer.RawData))
                    return false;
                roots.Open(OpenFlags.ReadWrite | OpenFlags.OpenExistingOnly);
                if (!Present(roots)) roots.Add(cert);
            }
            return ReadTrust() == TrustState.AlreadyTrusted;
        }

        private void CheckDestination()
        {
            if (Mutex.TryOpenExisting(@"Local\GraceboundTracker", out var running))
            {
                running.Dispose();
                throw new IOException("Close Gracebound, then try again. Your characters and goals will be kept.");
            }
            foreach (string path in new[] { Path.GetDirectoryName(Folder), Folder, Executable })
                if ((Directory.Exists(path) || File.Exists(path)) &&
                    (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("The install location contains a link. Choose a regular Windows profile to install.");
            if (Installed) return;
            foreach (string path in new[] { Executable, Path.Combine(Special(Environment.SpecialFolder.DesktopDirectory), "Gracebound.lnk"),
                Path.Combine(Special(Environment.SpecialFolder.Programs), "Gracebound.lnk") })
                if (File.Exists(path) || Directory.Exists(path))
                    throw new IOException("An existing file uses this name. Rename it first so Setup can keep it safe.\n" + path);
        }

        // Only the embedded MSI can be installed. Keep it locked against changes
        // from verification until Windows Installer has finished using it.
        internal static void WithVerifiedPackage(Action<string> run)
        {
            string temp = Path.Combine(Path.GetTempPath(), "GraceboundSetup-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(temp);
            string msi = Path.Combine(temp, "Gracebound.msi");
            try
            {
                using (var output = new FileStream(msi, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                using (var input = Resource("Gracebound.msi")) input.CopyTo(output);
                using (var input = File.OpenRead(msi))
                {
                    if (Digest(input) != Pins.PackageSha256)
                        throw new InvalidDataException("Setup could not verify the Windows Installer package.");
                    run(msi);
                }
            }
            finally
            {
                try { File.Delete(msi); Directory.Delete(temp, false); }
                catch (IOException) { /* Windows may still be releasing the MSI. */ }
                catch (UnauthorizedAccessException) { }
            }
        }

        internal static void InstallMsi(string path, bool repair)
        {
            int old = MsiSetInternalUI(2, IntPtr.Zero); // The interactive WPF window owns progress.
            try
            {
                var result = MsiInstallProduct(path, "REBOOT=ReallySuppress" +
                    (repair ? " REINSTALL=ALL REINSTALLMODE=avus" : ""));
                if (result == 0) return;
                if (result == 3010) throw new IOException("Windows needs to restart to finish installation. Restart, then open Gracebound from your desktop.");
                if (result == 1618) throw new IOException("Another installation is in progress. Wait for it to finish and try again.");
                if (result == 1625) throw new IOException("Your Windows policy does not permit this installation. Contact your administrator.");
                if (result == 1602) throw new IOException("Windows Installer canceled the installation.");
                throw new IOException($"Windows Installer returned {result}. " + new Win32Exception((int)result).Message);
            }
            finally { if (old != 0) MsiSetInternalUI(old, IntPtr.Zero); }
        }

        public void Install(Action<string> report)
        {
            installationVerified = false;
            CheckDestination();
            bool repair = Installed;
            report("Checking the signed package…");
            WithVerifiedPackage(path =>
            {
                report(repair ? "Restoring Gracebound and shortcuts…" : "Installing Gracebound and creating shortcuts…");
                InstallMsi(path, repair);
            });
            report("Verifying the installed app…");
            RequireHash(Executable, AppDigest);
            if (!Installed || !File.Exists(Path.Combine(Special(Environment.SpecialFolder.DesktopDirectory), "Gracebound.lnk")) ||
                !File.Exists(Path.Combine(Special(Environment.SpecialFolder.Programs), "Gracebound.lnk")))
                throw new IOException("Windows did not confirm both shortcuts. Reopen Setup and choose Repair.");
            installationVerified = true;
        }

        public void Launch()
        {
            RequireHash(Executable, AppDigest);
            Process.Start(new ProcessStartInfo(Executable) { WorkingDirectory = Folder, UseShellExecute = true });
        }
    }
}
