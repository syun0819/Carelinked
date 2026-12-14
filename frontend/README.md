# CareLinked frontend

See [Run locally](../README.md#run-locally) for the Vue app and the My List API. Run `npm run build` from this directory to build the frontend.

Vite serves the public catalogue using the data and API code in this repository. In development it also proxies `/case-api` to the local My List API on port 5080.

The Vercel routes are in [`vercel.ts`](vercel.ts). For the cloud My List configuration, see the [preview setup](../case-management/README.md#cloud-preview).
