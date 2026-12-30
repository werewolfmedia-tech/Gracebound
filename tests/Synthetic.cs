using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Gracebound;

internal static class Synthetic
{
    // Purpose-built empty inventory with a made-up Wretch and nine unused slots.
    // Contains no game or player data. Only the fields consumed by the reader are set.
    private static byte[] MakeData()
    {
        byte[] data = new byte[SaveReader.Size];
        void Number(int offset, int n) => BinaryPrimitives.WriteInt32LittleEndian(data.AsSpan(offset, 4), n);
        void Seal(int offset, int length) => MD5.HashData(data.AsSpan(offset + 16, length), data.AsSpan(offset, 16));
        void Label(int offset) => Encoding.Unicode.GetBytes("Parser test").CopyTo(data, offset);
        "BND4"u8.CopyTo(data);
        Number(12, 12);
        const int global = 0x19003A0;
        const int status = global + 0x1964;
        data[status] = 1;
        Number(global + 16, 262);
        Label(status + 10);
        Number(status + 10 + 34, 1);
        Number(0x310, 262);
        int player = 0x310 + 32 + 5120 * 8;
        for (int j = 0; j < 8; j++) Number(player + 0x34 + 4 * j, 10);
        Number(player + 0x60, 1);
        data[player + 0xB7] = 9;
        Label(player + 0x94);
        int bag = player + 0x1B0 + 0xD0 + 0x124;
        int magic = bag + 8 + 12 * (0xA80 + 0x180) + 8;
        int face = magic + 0x74 + 0x8C + 0x18 + 4 + 0x9C + 12;
        "FACE"u8.CopyTo(data.AsSpan(face + 4));
        for (int i = 0; i < 10; i++) Seal(0x300 + i * 0x280010, 0x280000);
        Seal(global, 0x60000);
        Seal(0x19603B0, 0x240010);
        return data;
    }

    public static void Verify()
    {
        var data = MakeData();
        var folder = Directory.CreateTempSubdirectory("Gracebound-backup-test-");
        try
        {
            var path = Path.Combine(folder.FullName, "synthetic.sl2");
            var now = DateTime.UtcNow;
            var snapshot = SaveReader.Parse(data, path, now, true);
            if (snapshot.Characters.Single().Name != "Parser test") throw new Exception("Missing synthetic character");
            var copy = SaveReader.SeparateCopy(snapshot, path);
            if (copy.Characters[0].Key == snapshot.Characters[0].Key ||
                copy.Characters[0].Key != SaveReader.SeparateCopy(snapshot, path.ToUpperInvariant()).Characters[0].Key)
                throw new Exception("Backup journal identity mismatch");
            var store = new BackupStore(folder.FullName, TimeProvider.System);
            for (int i = 1; i <= 5; i++)
            {
                var old = Path.Combine(folder.FullName, $"Auto-2020010{i}-000000-000.sl2");
                File.WriteAllBytes(old, []);
                File.SetCreationTimeUtc(old, now.AddDays(i - 10));
            }
            var foreign = Path.Combine(folder.FullName, "Auto-unrelated.sl2");
            File.WriteAllBytes(foreign, []);
            // A broken regulation block must prevent rotation even if the profile is valid.
            data[^1] ^= 1;
            bool rejected = false;
            try { store.Save(data, path, now, false); }
            catch (InvalidDataException) { rejected = true; }
            data[^1] ^= 1;
            if (!rejected || folder.GetFiles().Length != 6) throw new Exception("Invalid backup accepted");
            store.Save(data, path, now, false);
            var newest = folder.GetFiles("Auto-*.sl2").Single(f => f.Length == SaveReader.Size);
            if (!SaveReader.ReadStable(newest.FullName).SequenceEqual(data)) throw new Exception("Backup bytes differ");
            if (folder.GetFiles().Length != 6 || !File.Exists(foreign) ||
                File.Exists(Path.Combine(folder.FullName, "Auto-20200101-000000-000.sl2")))
                throw new Exception("Incorrect automatic rotation");
            store.Save(data, path, now, false);
            if (folder.GetFiles().Length != 6 || folder.GetFiles().Count(f => f.Length > 0) != 1)
                throw new Exception("30-minute cooldown failed");
            store.Save(data, path, now, true);
            if (folder.GetFiles("Manual-*.sl2").Single().Length != SaveReader.Size ||
                folder.GetFiles().Length != 7) throw new Exception("Incorrect manual backup");
        }
        finally
        {
            foreach (var file in folder.GetFiles()) file.Delete();
            folder.Delete();
        }
        Console.WriteLine("PASS • synthetic profile, isolated journals, backup validation, rotation, cooldown and manual copies");
    }
}
