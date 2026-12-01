# Stop Pre-Legal. Removing the container also discards its temporary database.
docker rm -f pre-legal *> $null
Write-Host "Pre-Legal stopped."
