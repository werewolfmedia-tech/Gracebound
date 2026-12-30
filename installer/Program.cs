using System;
using System.Threading;
using System.Windows;

namespace GraceboundSetup
{
    internal static class Program
    {
        [STAThread]
        private static int Main()
        {
            using (var session = new Mutex(true, @"Local\GraceboundInstaller", out bool first))
            {
                if (!first)
                {
                    MessageBox.Show("Gracebound Setup is already open.", "Gracebound Setup");
                    return 2;
                }
                try
                {
                    var app = new Application();
                    return app.Run(new MainWindow(new WindowsSetup()));
                }
                catch (Exception error)
                {
                    MessageBox.Show(error.Message, "Gracebound Setup", MessageBoxButton.OK, MessageBoxImage.Error);
                    return 1;
                }
            }
        }
    }
}
