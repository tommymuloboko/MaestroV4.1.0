/**
 * electron-builder afterPack hook
 *
 * Runs after the app is packaged into release/win-unpacked but BEFORE the
 * NSIS installer is assembled.  Uses the bundled rcedit.exe to overwrite the
 * default Electron icon and file properties with the Maestro release details.
 *
 * Why we need this:
 *   electron-builder's built-in icon-embedding relies on winCodeSign, whose
 *   7z archive contains macOS symlinks that cannot be extracted on Windows
 *   without Developer Mode / admin privileges.  Setting signAndEditExecutable:
 *   false skips that download entirely, but also skips icon embedding - so we
 *   do it ourselves here using the rcedit.exe that ships with electron-winstaller.
 */

const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

exports.default = async function afterPack(context) {
  // Only applies to Windows builds
  if (context.electronPlatformName !== 'win32') return;

  const rcedit = path.join(
    __dirname, '..', 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe',
  );
  const { productFilename, productName, version, companyName, copyright } = context.packager.appInfo;
  const exe  = path.join(context.appOutDir, productFilename + '.exe');
  const icon = path.join(__dirname, '..', 'build', 'icon.ico');

  if (!fs.existsSync(rcedit)) {
    console.warn('[afterPack] rcedit.exe not found - skipping icon patch:', rcedit);
    return;
  }
  if (!fs.existsSync(exe)) {
    console.warn('[afterPack] Maestro-Lite.exe not found - skipping icon patch:', exe);
    return;
  }
  if (!fs.existsSync(icon)) {
    console.warn('[afterPack] icon.ico not found - skipping icon patch:', icon);
    return;
  }

  console.log('[afterPack] Applying Windows icon and product information...');
  execFileSync(rcedit, [
    exe, '--set-icon', icon,
    '--set-file-version', version,
    '--set-product-version', version,
    '--set-version-string', 'ProductName', productName,
    '--set-version-string', 'FileDescription', productName,
    '--set-version-string', 'OriginalFilename', path.basename(exe),
    '--set-version-string', 'InternalName', productFilename,
    '--set-version-string', 'CompanyName', companyName || 'Maestro Software',
    '--set-version-string', 'LegalCopyright', copyright,
  ]);
};
