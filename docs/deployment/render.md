# Deploy on Render

The repository's `render.yaml` is a Render Blueprint for the OpenJarvis API
server using Render's native Python runtime. Its build script installs the
pinned Node.js and Rust toolchains, builds the frontend and Rust extension, and
installs the Python server dependencies. The service binds to Render's default
web-service port (`10000`) and uses Google's `gemini-3.5-flash-lite` through the
cloud engine.

## Create the service

1. Open Render's **New Blueprint Instance** flow and select your OpenJarvis
   fork.
2. Provide `GEMINI_API_KEY` when Render asks for the Blueprint secret.
3. Apply the Blueprint and wait for `/health` to become healthy.
4. Retrieve the generated `OPENJARVIS_API_KEY` from the Render dashboard and
   send it as `Authorization: Bearer <key>` with API requests.

The Blueprint pins both the `PORT` environment variable and the server's
`--port` argument to `10000`. If you customize the service port, update both
values in `render.yaml`.

The Blueprint deliberately requires one provider key. Render treats every
`sync: false` environment variable as an input during initial creation, so
listing every optional cloud provider would incorrectly require credentials
for all of them. To use another provider, install its corresponding OpenJarvis
inference extra in `deploy/render/build.sh`, change `--model` in `render.yaml`
to a model that provider serves, and replace the secret in your own Blueprint.

The configured `GEMINI_API_KEY` is also used for automatic cloud speech
recognition and voice output when local speech backends are unavailable. These
speech requests use Gemini API quota and billing. Chat model selection is
independent, so you can keep using Gemini for chat while speech is enabled.
When the local voice backend is unavailable, spoken replies use Gemini's
`Charon` voice by default; no additional speech API key is required.

## Optional Google sign-in for multiple accounts

Google sign-in is disabled unless all of the following Render environment
variables are set:

| Variable | Value |
|---|---|
| `JARVIS_MULTIUSER_ENABLED` | `true` |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 client secret |
| `GOOGLE_REDIRECT_URI` | `https://<your-service>.onrender.com/api/auth/google/callback` |

The Render Blueprint now enables multi-user auth and asks for these three
Google OAuth values when setting up or syncing the Blueprint. For an existing
service, add or fill them under **Render Dashboard → your service → Environment**
if Render does not prompt during Blueprint sync.

In Google Cloud Console, create a **Web application** OAuth client and add the
same redirect URI under **Authorized redirect URIs**. Configure the consent
screen for external users and publish it if accounts beyond your test-user
list should be able to sign in. OpenJarvis does not restrict sign-in to a
specific Google account or domain.

Keep the Blueprint-generated `OPENJARVIS_API_KEY` configured: it signs the
HTTP-only browser sessions. Once multi-user sign-in is enabled, API and
WebSocket endpoints require a Google session; the API key alone no longer
authorizes access. Each account's server-side files and databases are stored
in a separate directory. Use a persistent Render disk for durable state; the
free service filesystem is ephemeral as described below.

## Storage and free-instance limits

!!! warning "Free instances do not preserve OpenJarvis data"
    Render's free web-service filesystem is ephemeral. Everything written to
    `/opt/render/.openjarvis` — including configuration, credentials,
    connector tokens, local databases, and learned state — is lost whenever
    the service restarts, spins down, or redeploys. Free instances also spin
    down after periods without inbound traffic and are not suitable for
    production or durable personal-assistant state.

For durable state, upgrade the service to a paid instance and attach a
persistent disk at `/opt/render/.openjarvis`, or configure the relevant
feature to use an external managed datastore. Only data below a persistent
disk's mount path survives a restart; attaching a disk elsewhere does not
preserve the default OpenJarvis home.

The Blueprint intentionally does not declare a disk because Render does not
support persistent disks on free services.
