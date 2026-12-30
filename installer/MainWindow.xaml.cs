using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;

namespace GraceboundSetup
{
    public partial class MainWindow : Window
    {
        private readonly ISetup setup;
        private enum Page { Welcome, Details, Working, Success, Error }
        private Page page;
        private Page previous;
        private bool repair;
        private TrustState state;

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        internal MainWindow(ISetup setup)
        {
            this.setup = setup;
            InitializeComponent();
            MaxWidth = SystemParameters.WorkArea.Width;
            MaxHeight = SystemParameters.WorkArea.Height;
            if (MaxHeight < 650) ArtRow.Height = new GridLength(110);
            SourceInitialized += (_, __) =>
            {
                int dark = 1;
                DwmSetWindowAttribute(new WindowInteropHelper(this).Handle, 20, ref dark, sizeof(int));
            };
            Folder.Text = setup.Folder;
            Folder.ToolTip = setup.Folder;
            CertHash.Text = WindowsSetup.CertDigest;
            Thumbprint.Text = WindowsSetup.SignerId;
            Prepare();
        }

        private void Prepare()
        {
            repair = setup.Installed;
            state = setup.ReadTrust();
            TrustOptIn.IsChecked = false;
            Heading.Text = repair ? "Repair your installation" : "Install for this Windows account";
            TrustOptIn.Visibility = state == TrustState.Optional ? Visibility.Visible : Visibility.Collapsed;
            switch (state)
            {
                case TrustState.Optional:
                    TrustTitle.Text = "Trust the signing certificate?";
                    TrustCopy.Text = "Gracebound Friends is self-signed. Adding it to your trusted roots can also let Windows trust other software signed with this key.";
                    break;
                case TrustState.AlreadyTrusted:
                    TrustTitle.Text = "Certificate already trusted";
                    TrustCopy.Text = "Windows already trusts this certificate. Setup will leave your certificate settings unchanged.";
                    break;
                default:
                    TrustTitle.Text = "Certificate trust unavailable";
                    TrustCopy.Text = "The certificate could not be validated on this PC. You can install the app without changing Windows trust.";
                    break;
            }
            ShowPage(Page.Welcome);
        }

        private bool WantsTrust => state == TrustState.Optional && TrustOptIn.IsChecked == true;

        private void ChoiceChanged(object sender, RoutedEventArgs e)
        {
            if (Primary == null || page != Page.Welcome) return;
            Primary.Content = (repair ? "Repair" : "Install") + (WantsTrust ? " and trust" : " Gracebound");
            ChoiceInfo.Text = WantsTrust
                ? "Windows may ask for confirmation. Declining keeps Gracebound installed."
                : "Setup will leave Windows certificate trust unchanged.";
        }

        private void ShowPage(Page target)
        {
            page = target;
            Welcome.Visibility = page == Page.Welcome ? Visibility.Visible : Visibility.Collapsed;
            Details.Visibility = page == Page.Details ? Visibility.Visible : Visibility.Collapsed;
            Working.Visibility = page == Page.Working ? Visibility.Visible : Visibility.Collapsed;
            Result.Visibility = page == Page.Success || page == Page.Error ? Visibility.Visible : Visibility.Collapsed;
            Primary.Visibility = page == Page.Working ? Visibility.Collapsed : Visibility.Visible;
            Secondary.Visibility = Primary.Visibility;
            Secondary.Content = page == Page.Success || page == Page.Error ? "Close" : "Cancel";
            FooterText.Text = page == Page.Welcome ? "72.3 MB   ·   Per-user install" :
                page == Page.Details ? "Code signing only" : page == Page.Working ? "Please keep this window open." : "Gracebound   /   1.0.1";
            if (page == Page.Welcome) ChoiceChanged(this, null);
            else if (page == Page.Details) Primary.Content = "Back";
            else if (page == Page.Success) Primary.Content = "Launch Gracebound";
            else if (page == Page.Error) Primary.Content = "Try again";
            Scroller.ScrollToHome();
        }

        private void ShowDetails(object sender, RoutedEventArgs e)
        {
            if (page != Page.Welcome && page != Page.Success) return;
            previous = page;
            ShowPage(Page.Details);
        }

        private async void Next(object sender, RoutedEventArgs e)
        {
            switch (page)
            {
                case Page.Welcome:
                    await InstallAsync();
                    break;
                case Page.Details:
                    ShowPage(previous);
                    break;
                case Page.Error:
                    Prepare();
                    break;
                case Page.Success:
                    try { setup.Launch(); Close(); }
                    catch (Exception error)
                    {
                        MessageBox.Show(this, "The app is installed, but it could not open.\n\n" + error.Message,
                            Title, MessageBoxButton.OK, MessageBoxImage.Information);
                    }
                    break;
            }
        }

        internal async Task InstallAsync()
        {
            if (page != Page.Welcome) return;
            bool requested = WantsTrust;
            ProgressTitle.Text = repair ? "Repairing Gracebound" : "Installing Gracebound";
            ProgressLabel.Text = "Preparing your installation…";
            ShowPage(Page.Working);
            try
            {
                await Task.Run(() => setup.Install(message => Dispatcher.Invoke(() => ProgressLabel.Text = message)));
            }
            catch (Exception error)
            {
                ResultMark.Text = "\uE7BA";
                ResultMark.Foreground = (Brush)FindResource("Gold");
                ResultTitle.Text = "Setup needs your attention";
                ResultText.Text = error.Message;
                ResultHint.Text = "No certificate changes were requested. Resolve the issue, then try again.";
                ResultDetails.Visibility = Visibility.Collapsed;
                ShowPage(Page.Error);
                return;
            }

            string trust = state == TrustState.AlreadyTrusted
                ? "The existing certificate trust was left in place."
                : "Windows certificate trust was left unchanged.";
            if (requested)
            {
                ProgressTitle.Text = "Gracebound is installed";
                ProgressLabel.Text = "If Windows asks about trust, confirm only if the thumbprint matches the sender’s note.";
                await Dispatcher.InvokeAsync(() => { }, System.Windows.Threading.DispatcherPriority.Background);
                bool accepted;
                try { accepted = setup.RequestCurrentUserTrust(); }
                catch (Exception) { accepted = false; }
                trust = accepted
                    ? "The signing certificate is trusted for your account. Uninstalling the app will not remove this trust."
                    : "Setup did not confirm certificate trust. Gracebound is installed. Windows may still show a publisher warning.";
            }

            ResultMark.Text = "\uE930";
            ResultMark.Foreground = new SolidColorBrush(Color.FromRgb(143, 204, 165));
            ResultTitle.Text = repair ? "Gracebound is repaired" : "Gracebound is ready";
            ResultText.Text = "Open it from your desktop or Start menu. It will look for your own Steam save. Press F1 in the app for help.";
            ResultHint.Text = trust + "\n\nTo uninstall, find Gracebound in Windows Settings under Apps.";
            ResultDetails.Visibility = Visibility.Visible;
            ShowPage(Page.Success);
        }

        private void Cancel(object sender, RoutedEventArgs e)
        {
            if (page != Page.Working) Close();
        }

        protected override void OnClosing(CancelEventArgs e)
        {
            if (page == Page.Working) e.Cancel = true;
            base.OnClosing(e);
        }
    }
}
