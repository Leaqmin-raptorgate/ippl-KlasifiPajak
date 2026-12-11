# Deploy KlasifiPajak on CasaOS

Build the three images on the CasaOS host from a checkout, or transfer images
built for that host's CPU architecture. The Compose package bind-mounts host
directories for MySQL and receipts. The frontend serves the application and
proxies `/api/v1` to the API on the same origin. Alembic runs once before the API
starts, using a separate database account.

## Build or transfer the images

From the repository root, on the CasaOS host or on a machine of the same
architecture:

```sh
docker build --target runtime -t klasifipajak-api:local .
docker build --target runtime -t klasifipajak-frontend:local frontend
docker build -f docker/casaos/Dockerfile.mysql -t klasifipajak-mysql:local docker/casaos
```

If you build elsewhere, transfer the images with `docker save` and load them
on the host with `docker load`. Alternatively, set `KP_API_IMAGE`,
`KP_FRONTEND_IMAGE`, and `KP_MYSQL_IMAGE` to accessible registry images built
from the same revision. The Compose package needs all three images, including
the MySQL image that provisions the runtime database account.

## Configure and install

1. Prepare a private production Compose YAML. For the first import, the
   existing private environment file or [env.example](env.example) can supply
   the settings. Use distinct database passwords, a random `JWT_SECRET` of
   at least 32 bytes, and the public HTTPS origin as `FRONTEND_BASE_URL`.
2. Point your HTTPS reverse proxy at `KP_WEB_BIND_IP:KP_WEB_PORT`, which
   defaults to `192.168.5.10:10500`. Only the frontend publishes a host port.
   The CasaOS tile opens this HTTP address. Use the public HTTPS URL to log in
   because the API sets Secure session cookies in production. For a local
   smoke test on a different machine, set `KP_WEB_BIND_IP=127.0.0.1` and
   point `KP_CASAOS_BACKEND_DIR` to that checkout's absolute `backend` path.
3. The API and Alembic share a read-only `/app/backend` mount from
   `/mnt/DATA/NetworkDrive/Download/klasifipajak/backend` on the CasaOS host.
   Set `KP_CASAOS_BACKEND_DIR` if the checkout lives elsewhere. Use the same
   source revision for the checkout and the images.

   For a fresh install, create the two storage directories on the CasaOS
   host. If you set `KP_CASAOS_DATA_DIR` in the private env file, use that
   same absolute path here. The API image writes receipts as UID `10001`.

   ```sh
   kp_data_dir=/DATA/AppData/klasifipajak
   sudo install -d -m 0750 "$kp_data_dir/mysql"
   sudo install -d -m 0700 -o 10001 "$kp_data_dir/receipts"
   ```

   For an existing install with data in Docker named volumes, back up MySQL
   and receipts and migrate both into these directories while the old app is
   stopped. Preserve the receipt directory ownership and keep the old volumes
   until you have verified the restored data.

4. Render the production template once into an access-restricted folder
   outside the repository. The output contains the actual credentials in each
   service's `environment` section.

   ```sh
   (umask 077; docker compose --env-file /path/to/private.env -f docker-compose.casaos.yml config > /path/to/private/klasifipajak.casaos.yml)
   docker compose --env-file /dev/null -f /path/to/private/klasifipajak.casaos.yml config --quiet
   ```

   For CasaOS, import the private YAML through **Custom Install** and use the
   existing project identity and storage paths when updating an installation.
   Edit subsequent settings in the service's **Environment Variables** panel.
   Keep a private backup of the active configuration to carry those edits into
   later upgrades.

   For a terminal-managed installation, start the same private YAML:

   ```sh
   docker compose --env-file /dev/null -f /path/to/private/klasifipajak.casaos.yml up -d --wait --pull never
   ```

## VPS reverse proxy

Use `https://klasifipajak.putrahomelab.com` as `FRONTEND_BASE_URL`. The VPS
terminates public HTTPS on port 443 and reaches the CasaOS frontend on port 10500. Allow the VPS source address to reach that port through the existing
origin whitelist. If your private route gives the VPS a different upstream
address, use that address with port 10500.

