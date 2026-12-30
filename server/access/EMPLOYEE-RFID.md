# Employee RFID enrollment

For pump sales, choose Settings → User Management → Add Fuel Attendant. Enter a name or select an existing attendant, then scan, select or manually register the RFID tag. Choose Assign RFID tag. The station stores the profile under Attendants without creating a user account or assigning any software permissions.

For an existing employee, open Settings → User Management and select the pencil next to their name. Turn on **Set up RFID card**, choose the attendant and tag, then select **Save changes**. If an attendant is already linked, manage the tag under Attendants → RFID Tags. Stations using the PostgreSQL access service need the updated service for first-time enrollment through Edit employee.

For staff who need a login, use Settings → User Management → Add Employee. Station Managers and Supervisors can also use Attendant & RFID and enable Set up RFID card. Without that switch the wizard creates only the employee login.

1. Select the existing attendant if the employee has a profile at the signed-in station. Otherwise enter any optional contact details for the new profile.
2. Use Tag enrollment to select a pending reader scan. Available cards lists unassigned active tags. Register manually accepts a new card number, label and notes.
3. Review the station, attendant and card number before creating the employee. Verify the result under Account details and in Attendants → RFID Tags. Set up or troubleshoot the reader in Tag Enrollment.
4. To replace a card, use the separate RFID management screen. Revoking a login and deactivating an attendant card are separate actions. Review both when someone leaves the station.

## Station service

On older servers, the desktop calls the existing station registration, attendant, RFID tag and enrollment routes. It stores the employee-to-attendant ID link on the PC that created the employee. The actual attendant and card records live at the station. If a later request fails, use Retry card setup in the open wizard. Check Attendants and Tag Enrollment before repeating an unconfirmed registration.

The updated PostgreSQL service saves the login, attendant and card assignment together. Employee-to-attendant links created with that service are shared across devices for the same station. Existing local links stay local. Creating a new Supervisor role is a separate action and the role can remain if an employee save fails.
