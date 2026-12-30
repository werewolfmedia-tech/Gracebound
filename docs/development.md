# Building and testing Gracebound

Use the project root in Windows PowerShell. The app is WPF for Windows x64 with an embedded WebView2 interface. The release here was built with .NET SDK 10.0.116. The only explicit NuGet package is the Microsoft WebView2 SDK. Local UI files and the catalog are embedded at build time.

## Compile and publish

```powershell
dotnet restore app --source https://api.nuget.org/v3/index.json
dotnet build app --no-restore -c Release
dotnet publish app --no-restore -c Release -o .work/published
Copy-Item -LiteralPath .work/published/Gracebound.exe -Destination .\Gracebound.exe -Force
& .\tools\package.ps1
```

The portable archive uses an explicit list of allowed files and verifies the archived binary. XML API reference files in the publish directory are optional developer resources. Recreate the multi-resolution icon with `& .\tools\icon.ps1` before publishing if the icon design changes.

## Single-file release for sharing

After restoring the app, build and verify the share folder with PowerShell.

```powershell
dotnet publish app -c Release --no-restore -o .work/friend-build
& .\tools\share.ps1
```

The script copies the standalone binary into `Share`, produces an optional ZIP containing that same executable and `START-HERE.txt`, and checks each file against its source before writing the SHA-256 manifest. The Release build embeds an explicit list of app assets and license notices. Its guide and credits are accessible from the help icon and **F1**.

To exercise the empty-profile experience, run the hidden self-test from below with `--self-test --empty-profile`. This uses `.work/empty-test`, checks that the save chooser and all eight notices are present, and writes `welcome.png` and `result.txt`. Use a clean working directory without any of the project files for a standalone check. The usual `--self-test` separately checks local save discovery.

## Self-signed friends release

The sender keeps a dedicated, non-exportable RSA-3072 signing key in Windows `Cert:\CurrentUser\My`. Its subject is `CN=Gracebound Friends (self-signed)`. The certificate expires on 30 December 2028 UTC. The public `Share\Signed\Gracebound-Friends.cer` cannot sign software. Replacing the PC or losing the original Windows profile can require a new signing identity. Verify any replacement fingerprint with recipients separately.

The signed 1.0.1 payload is a copy of the earlier shared executable, signed with SHA-256 and an RFC 3161 timestamp. The original binary and its checksums remain intact.

For a future version, build, test and inspect the unsigned executable before signing it. Use the Windows SDK's [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) against a separate copy named `Share\Signed\Gracebound-<version>-Windows-x64-signed.exe`. Select the current user's Personal store. The `/sha1` option identifies the signing certificate using the Windows thumbprint. The file and timestamp digest algorithms use SHA-256. The example below assumes SignTool is on PATH and `$signedCopy` points to the verified copy.

```powershell
signtool.exe sign /s My /sha1 3F6A355022A7D48B5BEDFEC951C36CCDB08EEFFF /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /d "Gracebound - Elden Ring build companion" $signedCopy
```

In PowerShell 7.4 or later, use `& .\tools\package-signed.ps1 -Version '1.0.1'` with the correct version. The script expects a signed file. It uses a process-local custom trust store with the pinned public certificate. It verifies the CMS signature, timestamp binding and the PE digest for the x64 application host, then checks the four files in the ZIP. Repackaging can change the ZIP hash. Always send the matching verification note separately.

