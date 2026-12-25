# Code signing guide — free open-source signing with SignPath Foundation

This repository is set up to have **`GintokiTweaks.exe` code-signed for free by [SignPath Foundation](https://signpath.org)** — a program that provides OV-level code signing certificates to eligible open-source projects through [SignPath.io](https://about.signpath.io).

Everything on the repository side is already prepared:

| File | Purpose |
|---|---|
| `.github/workflows/build-sign-release.yml` | GitHub Actions workflow: builds the EXE on a GitHub-hosted Windows runner, submits it to SignPath, waits for the signed result, verifies the Authenticode signature, and publishes a GitHub Release on `v*` tags. |
| `.signpath/artifact-configuration.xml` | SignPath artifact configuration: restricts the product name/version metadata and signs `GintokiTweaks.exe` with SHA-256 Authenticode. |
| `README.md` → *Code signing policy* | The policy, team roles and privacy statement SignPath Foundation requires on the project home page. |

Until SignPath onboarding is finished (Step 3), the signing job is skipped automatically and the EXE in this repo stays unsigned — nothing breaks.

---

## How it works

```
push tag v1.1.0  ──►  build job (windows-latest)
                        checkout → Python 3.12 → pip install pillow pyinstaller
                        → reads ProductVersion from build/version_info.txt (must equal the tag)
                        → python build/build_exe.py → dist/GintokiTweaks.exe
                        → actions/upload-artifact (gintoki-tweaks-unsigned)
                              │
                              ▼
                      sign job (windows-latest, only if SIGNPATH_ORGANIZATION_ID is set)
                        signpath/github-action-submit-signing-request (+ version parameter)
                        → builds/signs via SignPath trusted build on GitHub-hosted runner
                        → you approve the request in SignPath (release policy)
                        → downloads signed EXE → signature present for test, Valid for release
                        → actions/upload-artifact (gintoki-tweaks-signed)
                              │
                              ▼
                      release job (ubuntu-latest, tag pushes only)
                        downloads signed EXE → SHA256SUMS.txt → gh release create
```

- The version is **never typed in by hand**: the workflow reads `ProductVersion` from `build/version_info.txt`, sends it to SignPath as the `version` parameter and — on tag builds — fails before building if the tag (without the leading `v`) does not match.

- SignPath verifies that the binary was built by this exact GitHub Actions workflow from this repository (`Trusted Build System: GitHub.com`) and requires **manual approval of every release**.
- If the `sign` job is **skipped** (SignPath not configured yet), the release job publishes the unsigned EXE instead.
- If signing **fails**, the release job does not run, so a broken signature never ships.

---

## Step 1 — Publish the repository

1. Upload the contents of this folder (`github-upload`) to a **public** GitHub repository, e.g. `GintokiTweaks`.
   - Include the hidden folders **`.github/`** and **`.signpath/`** (in File Explorer enable *View → Show → Hidden items* before selecting everything; when uploading through the GitHub website, drag the folders themselves).
   - Make sure `LICENSE` (MIT), `README.md`, `docs/SIGNING.md`, the source code, the build scripts and the existing `GintokiTweaks.exe` are all there — SignPath reviews the actual repository.
2. Confirm the repo opens publicly (check in a private/incognito window) and that the **Actions** tab is enabled.
3. Enable two-factor authentication on your GitHub account (required by SignPath Foundation for all team members).

---

## Step 2 — Apply to SignPath Foundation

1. Go to **<https://signpath.org/apply>** and submit the application with your public repository URL (e.g. `https://github.com/<your-username>/GintokiTweaks`).
2. Describe the project briefly: *Gintoki Tweaks — a local Windows 10/11 optimization suite (198 reversible tweaks + CleanPC), MIT licensed, Python standard library + PyInstaller, no telemetry, no network downloads.*
3. Wait for the review email. SignPath Foundation is selective and reviews each project manually — approval can take several days. They check:
   - OSI-approved license (MIT ✅) with no commercial dual licensing
   - no proprietary components — everything in this repo is MIT; PyInstaller/Pillow are only used at build time
   - released, documented, actively maintained project (README + working EXE + source ✅)
   - no malware / hacking tools, changes to the system are announced to the user, uninstall/reset instructions exist (README ✅)
   - you control the repository and the release process

> **Who is the publisher?** The certificate is issued to **SignPath Foundation**, so a signed EXE shows *SignPath Foundation* as the verified publisher (not "Atyansh"). SignPath Foundation also approves every release manually. This is normal and is how the free OSS program works. If you later want your own name on the certificate, see [Alternative: your own certificate](#alternative-your-own-certificate).

---

## Step 3 — Configure SignPath (after approval)

SignPath onboarding creates an **organization**, a **project** and **signing policies** for you. Then:

1. **Sign in** at <https://app.signpath.io> and open your organization's **Settings** to copy the **Organization ID** (a GUID).
2. **Install the SignPath GitHub App**: <https://github.com/apps/signpath> → *Configure* → grant access to your `GintokiTweaks` repository. (Required by SignPath's GitHub connector / audit log evaluation.)
3. **Link the trusted build system**: in SignPath, add the predefined *GitHub.com* trusted build system to the organization and link it to the project.
4. **Check the slugs** — the workflow uses these defaults:

   | Thing | Default slug | Where to change it if different |
   |---|---|---|
   | Project slug | `gintoki-tweaks` | `SIGNPATH_PROJECT_SLUG` in `.github/workflows/build-sign-release.yml` |
   | Artifact configuration slug | `gintoki-tweaks-exe` | repository variable `SIGNPATH_ARTIFACT_CONFIG`, or `SIGNPATH_ARTIFACT_CONFIG` in the workflow |
   | Test signing policy | `test-signing` | `SIGNPATH_POLICY_TEST` in the workflow |
   | Release signing policy | `release-signing` | `SIGNPATH_POLICY_RELEASE` in the workflow |

5. **Create the artifact configuration** in SignPath with slug `gintoki-tweaks-exe` and paste the contents of `.signpath/artifact-configuration.xml`:
   - Root: `<zip-file>` (GitHub's `upload-artifact` stores the EXE inside a ZIP).
   - `<pe-file path="GintokiTweaks.exe" product-name="Gintoki Tweaks" product-version="${version}">` with `<authenticode-sign hash-algorithm="sha256" ... />`.
   - It declares a required `version` parameter. The workflow reads `ProductVersion` from `build/version_info.txt` (currently `1.1.0`) and sends it automatically on every run, so the parameter always matches the built EXE. SignPath Foundation requires product name/version metadata restrictions — if they do not match, the signing request is rejected.
6. **Signing policies** — make sure `release-signing` requires an **approver** (you) and `test-signing` is available for trial runs. Keep MFA enabled on your SignPath account.
7. **Create an API token**: SignPath → your user menu → **API tokens** → create a token with permission to submit signing requests for the project/policies. Copy it once — it is shown only one time.

---

## Step 4 — Add the GitHub secrets and variables

In the GitHub repository: **Settings → Secrets and variables → Actions**.

| Type | Name | Value |
|---|---|---|
| Variable | `SIGNPATH_ORGANIZATION_ID` | Your SignPath Organization ID (GUID). **Setting this variable is what enables the `sign` job.** |
| Variable (optional) | `SIGNPATH_ARTIFACT_CONFIG` | Only if your artifact configuration slug is not `gintoki-tweaks-exe`. |
| Secret | `SIGNPATH_API_TOKEN` | The SignPath API token you created in Step 3. |

No GitHub token needs to be added — the workflow uses the built-in `GITHUB_TOKEN` (`actions: read`, `contents: read` in the sign job; `contents: write` in the release job).

Also check **Settings → Actions → General**: Actions must be allowed, and workflow permissions should be left at the default ("Read repository contents and packages permissions") — the workflow requests the extra permissions it needs per job.

---

## Step 5 — Test signing without publishing

1. Go to **Actions → Build, sign and release → Run workflow**.
2. Keep `policy = test`, then click **Run workflow**. (The version is read automatically from `build/version_info.txt` — currently `1.1.0`.)
3. The **build** job compiles the EXE (~1–2 minutes).
4. The **sign** job submits the signing request to the `test-signing` policy. If your policy requires approval, open the SignPath portal → **Signing requests** → approve it (the action waits up to 30 minutes).
5. When the run finishes, open it and download the **`gintoki-tweaks-signed`** artifact (a ZIP containing the signed `GintokiTweaks.exe`) and verify it locally:

```powershell
Expand-Archive .\gintoki-tweaks-signed.zip -DestinationPath .\signed
Get-AuthenticodeSignature .\signed\GintokiTweaks.exe | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
```

Expected for `test-signing`: a **signer certificate** is present, but the status is often **`UnknownError` / `NotTrusted`** on a machine that does not trust SignPath's test certificate (test policies typically use a self-signed test certificate). That is fine for a trial run — the workflow only requires the signature to be present in test mode. If `Status` is `NotSigned`, the EXE was not signed (wrong artifact or the sign job failed).

Expected for `release-signing` (Step 6 or `policy = release`): `Status : Valid` on a clean machine, with a signer certificate whose subject is **SignPath Foundation**. The workflow enforces this — a release run fails if the signature is not `Valid`.

> The first run may take longer while PyInstaller builds the EXE. If the sign job is skipped, `SIGNPATH_ORGANIZATION_ID` is missing or misspelled (Step 4).
>
> **Don't push a `v*` tag before Step 5 passes** if you want the first release signed: until SignPath is configured, a tag push still creates a release, but with the unsigned EXE (by design, so the workflow is usable before onboarding).

---

## Step 6 — Publish a signed release

1. **Bump the version** whenever you release a new version (for 1.1.0 it is already correct):
   - `build/version_info.txt`: update `filevers` / `prodvers` (e.g. `(1, 2, 0, 0)`), `FileVersion` (e.g. `'1.2.0.0'`) and `ProductVersion` (e.g. `'1.2.0'`).
   - `gintoki/backend/cleaner.py`: `"app_version": "1.1.0"` in `system_info()`.
   - Commit the bump, then tag with the **same version** as `ProductVersion`, prefixed with `v` (e.g. `v1.2.0`). The workflow stops with a clear error if the tag and `ProductVersion` differ.
2. **Tag and push** the release:

```bash
git tag v1.1.0
git push origin v1.1.0
```

3. The workflow starts automatically, reads the version from `build/version_info.txt`, uses the **`release-signing`** policy and waits for your approval in SignPath (the *Approver* role — manual approval is mandatory for every release).
4. After signing and verification pass, a **GitHub Release** is created for the tag with:
   - `GintokiTweaks.exe` — signed with the SignPath Foundation certificate (SHA-256 Authenticode)
   - `SHA256SUMS.txt` — SHA-256 of the signed file
5. Download it from the Releases page and verify:

```powershell
Get-AuthenticodeSignature .\GintokiTweaks.exe | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
Get-FileHash .\GintokiTweaks.exe -Algorithm SHA256
```

You can also run the workflow manually with `policy = release` to get a signed artifact without creating a release.

**SmartScreen note:** the SignPath Foundation certificate is OV-level. Signed files immediately show a verified publisher (*SignPath Foundation*) and no longer trigger "Unknown publisher", but SmartScreen reputation is built per file/download and can still show *"Windows protected your PC"* until enough downloads accumulate — click *More info → Run anyway* if you trust the release.

---

## Rules for staying eligible

- **Every release needs manual approval** in SignPath — do not automate or bypass the approver.
- **Only sign what this repository builds.** The signed EXE must come from the GitHub Actions workflow — don't attach locally built, unrelated or third-party binaries to a Release. (The unsigned `GintokiTweaks.exe` committed for direct download is the same app built locally from this source; it is not the signed release artifact.)
- **Keep the workflow trustworthy.** Changes to `.github/workflows/` and `build/` are part of the trusted build — review them carefully (and use pull requests/reviews if contributors join).
- **Use GitHub-hosted runners only** (`windows-latest`). SignPath Foundation rejects signing requests built on self-hosted runners.
- **MFA** on both GitHub and SignPath accounts.
- **Keep the README's *Code signing policy* section** up to date (roles, privacy statement, SignPath links).
- If you change the EXE name, product name or version format, update `.signpath/artifact-configuration.xml` to match.

---

## Alternative: your own certificate

If your SignPath application is declined, or you prefer your own name as publisher:

- **Certum open-source code signing** — free/discounted code signing certificate for open-source developers (application + identity verification); sign locally on Windows.
- **Commercial OV / EV certificate** (Certum, Sectigo, SSL.com, DigiCert, GlobalSign) — OV builds reputation over time; EV gets SmartScreen trust quickly. Typically comes with a hardware token or cloud signing service.
- **Azure Trusted Signing** — subscription-based Microsoft signing service (eligibility rules apply).

With a `.pfx`/`.p12` certificate and Windows SDK `signtool.exe`:

```powershell
signtool sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /f gintoki.pfx /p "<password>" GintokiTweaks.exe
signtool verify /pa /v GintokiTweaks.exe
```

(Hardware-token or cloud certificates use their own provider/dlib flag instead of `/f`.) Update the README's *Code signing policy* section accordingly.

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `sign` job is skipped | Repository variable `SIGNPATH_ORGANIZATION_ID` is not set (Step 4). |
| `sign` job fails immediately with 401/403 | `SIGNPATH_API_TOKEN` is wrong/expired or lacks submitter permission for the project/policy. |
| SignPath error about artifact configuration / slug | Artifact configuration slug does not match `gintoki-tweaks-exe` — create it with that slug or set `SIGNPATH_ARTIFACT_CONFIG`. |
| Build stops with “Tag v… does not match ProductVersion” | You tagged a version that differs from `ProductVersion` in `build/version_info.txt`. Bump the version resource (Step 6), commit, delete the wrong tag and tag again. |
| SignPath rejects with a metadata restriction error | The product name/version in the EXE does not match `.signpath/artifact-configuration.xml`. The workflow always sends `ProductVersion` from `build/version_info.txt`; check that the artifact configuration uses `product-name="Gintoki Tweaks"` and `product-version="${version}"` and that `build/version_info.txt` is committed. |
| Signing request stays "Waiting for approval" | Release policy needs manual approval — open SignPath → Signing requests → approve. The workflow times out after 30 minutes. |
| Release was not created after a tag push | The `build` or `sign` job failed (fix it first), the tag does not start with `v`, or the workflow file is missing from the default branch. |
| Test run shows `UnknownError` / `NotTrusted` from `Get-AuthenticodeSignature`, but the signer certificate is present | Expected for a `test-signing` test certificate that your PC doesn't trust. The workflow accepts any present signature for test runs; `release-signing` must verify as `Valid`. |
| `Get-AuthenticodeSignature` says `NotSigned` | You downloaded the unsigned artifact (`gintoki-tweaks-unsigned`) or the copy committed to the repo instead of the `gintoki-tweaks-signed` artifact / Release download. |
