# MaestroV4.1.0 backup and recovery

Use **Settings → Backup & Restore** as a station administrator. Close other Maestro windows and finish outstanding work before restoring or migrating. Use only trusted files.

## What to save

- **Device records** belong to the current station in this Windows user’s Maestro profile. The screen lists the supported data sets it finds. Back up each used till separately. A development browser, the installed desktop app and the training file may use different profiles even when the program folder is the same.
- **Live station records** held on the shared PostgreSQL server need the separate database backup below. They include shared POS sales, shift records, customers, stock and staff. Save the station server configuration and credentials separately using your existing secure process.
- **Demo** includes the simulated station and its practice history. A Demo archive can only be opened in Demo. The device archive excludes sign-in tokens, access grants for Live users, OTPs, unscoped legacy till data, other stations and sync flags.

## Create a device backup

1. Select **Create Backup**. Enter and confirm a password of at least 10 characters. Keep the password separately. There is no password reset for a saved file.
2. Include procurement attachments to copy locally available PDF, JPG and PNG documents linked to stock events. Each file may be up to 5 MB, with 64 MB combined. Open the station’s inventory while connected to make shared document links available on this device. Files stored only on other tills need separate backups from those tills.
3. Select **Download Backup** and check the saved `.maestro` file. The maximum archive size is 96 MB. Keep a separate copy away from this device. Use **Preview Restore** to check that the password and file work.

## Restore device records

Select **Restore Backup**, choose the file, enter the password and select **Preview Restore**. Check the company, station, date and data sets. Restore replaces the listed local registers. Unlisted registers are kept. Older backups cannot move the business day lock backwards. Existing attachment IDs cannot be overwritten with different content.

Select **Download Recovery Copy**, verify that the file was saved and check the confirmation box. The recovery file uses the same password as the incoming backup. Select **Restore Backup**, then **Reload Maestro**. Check record counts and totals. Keep the recovery copy until checks are complete.

Recovery files contain the previous records and can remove registers introduced by the operation. Those removals are shown in the preview. Existing document files remain on the device. To reverse the operation before resuming work, restore the recovery file through the same screen.

## Import an older MaestroV4.1.0 installation

For an upgrade in the same folder, open Maestro with the same Windows user, app profile, company and station. Under **Migrate Data**, choose **Scan This Installation**. This reads Maestro’s current storage profile. Copying the source code folder alone does not transfer the stored records.

The scan recognizes compatible existing records, adds missing batch lists in older inventory registers and can find a device stock book or chart of accounts under an earlier server address for the same company and station. Already compatible records remain in place.

Use **Select file** to preview a V4.1.0 inventory export named `inventory-<station>-device-<revision>.json` or a legacy JSON map of Maestro storage keys and values, optionally wrapped in `data` or `records`. JSON imports are limited to 16 MB. Only supported entries for the selected station are considered. These include station expenses, legacy inventory, chart and journal, device stock books, station-tagged deposits and closing stock reports. Keep original exports private.

The preview lists new, upgraded, unchanged and skipped entries. Migration skips conflicting references and expenses in locked periods. Linked inventory and procurement books must have an empty device destination. A device import cannot replace a shared server ledger. For a shared station moving to a new server, restore the database separately. An older database may also need the station server’s schema updates on the recovered copy.

Choose a password and download the recovery file before applying the migration. Reload Maestro and check the records. Neither preview nor scan changes the selected records.

## Back up or move a Live PostgreSQL station

Run the following in PowerShell on the database host as the authorized database administrator. Use the MaestroV4.1.0 project folder or the installed app’s `resources` folder containing `scripts/station-backup.cjs`. The tool requires Node.js and compatible PostgreSQL command-line tools. Adjust the host, port, tools path, role, database names and destination path. Use normal PostgreSQL authentication. Keep passwords out of command lines.

```powershell
$env:PG_BIN = 'C:\Program Files\PostgreSQL\16\bin'
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '5432'
$env:PGUSER = 'station_admin'
node scripts/station-backup.cjs backup station_db 'D:\Backups\station.dump'
node scripts/station-backup.cjs verify 'D:\Backups\station.dump'
node scripts/station-backup.cjs restore 'D:\Backups\station.dump' station_recovered
```

Use an existing protected backup directory and a new filename for each backup. The PostgreSQL custom archive is **unencrypted**. It contains sensitive records for the entire database. Use encrypted storage and secure transfer. A failed backup can leave an incomplete file. Check the command result before relying on a file.

Verification reads and decompresses the archive without running its SQL. For a recovery test use a new database name. Restore creates that database and applies the archive in a single transaction. It refuses existing databases. A failed restore may leave an empty database. The tool never switches the running station to the recovered database.

This is a single database export. Server roles, original object ownership, permissions and external files must be managed separately. Review server compatibility, apply required migrations and permissions, and compare totals in an isolated environment before connecting a station. For a planned move, pause writes and take a final backup before cutover.
