using System.IO;
using System.Text.RegularExpressions;

namespace Gracebound;

// Only the app-owned auto backup pattern participates in rotation.
// A complete, validated replacement must exist before an old copy can retire.
internal sealed class BackupStore(string folderPath, TimeProvider clock)
{
    private static readonly Regex AutoName = new(@"^Auto-[0-9]{8}-[0-9]{6}-[0-9]{3}\.sl2$", RegexOptions.CultureInvariant);

    public string? Save(byte[] data, string file, DateTime stamp, bool requested)
    {
        Directory.CreateDirectory(folderPath);
        var folder = new DirectoryInfo(folderPath);
        var previous = folder.GetFiles("Auto-*.sl2").Where(f => AutoName.IsMatch(f.Name)).OrderByDescending(f => f.CreationTimeUtc).ToList();
        if (!requested && previous.Count > 0 && (clock.GetUtcNow().UtcDateTime - previous[0].CreationTimeUtc).TotalMinutes < 30) return null;
        var save = SaveReader.Parse(data, file, stamp, true);
        if (save.Warnings.Count > 0) throw new InvalidDataException("Not all slots could be validated.");
        string name = (requested ? "Manual" : "Auto") + "-" + clock.GetLocalNow().ToString("yyyyMMdd-HHmmss-fff") + ".sl2";
        string dest = Path.Combine(folderPath, name);
        using (var output = new FileStream(dest + ".new", FileMode.CreateNew, FileAccess.Write, FileShare.None))
        { output.Write(data); output.Flush(true); }
        File.Move(dest + ".new", dest);
        if (!requested)
        {
            foreach (var old in previous.Skip(4)) old.Delete();
        }
        return requested ? "Backup saved as " + name : null;
    }
}
