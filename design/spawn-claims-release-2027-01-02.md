# Spawn claims release — 2027-01-02

Production HTTPS API reported open=true, preview=false, two saved 150-chunk
reservations and public Minecraft names. The names were already in the reserved
areas list and cursor readout but not printed on the map. Added centered labels
anchored to claimed tiles, prioritizing the player's own reservation, hiding
overlapping labels until there is sufficient room, and retaining the list and
cursor readout. Claim data and authentication endpoints unchanged.

Script cache version incremented. The deployment script now skips a service
restart only when the changed managed files are exclusively the claims map
HTML/module (read from disk per request); backups and health verification stay
in place. Backend or reservation-map changes still require a restart.
Syntax, existing claim and History tests, and a simulated canvas label test
passed. Production sync/visual inspection still required after commit.

Shared Obsidian vault inaccessible to the cloud workspace. This repository
note is the project checkpoint. Pending History edit-mode and persistent
Discord sidebar login are separate uncommitted work and should not be deployed
during the active claim opening without coordinating the restart.
