using Gracebound;
using System.Text.Json;
using System.Security.Cryptography;

static void Assert(bool condition, string why)
{
    if (!condition) throw new Exception(why);
}
static void Invalid(Action action)
{
    try { action(); } catch (InvalidDataException) { return; }
    throw new Exception("Accepted invalid data");
}
Synthetic.Verify();
if (!args.Contains("--live") && !args.Contains("--fixture")) return;
var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "EldenRing");
var path = Directory.GetFiles(root, "ER0000.sl2", SearchOption.AllDirectories).MaxBy(File.GetLastWriteTimeUtc)!;
var time = File.GetLastWriteTimeUtc(path);
var b = SaveReader.ReadStable(path);
var digest = SHA256.HashData(b);
Snapshot Read(byte[] bytes) => SaveReader.Parse(bytes, path, time, true);
var file = Read(b);
Assert(file.Warnings.Count == 0, string.Join(", ", file.Warnings));
Assert(file.Characters.DistinctBy(c => c.Key).Count() == file.Characters.Count, "Identity collision");
foreach (var c in file.Characters)
{
    var equipped = c.Items.Where(i => i.Slot != null).ToList();
    Assert(c.Items.All(i => i.Kind != "?"), "Unresolved instance in slot " + c.Slot);
    Assert(equipped.All(i => !i.Stored) && equipped.DistinctBy(x => x.Slot).Count() == equipped.Count, "Equipment mismatch");
    Console.WriteLine($"slot {c.Slot} v{c.Version} • L{c.Level} • {c.Items.Count} entries • {equipped.Count} equipped • {c.Items.Count(x => x.Stored)} stored • {c.Spells.Length} spells • {c.Items.Count(x => x.Kind == "?")} unmapped handles");
}
Invalid(() => Read(b[..100]));
b[0] = 0; Invalid(() => Read(b)); b[0] = (byte)'B';
b[0x1900400] ^= 1; Invalid(() => Read(b)); b[0x1900400] ^= 1;
b[0x310] ^= 1; Invalid(() => Read(b)); b[0x310] ^= 1;
if (time == File.GetLastWriteTimeUtc(path)) { var after = SaveReader.ReadStable(path); if (time == File.GetLastWriteTimeUtc(path)) Assert(digest.SequenceEqual(SHA256.HashData(after)), "Source changed without a game save"); }
else Console.WriteLine("Game saved during test. First valid snapshot retained.");
if (args.Contains("--fixture"))
{
    Directory.CreateDirectory(".work");
    var clean = file with { Characters = file.Characters.Select(x => x with { Key = $"sample-{x.Slot}", Name = $"Traveler {x.Slot}" }).ToList() };
    File.WriteAllText(".work/fixture.json", JsonSerializer.Serialize(clean, JsonSerializerOptions.Web));
}
Console.WriteLine("PASS • profiles, inventory, file integrity, rejected truncated and malformed data");

