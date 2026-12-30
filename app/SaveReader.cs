using System.Buffers.Binary;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace Gracebound;

public record Item(string Kind, int Id, int Qty, int BagIndex, bool Stored, bool KeyItem,
    string? Slot, int Ash, uint Sequence);

public record Character(string Key, int Slot, string Name, int Origin, int Level, int[] Stats,
    uint Runes, uint Earned, long Seconds, int[] Vitals, int Slots, int Memories,
    int Crimson, int Cerulean, int Blessing, int Spirit, int Place, int Version, int[] Hands,
    List<Item> Items, int[] Spells, int[] Quick, int[] Pouch, int[] Tears, int Rune, bool RuneActive);

public record Snapshot(string Source, DateTime Saved, List<Character> Characters, int Version,
    List<string> Warnings);

/// <summary>Read-only Windows BND4 reader. Never opens a save for writing.</summary>
public static class SaveReader
{
    public const int Size = 0x1BA03D0;
    private const int Global = 0x19003A0;
    private static readonly string?[] Slots = ["L1","R1","L2","R2","L3","R3","Arrow 1","Bolt 1","Arrow 2","Bolt 2",
        null,null,"Head","Chest","Arms","Legs",null,"Talisman 1","Talisman 2","Talisman 3","Talisman 4",null];

