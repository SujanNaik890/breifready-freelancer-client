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

## Hosted edition

The hosted edition uses managed ChatGPT identity. Each account must be permitted to use this private site and can enroll in one portal. Password recovery is handled by the identity provider. Sharing a listing or invitation does not grant website access. The Windows build is independent and has its own two-step sign-in.

For a hosted development checkout, run `npm run build`, then execute each SQL migration once against a clean local D1 database in order before starting `npm run dev`. Use the managed deployment workflow for hosted migrations. Development preview has a single development identity.

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_aromatic_scarlet_spider.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_bored_mentor.sql
```

[System design and test coverage](SYSTEM-DESIGN.md) describes the data flows, optional services and limits. Design proposals in the exported docs folder include future features. Check the walkthrough for current behavior.