The packaging check leaves the Windows trust stores unchanged. If the self-signed certificate has not been installed as trusted, the Windows verification result can report an untrusted root. Check the timestamp issuer and trust chain separately using `signtool.exe verify /pa /all /tw /v $signedCopy`. Microsoft documents the [scope of root-store changes](https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/inspect-certificates-manage-certificate-stores) and [SmartScreen reputation for self-signed programs](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation). DigiCert documents the [timestamp service](https://knowledge.digicert.com/general-information/rfc3161-compliant-time-stamp-authority-server).

## One-file Windows installer

The [installer](../installer/Setup.csproj) uses WPF on .NET Framework 4.8. Build on x64 Windows with that targeting pack, the .NET SDK, PowerShell 7.4 or later and the Windows SDK's SignTool. The application carries its own .NET desktop runtime. The app still uses the installed WebView2 Evergreen Runtime. Start with the verified, signed 1.0.1 app and public certificate in `Share\Signed`. Use a clean staging folder.

The MSI installs and removes the per-user app and two shortcuts using standard Windows Installer actions. The outer setup offers optional certificate trust. It checks the embedded package and installed app before requesting trust, then compares both signers against the embedded public certificate. A refusal keeps the installation in place. No certificate is installed during the build.

Run each step separately from the project root. Only the key owner should sign the inspected build outputs. The first signature is part of the embedded MSI, so complete it before building the outer executable. Rebuilding either file invalidates its previous signature.

```powershell
dotnet tool install wix --version 5.0.2 --tool-path .work\wix --allow-roll-forward --source https://api.nuget.org/v3/index.json
& .\tools\build-setup.ps1 -Phase Package
signtool.exe sign /s My /sha1 3F6A355022A7D48B5BEDFEC951C36CCDB08EEFFF /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /d "Gracebound Installer 1.0.1" .work\setup\Gracebound.msi
& .\tools\build-setup.ps1 -Phase Bundle
signtool.exe sign /s My /sha1 3F6A355022A7D48B5BEDFEC951C36CCDB08EEFFF /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /d "Gracebound Setup 1.0.1 - Windows x64" .work\setup-build\Gracebound-Setup.exe
& .\tools\package-signed.ps1 -Version '1.0.1' -Installer
& .\tools\test-setup-release.ps1
```

The packaging step checks the signed PE image, certificate, timestamp, entry point and embedded files. The last test loads the published welcome screen in memory and checks the verification note, trust default, location and primary button without installing the application. Distribute the one EXE under `Share\Installer`. Send the matching `Share\Gracebound-Setup-1.0.1-SEND-SEPARATELY.txt` through a separate trusted channel.

For a new release, update the version, product code and signed application hash in the project, MSI, runtime checks, scripts and tests. Retain the MSI upgrade code for the Gracebound product family. Keep the public certificate and its fingerprints synchronized if the signing key changes. Never share a private key.

### Installer tests

After the bundle step, build the separate QA entry point and run it from the project directory. It uses the real package and public certificate for read-only validation. Fake install and trust services cover the UI paths, including refusal, policy errors and repair. Screenshots and a report go into `.work\setup-tests`.

```powershell
dotnet build installer\Setup.csproj --no-restore -c Release -p:SetupTests=true -o .work\setup-test-build
$test = Start-Process -FilePath (Resolve-Path .work\setup-test-build\Gracebound-Setup-Tests.exe).Path -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -Wait -PassThru
if ($test.ExitCode -ne 0) { throw 'Setup UI tests failed' }
Get-Content -LiteralPath .work\setup-tests\report.txt
```

For the optional Windows Installer integration test, run `& .\tools\setup-fixture.ps1`. Inspect `.work\setup\fixture.wxs` and the generated MSI to confirm all product identities, destinations, shortcuts and registration keys are isolated. In 64-bit Windows PowerShell, run `& .\tools\test-installer.ps1 -ExpectedSha256 <inspected-fixture-hash>` with the actual hash. This temporarily registers a per-user test product, checks the installed app, launches copies of both shortcuts with an empty profile, restores a removed test shortcut using Repair, and uninstalls the test product. It does not import a certificate.

## Tests without a save

```powershell
dotnet run -c Release --project tests
node tests/engine.mjs
```

The C# tests generate artificial data in memory and use an isolated temporary directory for backup tests. Nothing is opened in the Steam folder in this mode. The Node tests cover every class and preset pairing, item requirements, route totals, upgrades, roll thresholds, history retention and talisman metadata. Node 24 was used.

The interface test uses Playwright with a headless Chromium browser. It intercepts resources locally and supplies a simulated Windows bridge. Its default example in `tests/sample.cjs` is fictional.

```powershell
npm install --prefix .work/browser --no-audit --no-fund playwright
& .\.work\browser\node_modules\.bin\playwright.cmd install chromium
$env:NODE_PATH = (Resolve-Path .work/browser/node_modules).Path
node tests/screens.cjs
```

Use `--fast` to suppress screenshots. The checks cover navigation, window sizes, character selection, filtering, all four priorities, inventory reordering, simulator controls, the custom goal editor, restart persistence, spoiler controls, gear levels, journal changes and recovery after a read error.

## Optional private integration checks

```powershell
dotnet run -c Release --project tests -- --live
dotnet run -c Release --project tests -- --fixture
node tests/engine.mjs --fixture
node tests/screens.cjs --fixture
```

The first two commands read the latest Steam save with read-only file sharing. `--fixture` creates a private local snapshot in `.work/fixture.json` using substituted character names and keys. It still contains gameplay information. The optional browser integration scenario expects the items and slots used by `tests/screens.cjs`. Use the standard synthetic test for repeatable results.

To verify the actual Windows host and single-file bundle with a valid Steam save, use the commands below. They run with an isolated WebView profile and journal under `.work/native-test`. The application exits automatically and leaves a screenshot and report. The screenshot and test journal may contain real character data. Adding `--watch-test` waits for a subsequent save change for up to four minutes.

```powershell
$test = Start-Process -FilePath (Resolve-Path .\Gracebound.exe).Path -WorkingDirectory (Get-Location).Path -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
$test.ExitCode
Get-Content .work/native-test/result.txt
```

Never distribute the `.work` folder. It contains development caches and may contain test data. Normal player settings go to `%LOCALAPPDATA%\Gracebound`.

## Optional data rebuild and reference comparison

The release already embeds a complete offline catalog. Python is needed only for rebuilding the data. Use Python 3.11 or newer with ordinary HTTPS access to GitHub's raw file service.

```powershell
python tools/build_catalog.py
node tests/compare.mjs
```

The Python script fetches missing reference inputs pinned in `tools/sources.json`, checks each digest and creates `app/ui/catalog.json`. The optional Node comparison loads the reference calculator from that cache. Republish after any catalog or UI change.

## Structure

- `app/SaveReader.cs` contains the independent, read-only save parser.
- `app/Program.cs` manages the desktop window, polling, file picker, embedded origin and journal persistence. `app/BackupStore.cs` handles validated backup copies and rotation.
- `app/ui/model.mjs` implements inventory hydration, curves, attack channels, leveling and stone budgets. `optimizer.mjs` ranks eligible kits and searches armor combinations by weight.
- `app/ui/builds.mjs` holds preset goals and hints. `talismans.mjs` contains effect descriptions. `main.mjs` handles actions and bridge messages. `views.mjs` renders the interface.
- [Data sources](sources.md) and [artwork prompts](artwork.md) provide provenance.
