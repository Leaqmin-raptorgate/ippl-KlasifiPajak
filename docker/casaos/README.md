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

1. Copy [env.example](env.example) to a private file on the deploy host. Set
   distinct database passwords and a random `JWT_SECRET` of at least 32
   bytes. Set `FRONTEND_BASE_URL` to the public HTTPS origin.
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

4. Validate the project and start it with Compose, or use the rendered file
   as the CasaOS import input:

   ```sh
   docker compose --env-file /path/to/private.env -f docker-compose.casaos.yml config --quiet
   docker compose --env-file /path/to/private.env -f docker-compose.casaos.yml up -d --wait
   ```

   For CasaOS Custom Install, render `docker-compose.casaos.yml` and import the
   result through the dashboard. It supplies the Docker Image for each service
   and the `KlasifiPajak` title. The rendered YAML contains resolved credentials.

   ```sh
   (umask 077; docker compose --env-file /path/to/private.env -f docker-compose.casaos.yml config > private-casaos.yml)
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
| API               | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` for password-reset delivery                                                     |
| API               | `MIDTRANS_IS_PRODUCTION=false`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, and `MIDTRANS_SIGNATURE_KEY` if your sandbox has a separate signature key |
| Frontend          | `API_PROXY_TARGET=http://api:8000`                                                                                                                      |
| MySQL and migrate | Leave the provisioned database credentials in sync. Changing the environment alone does not change credentials in an existing MySQL volume.             |

Use the verified Grok model ID `xai/grok-4.7` for all three AI paths if your
9router catalog exposes that ID. Configure Midtrans Sandbox notifications at
`<FRONTEND_BASE_URL>/api/v1/webhooks/payment`. The backend sends the browser
return URL `<FRONTEND_BASE_URL>/langganan/kembali` with the order.

Set `CORS_ORIGINS` only for clients hosted at a separate browser origin.
To resolve client IPs behind a proxy, configure `TRUSTED_PROXY_IPS` for the
API's immediate trusted proxy and `TRUSTED_PROXY_COUNT` for the trusted
proxy chain. Leave `RECEIPT_STORAGE_ROOT` at the container mount path unless
you also adjust the mount. A custom `RULESET_PATH` must be accessible inside
the API container.

## Verify the host

Open the public HTTPS URL, register or log in, and reload
`/langganan/kembali` directly. Check that `/healthz` returns JSON. Confirm
receipt persistence across API recreation before using the host for the live
demo.
