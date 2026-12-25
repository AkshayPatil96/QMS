# File storage

Clinics upload four kinds of files: a logo, doctor photos, the branch registration certificate and photos for their website. Website photos are made smaller in the browser first, to at most 1,600 pixels as JPEG, which also removes the location a phone stores in them. Doctor photos appear on public pages only when the clinic turns them on under Settings, Branding. Files go straight from the browser to S3-compatible storage, never through the API.

| Kind                       | Bucket        | Types                | Limit | Who can open it                                 |
| -------------------------- | ------------- | -------------------- | ----- | ----------------------------------------------- |
| `LOGO`                     | `qms-public`  | JPEG, PNG, WEBP      | 5 MB  | Anyone, through its permanent URL               |
| `PROVIDER_PHOTO`           | `qms-public`  | JPEG, PNG, WEBP      | 5 MB  | Anyone, through its permanent URL               |
| `SITE_PHOTO`               | `qms-public`  | JPEG, PNG, WEBP      | 5 MB  | Anyone, through its permanent URL               |
| `REGISTRATION_CERTIFICATE` | `qms-private` | JPEG, PNG, WEBP, PDF | 10 MB | Staff with `organization:manage`, for 5 minutes |

## How an upload works

1. The dashboard calls `POST /organizations/:organizationId/media/uploads` with the kind, type, size and file name. The API checks the limits, records a `PENDING` row in `media_assets` and returns a presigned `PUT` URL valid for 10 minutes. The signature covers the type and size, so storage refuses a different file.
2. The browser sends the file to that URL.
3. The dashboard calls `POST .../media/:assetId/complete`. The API reads the object's size and type from storage. A match marks the asset `READY` and returns its public URL. A mismatch deletes the object and returns `422`.
4. Saving the form attaches the file: `logoUrl` on the organization, `photoId` on a provider, `registrationCertificateId` on a branch, or the photo's id in the website draft. Only a `READY` asset of the right kind from the same organization can be attached; the database also enforces the organization through composite foreign keys.

Certificates open through `GET .../media/:assetId/download`, which returns a presigned link valid for 5 minutes. Keys look like `org/<organizationId>/<kind>/<assetId>.<ext>`.

Replaced files stay in storage, and unfinished uploads stay `PENDING`. A cleanup job is planned.

## Configuration

| Key                         | Local                                | Production (Cloudflare R2)                                             |
| --------------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| `STORAGE_ENDPOINT`          | `http://127.0.0.1:9000`              | `https://<account id>.r2.cloudflarestorage.com`                        |
| `STORAGE_REGION`            | `us-east-1`                          | `auto`                                                                 |
| `STORAGE_ACCESS_KEY_ID`     | Any value, shared with the container | R2 API token access key ID                                             |
| `STORAGE_SECRET_ACCESS_KEY` | Any value, shared with the container | R2 API token secret access key                                         |
| `STORAGE_PUBLIC_BUCKET`     | `qms-public`                         | Public bucket name                                                     |
| `STORAGE_PRIVATE_BUCKET`    | `qms-private`                        | Private bucket name                                                    |
| `STORAGE_PUBLIC_BASE_URL`   | `http://127.0.0.1:9000/qms-public`   | Custom domain of the public bucket, such as `https://media.example.in` |

Set the endpoint, both keys and the public URL together, or leave all four empty. Without them the API still starts, and only file requests fail with `503`. Keep the keys in the hosting provider's secret store.

## Local storage

`docker-compose.yml` runs [RustFS](https://rustfs.com), an S3-compatible server, on `127.0.0.1:9000` with the keys from `.env`. After `pnpm infra:up`, create the buckets once:

```sh
pnpm storage:setup
```

The script creates both buckets, makes `qms-public` readable without signing in and allows browser uploads from any origin. It refuses to run against anything except a loopback address. CI runs the same container and script.

## Set up Cloudflare R2

1. In the Cloudflare dashboard, enable R2 and note the account ID.
2. Create two buckets, for example `qms-public` and `qms-private`, with the location hint for India (Asia-Pacific).
3. On the public bucket, connect a custom domain such as `media.<your domain>`. The domain must use Cloudflare DNS. Leave public access off on the private bucket.
4. Add this CORS policy to both buckets, listing every web origin:

   ```json
   [
     {
       "AllowedOrigins": ["https://app.<your domain>"],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["content-type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

5. Create an R2 API token with **Object Read & Write** permission, limited to those two buckets. Copy the access key ID and secret access key; Cloudflare shows the secret once.
6. Set the production values from the table above on the API.

Use separate buckets and a separate token for staging and production.
