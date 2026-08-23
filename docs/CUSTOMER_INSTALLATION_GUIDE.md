# Sialkot Export Manager — Customer Installation Guide

This guide is for the end customer installing and running the software.
No technical background, Node.js, or internet connection is required to
use the application day-to-day — only for the one-time install.

## 1. System requirements
- Windows 10 or later, 64-bit
- 4 GB RAM minimum (8 GB recommended)
- 500 MB free disk space (more as your business data grows)
- No internet connection required to run the software — only needed if
  your IT provider delivers the installer via download

This software runs entirely on infrastructure you own or provide (your
own computer, server, or VPS) — there is no vendor-hosted service it
depends on. Third-party services (e.g. messaging APIs, cloud hosting,
email services) are separate from this license and are only included if
explicitly stated in your purchase agreement.

## 2. Installation
1. Run the installer provided by your software provider
   (`Sialkot Export Manager Setup.exe`).
2. Choose an installation directory (or accept the default).
3. A desktop shortcut is created automatically.
4. No separate database software, Node.js, or developer tools are
   required — everything needed is included in the installer.

## 3. First launch
On first launch you will see two setup screens, in order:
1. **License Activation** — described below.
2. **Company Setup** — enter your company name, address, and other
   details used on your documents (quotations, invoices, packing lists).

## 4. License activation
You will receive a license key from your software provider that looks
like:

```
SXM-LICENSE-V1.eyJjb21wYW55X25hbWUiO...(long string)...XyZ
```

Paste the **entire key** exactly as given into the License Key field and
click **Activate License**. Your company name is embedded in the key
itself — you do not need to type it separately. Activation works
completely offline; no internet connection is used or required.

After activation you'll see a confirmation showing your company name,
license type, and status. Click **Continue** to proceed to company setup.

**What a Lifetime License means**: indefinite use of the licensed
software version, for your company, on **one authorized installation**.
If you need to move the software to a different computer or server later
(for example, replacing your hardware), see "Moving to a new computer"
below — this is a normal, supported process, not something that
requires buying a new license in most cases.

## 5. Moving to a new computer (license transfer)

If you're replacing your computer or server:
1. On your OLD computer (if you still have access to it), go to
   **Settings → License → Deactivate This Installation**. This releases
   your license so it can be activated elsewhere. Your business data is
   never affected by this step.
2. On your NEW computer, install the software and activate using the
   same license key as before.
3. If your old computer is no longer accessible, contact your software
   provider — they can help arrange the transfer.

## 6. Database setup
Nothing to do — the database is created automatically on first launch, in
a local file managed entirely by the application. No manual setup step,
no separate database server, no connection string to configure.

## 7. Configuration
All day-to-day configuration (company details, exchange rates, production
stages, low-stock thresholds) is done inside the application under
**Settings** — no configuration files need to be edited by hand.

## 8. Backup
**Settings → Backup** → choose a location to save a copy of your
database. Do this regularly, and before any major system change. Backups
are a single `.db` file you can store anywhere (a USB drive, a shared
network folder, cloud storage) — there is no size limit imposed by the
application beyond your available disk space.

## 9. Restore
**Settings → Restore** (Administrator login required) → select a
previously saved backup file. You will be shown a warning before your
current data is replaced, since this action cannot be undone. A safety
copy of your pre-restore data is kept automatically in case the chosen
backup file turns out to be the wrong one.

## 10. Updating
Install the new version's installer over your existing installation (or
uninstall the old version first, then install the new one — your data is
stored separately from the application files, so it is not affected
either way). Any database changes needed for the new version are applied
automatically the first time you launch it.

## 11. Troubleshooting

| Symptom | What to do |
|---|---|
| "This license key failed signature verification" | Re-copy the license key carefully — even one missing character will cause this. Contact your provider if it persists. |
| "This license is already activated on a different authorized installation" | This usually means you're moving to a new computer — see "Moving to a new computer" above, or contact your software provider if the old computer isn't accessible. |
| "Your software license requires attention" | Your license is expired, suspended, or deactivated. Your data is safe — use the **Backup My Data** button on that screen if needed, then contact your provider. |
| Application won't launch after an update | Try restarting your computer once; if it persists, contact support with your Installation ID (visible in Settings → License once activated, or ask support how to retrieve it). |
| Forgot admin password | Contact your software provider — there is no self-service password reset in this offline application by design (no email/SMS system exists to send a reset link to). |

## 12. License information
Once activated, **Settings → License** shows your current License Status,
License Type, who it's licensed to, License Scope (one authorized
installation), when it was activated, and a copyable License ID for
support reference.

## 13. Support procedure
Contact your software provider directly with:
- Your company name
- Your License ID (Settings → License → Copy)
- A description of the issue
- A recent backup file, if the issue involves your data (never send your
  license key itself unless specifically asked — it is not needed to
  diagnose most issues)
