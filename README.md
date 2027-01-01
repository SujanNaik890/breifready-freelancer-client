# BriefReady · Firewall Force

BriefReady connects clients and freelancers through separate role-specific workspaces. The homepage has a client portal, a freelancer portal and a separate practice area.

## Start quickly

Install [Node.js 24](https://nodejs.org/). From a Git clone, run the build commands below. In the packaged Windows release, double-click **Start-BriefReady.cmd** or run `node Windows/server.cjs`. Follow [the walkthrough](desktop/GUIDE.md) for the two-account demonstration, authenticator setup and password recovery.

## Meeting check

Open **Test meeting** on the home page. The [meeting walkthrough](desktop/GUIDE.md#test-a-meeting) covers automatic WebRTC checks, a local device preview and a private rehearsal in two tabs.

## Build from source

Use Node.js 24. Run the commands from the project root, with a clean target directory for each distribution.

```sh
npm ci
node --test tests/*.mjs
npx tsc --noEmit
node desktop/build.mjs outputs/Windows
node outputs/Windows/verify.mjs
node outputs/Windows/server.cjs
```

## Cloudflare Workers demo

Deploy this branch with Node 24, npm run build and npx wrangler deploy. Use Workers, not a static Pages site. Wrangler needs permission to provision a D1 database named briefready-demo-db. No R2 subscription or ChatGPT credentials are needed. The Worker creates the initial tables idempotently on first API access. Avoid pointing it at any existing database. D1 usage limits still apply. No paid services are required for the demo.

Open the client portal in a normal window and the freelancer portal in a separate browser profile. Browser cookies represent guest sessions for seven days. This is a public demo for sample data only. Listings are public to demo participants. Never enter private information. Losing your cookie loses access and does not delete records. Clear test records from D1 after judging. Meetings use direct WebRTC unless additional services are configured.

The deployment branch differs from the original hosted edition in SYSTEM-DESIGN.md. It uses temporary browser identities instead of managed sign-in and stores files as chunks in D1. The Windows release keeps its own login flow. For production, add verified accounts, upload quotas, retention and abuse controls first.
Run `node scripts/test-worker.mjs` after building to check two isolated sessions, private signaling and attachment transfers with local Miniflare.
