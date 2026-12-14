# CareLinked frontend

See [Run locally](../README.md#run-locally) for the Vue app and the My List API. From this directory, run `npm ci` to install dependencies and `npm run build` to build the frontend.

Vite serves the public catalogue using the data and API code in this repository. In development it also proxies `/case-api` to the My List API on port 5080. The standard local API uses the same PostgreSQL migrations as the cloud API. [Local My List setup](../case-management/README.md#run-locally)

The Vercel routes are in [`vercel.ts`](vercel.ts). A Vercel deployment exposes My List when `VITE_MY_LIST_ENABLED=true` and `CARELINKED_CASE_API_ORIGIN` points to the HTTPS API origin. See the [My List preview setup](../case-management/README.md#cloud-preview).