    public static byte[] ReadStable(string path)
    {
        var before = File.GetLastWriteTimeUtc(path);
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read,
            FileShare.ReadWrite | FileShare.Delete, 64 * 1024, FileOptions.SequentialScan);
        Check(stream.Length == Size, "Expected a complete 28,967,888-byte PC save.");
        byte[] data = GC.AllocateUninitializedArray<byte>(Size);
        stream.ReadExactly(data);
        Check(before == File.GetLastWriteTimeUtc(path) && stream.Length == Size,
            "The game is updating the save. Waiting for a complete write.");
        return data;
    }

    private static void Check(bool ok, string message)
    {
        if (!ok) throw new InvalidDataException(message);
    }
    private static int I(byte[] b, int offset) => BinaryPrimitives.ReadInt32LittleEndian(b.AsSpan(offset, 4));
    private static uint U(byte[] b, int offset) => unchecked((uint)I(b, offset));
    private static string Name(byte[] b, int offset) => Encoding.Unicode.GetString(b, offset, 32).Split('\0')[0];
    private static int[] Words(byte[] b, int offset, int count, int step = 4)
        => Enumerable.Range(0, count).Select(i => I(b, offset + i * step)).ToArray();
    private static void Verify(byte[] data, int start, int length, string block)
    {
        var hash = MD5.HashData(data.AsSpan(start + 16, length));
        Check(hash.AsSpan().SequenceEqual(data.AsSpan(start, 16)), $"{block} checksum mismatch. Waiting for a complete save.");
    }

    public static Snapshot Parse(byte[] data, string path, DateTime saved, bool verifyAll = false)
    {
        Check(data.Length == Size && data.AsSpan(0, 4).SequenceEqual("BND4"u8) && I(data, 12) == 12,
            "This is not a supported Elden Ring PC save.");
        Verify(data, Global, 0x60000, "Profile");
        if (verifyAll) Verify(data, 0x19603B0, 0x240010, "Regulation");
        var source = Convert.ToHexString(SHA256.HashData(data.AsSpan(Global + 20, 8)))[..12];
        var chars = new List<Character>();
        var warnings = new List<string>();
        const int flags = Global + 0x1964;
        for (int i = 0; i < 10; i++)
        {
            var start = 0x300 + i * 0x280010;
            bool active = data[flags + i] == 1;
            Check(data[flags + i] <= 1, "Invalid profile flags.");
            if (active || verifyAll) Verify(data, start, 0x280000, $"Slot {i + 1}");
            if (!active) continue;
            Check(I(data, start + 16) > 0, $"Slot {i + 1} is incomplete.");
            int profile = flags + 10 + i * 0x24C;
            try
            {
                var ch = ReadSlot(data, start + 16, profile, i + 1, source);
                Check(ch.Name == Name(data, profile) && ch.Level == I(data, profile + 34),
                    "Profile and character records are out of sync.");
                chars.Add(ch);
            }
            catch (InvalidDataException ex)
            {
                warnings.Add($"Slot {i + 1}: {ex.Message}");
            }
        }
        Check(chars.Count > 0, warnings.FirstOrDefault() ?? "This save has no active characters.");
        return new Snapshot(Path.GetFileName(path), saved, chars, I(data, Global + 16), warnings);
    }

    public static Snapshot SeparateCopy(Snapshot save, string path)
    {
        var normalized = Path.GetFullPath(path).ToUpperInvariant();
        var fingerprint = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalized)))[..16];
        return save with
        {
            Characters = save.Characters.Select(c => c with { Key = c.Key + "-copy-" + fingerprint }).ToList()
        };
    }

    private record Instance(int Id, uint Ash);
    private static Character ReadSlot(byte[] b, int start, int profile, int slot, string source)
    {
        int version = I(b, start);
        // Before v82 the 16-byte random header was absent. The first two
        // entries can be live gems, even when later stat offsets look correct.
        int p = start + (version <= 81 ? 16 : 32);
        var instances = new Dictionary<uint, Instance>();
        for (int i = 0; i < 5120; i++)
        {
            uint h = U(b, p);
            int kind = (int)(h >> 28);
            Check(h == 0 || kind is 8 or 9 or 12, "Unknown equipment record.");
            if (h != 0) instances[h] = new Instance(I(b, p + 4) & 0x0FFFFFFF, kind == 8 ? U(b, p + 16) : 0);
            p += kind switch { 8 => 21, 9 => 16, _ => 8 };
        }
        var stats = Words(b, p + 0x34, 8);
        int level = I(b, p + 0x60);
        Check(stats.All(x => x is > 0 and <= 99) && level is >= 1 and <= 713, "Invalid level or attributes.");
        int gear = p + 0x1B0 + 0xD0;
        var hands = Words(b, gear + 0x58, 3);
        var equipped = new Dictionary<uint, string>();
        for (int k = 0; k < 22; k++)
        {
            uint handle = U(b, gear + 0xCC + 4 * k);
            if (handle != 0 && Slots[k] is string label) equipped[handle] = label;
        }
        int pos = gear + 0x124;
        var items = new List<Item>();
        void ReadBag(int capacity, bool chest, bool key)
        {
            int count = I(b, pos);
            Check(count >= 0 && count <= capacity, "Invalid inventory count.");
            pos += 4;
            for (int k = 0; k < capacity; k++, pos += 12)
            {
                uint handle = U(b, pos);
                int qty = I(b, pos + 4);
                if (handle == 0 || qty <= 0) continue;
                int category = (int)(handle >> 28);
                string kind = category switch { 8 => "w", 9 => "a", 10 => "t", 11 => "g", 12 => "x", _ => "?" };
                int id = (int)(handle & 0xFFFFFFF), ash = 0;
                if (category is 8 or 9 or 12)
                {
                    if (instances.TryGetValue(handle, out var value))
                    {
                        id = value.Id;
                        if (value.Ash != 0 && instances.TryGetValue(value.Ash, out var gem)) ash = gem.Id;
                    }
                    else kind = "?";
                }
                // Empty hand placeholders and unresolved zero-ID gem links aren't possessions.
                if ((kind == "w" && id is 100000 or 110000) || id == 0 ||
                    (kind == "a" && id is 10000 or 10100 or 10200 or 10300)) continue;
                string? wear = null;
                if (!chest) equipped.Remove(handle, out wear);
                items.Add(new Item(kind, id, qty, k, chest, key, wear, ash, U(b, pos + 8)));
            }
        }
        ReadBag(0xA80, false, false);
        ReadBag(0x180, false, true);
        pos += 8;
        int[] spells = Words(b, pos, 14, 8).Where(x => x > 0).Select(x => x & 0xFFFFFFF).ToArray();
        pos += 0x74;
        int rune = I(b, pos + 0x84) & 0xFFFFFFF;
        pos += 0x8C + 0x18;
        int projectiles = I(b, pos);
        Check(projectiles is >= 0 and <= 10000, "Unexpected auto-refill table.");
        pos += 4 + 8 * projectiles;
        int[] Goods(int at, int n) => Words(b, at, n).Select(x => x <= 0 ? 0 : x & 0xFFFFFFF).ToArray();
        var quick = Goods(pos + 0x58, 10);
        var pouch = Goods(pos + 0x80, 6);
        pos += 0x9C;
        var tears = Goods(pos, 2);
        pos += 12;
        Check(b.AsSpan(pos + 4, 4).SequenceEqual("FACE"u8), "Unrecognized storage layout.");
        pos += 0x12F;
        ReadBag(0x780, true, false);
        ReadBag(0x80, true, true);
        var key = $"{source}-{slot}-{U(b, p + 0xE4)}-{b[p + 0xB7]}";
        return new Character(key, slot, Name(b, p + 0x94), b[p + 0xB7], level, stats,
            U(b, p + 0x64), U(b, p + 0x68), U(b, profile + 38),
            [I(b, p + 8), I(b, p + 12), I(b, p + 20), I(b, p + 24), I(b, p + 36), I(b, p + 40)],
            Math.Clamp(b[p + 0xBE] + 1, 1, 4), Math.Clamp(b[p + 0xBD] + 2, 2, 10),
            b[p + 0xF9], b[p + 0xFA], b[p + 0xF4], b[p + 0xF5], I(b, profile + 0x32), version, hands,
            items, spells, quick, pouch, tears, rune, b[p + 0xF7] == 1);
    }
}