Add this location inside the VPS HTTPS virtual host for
`klasifipajak.putrahomelab.com`:

```nginx
location / {
    client_max_body_size 10m;
    proxy_pass http://192.168.5.10:10500;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

The same virtual host serves browser traffic and
`POST /api/v1/webhooks/payment`. In the Midtrans Sandbox dashboard, set the
Payment Notification URL to
`https://klasifipajak.putrahomelab.com/api/v1/webhooks/payment`. Allow Midtrans
to POST to that route directly through the public HTTPS listener.

### CasaOS Environment Variables panel

| Container         | Settings                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API               | `APP_ENV=production`, `JWT_SECRET`, `FRONTEND_BASE_URL`, and `KP_DB_PASSWORD` for the runtime database user                                             |
| API               | `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL_CLASSIFIER`, `AI_MODEL_OCR`, `AI_MODEL_ASSISTANT` for 9router                                                |
| API               | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` for verification, password reset, and subscription receipts                     |
| API               | `MIDTRANS_IS_PRODUCTION=false`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, and `MIDTRANS_SIGNATURE_KEY` if your sandbox has a separate signature key |
| Frontend          | `API_PROXY_TARGET=http://api:8000`                                                                                                                      |
| MySQL and migrate | Leave the provisioned database credentials in sync. Changing the environment alone does not change credentials in an existing MySQL volume.             |

Set each model ID to an entry exposed by your 9router catalog. The committed
baseline used `xai/grok-4.7` for its AI smoke checks. When choosing the IDs in
your current env example, verify classification, assistant responses, and image
input for OCR with that configuration before accepting the deployment.
Configure Midtrans Sandbox notifications at
`<FRONTEND_BASE_URL>/api/v1/webhooks/payment`. The backend sends the browser
return URL `<FRONTEND_BASE_URL>/langganan/kembali` with the order.

Set `CORS_ORIGINS` only for clients hosted at a separate browser origin.
In the reference VPS → CasaOS frontend → API topology, set
`TRUSTED_PROXY_COUNT=2` and set `TRUSTED_PROXY_IPS` to the direct peer of
the API, the CasaOS frontend container address or the dedicated Compose
network CIDR. Keep Uvicorn's `--no-proxy-headers` and restrict the CasaOS
origin to the trusted VPS path. The VPS replaces `X-Forwarded-For` with the
client address and the frontend appends the VPS hop. With the defaults,
the API applies IP-based auth limits to the frontend peer address.
Leave `RECEIPT_STORAGE_ROOT` at the container mount path unless
you also adjust the mount. A custom `RULESET_PATH` must be accessible inside
the API container.

## Verify the host

Open the public HTTPS URL and check `/healthz` for process liveness.
Verify the migration revision and sign in with a test account to exercise the
database. Check verification, password reset and the subscription receipt in
the recipient inbox. Use two distinct client IPs in the pilot to check that
auth rate-limit buckets are separate.

Check that a valid receipt of up to 8 MiB and 40 million pixels remains
accessible after API recreation. Both Nginx hops allow a 10 MiB request body.
The API returns HTTP 413 above a 9 MiB upload body and returns HTTP 422 when
the receipt file exceeds its size or pixel limit. Verify these boundaries in
the pilot. Exercise the configured classifier, OCR and assistant models, and
confirm manual entry and the tax engine in a test with providers unavailable.

Settle a Sandbox order and check its return page, entitlement and receipt
mail. In an isolated test, verify that duplicate events do not grant access
again and invalid notifications are rejected.

## Roll back an update

Before applying migrations, record the current source revision and image IDs.
Save the active YAML, a MySQL dump, and a backup of the receipt directory
somewhere private. If the update cannot pass the smoke checks, stop incoming
traffic and the API before restoring the previous source and images. For a
database rollback, restore the matching pre-update dump and receipt backup in
the same maintenance window. Preserving any writes made since the backup
requires a separate recovery decision. Restart with the saved YAML and repeat
the health and sign-in checks.
