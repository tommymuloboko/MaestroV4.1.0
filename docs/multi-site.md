# Maestro Lite 1.0.4 · Multi-site desktop

Install the Windows update on the workstation that will switch sites. No station server
upgrade is included. The original server stays in the default Electron storage profile.
Choose a quiet time and save any open forms before switching.

## Register a server

1. Sign in to Maestro as an administrator with station settings permission.
2. Open Settings → Site Management. Give the original site a familiar name.
3. Select Add site, enter the display name and server address, then Test connection.
   Use the server URL issued by the station administrator. Use HTTPS for remote sites.
   Never put a username, password or token in an address.
4. Select the site that should open at startup. Enter this PC's support password
   and select Save sites and reload. The default takes effect on the next launch.

The original site remains the support recovery site. Its URL is locked while multiple
sites are configured. Switch away from an additional site before changing its URL or
removing it. A changed URL uses fresh storage. Removing a profile removes its entry
on this PC, leaving the remote database and previous on-disk profile intact.

## Work at another site

Choose Sites in the header or the site button above the username on the sign-in screen.
Sign in with that server's credentials. Verify the station name before recording sales.
If the selected server hosts multiple stations, its existing station menu selects the
station within that server. Each additional site uses a separate desktop storage partition.
Multi-site startup and switching require a fresh login.

## Head Office

Choose Sites → Head Office · All sites. Connect each additional server with an account
authorized to read its reports. Check the address shown above the username first.
Additional sign-ins last for the open dashboard. Close it before leaving the workstation.

The dashboard compares open shifts, which may have different start times. It refreshes
one minute after each completed check. Totals count each company and station ID pair
once and keep currencies separate. Missing readings, unsupported endpoints and restricted
data show a dash. Sales volume must agree with ticket counts and amounts. The controller
report fallback uses the desktop's local time. Use matching station and workstation
time zones for that report.

Expand a site's details to see equipment status and the most recent closed shift's
reconciliation, deposit and attendant cash-ups where supported. Access depends on
each server's permissions and API version. A successful health check confirms
reachability only. It does not verify access to reports or pump connectivity.
