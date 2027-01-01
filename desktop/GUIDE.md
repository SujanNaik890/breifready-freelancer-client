# BriefReady · Client and freelancer portals

## Start on Windows

1. Install [Node.js 24 LTS](https://nodejs.org/) if needed. Extract the entire zip into a writable folder.
2. Double-click **Start-BriefReady.cmd**. Leave its terminal open. You can also run `node server.cjs` from this Windows folder.
3. Open [the client portal](http://127.0.0.1:4178/client) in Chrome and [the freelancer portal](http://127.0.0.1:4178/freelancer) in a separate browser profile or an Incognito window. Ordinary tabs in one profile share a login. Both accounts use the same local server. The server listens only on this computer.
4. Press Ctrl+C in the terminal to stop the server. No package installation, WSL, external database or mail service is needed after Node.js is installed.

## Test a meeting

1. Open [Meeting check](http://127.0.0.1:4178/meeting-test) in Chrome. Select **Start check** and keep the tab visible. The test sends generated audio and video between two peers in this browser, switches to a sample screen, tests a return share, and restores the initial video.
2. After the four checks pass, choose **Test speaker** and listen for a short tone. Choose **Test mic**, speak and watch the level. Stop the mic, then try **Test camera** and **Share screen**. Select a harmless tab. Stop sharing from the browser and check that the previous preview returns.
3. If no network path is available, **Check devices only** lets you try the same controls locally. It does not establish a call. Use **End test** to release all devices.
4. While signed in, choose **Create test room** and **Open freelancer side**. Use the same profile in both tabs for this rehearsal. Join one side with video, the other with audio only, and mute one mic. Wear headphones. Share a tab from the audio-only side, verify it on the other side and stop. Leave both tabs. This room creates no project or meeting notes.
5. To evaluate actual network quality, use a two-account project meeting on separate devices on the hosted site with access granted to both users. Check for voice interruptions and confirm that the other person can read scrolling text while you share. A local test cannot predict another person's network.

## Verify an account

Choose **Create account** in the intended portal. Enter a unique lowercase username and a password with at least 12 characters. Scan the private QR code with an authenticator app or enter the setup key manually. Enter the six digits shown by the app within ten minutes. Keep the device clock synchronized. If a code was just used, wait for the next code.

Save the single-use recovery key privately before continuing. Keep access to the authenticator. Future sign-ins require the password and a fresh code. Client and freelancer accounts have different usernames. The role is fixed when the account is verified. Legacy accounts enroll on their next successful password login.

- **Forgot password?** Enter the username, recovery key and a new password twice. Save the replacement key. Sign in again with the new password and the existing authenticator.
- **Password** in the signed-in navigation asks for the current password and a new password twice. After an update, all sessions close and the old recovery key expires.
- The app has no email recovery or support override. Losing the authenticator or both the password and recovery key can lock you out. Use test accounts. Do not share your QR code, private setup key or recovery key.

## Try the workflow

1. Create a profile in each portal. Choose the reading, speaking and playback languages independently. In the freelancer profile add qualifications, skills, experience and an optional HTTPS portfolio.
2. As the client, select **Post requirement**. Enter a title, description, budget and deadline. A checklist stays private until hiring. For an invite-only job, use **Draft a brief**, save the project and open **Collaborators**.
3. In **Find work**, open a requirement, enter a fee, proposed delivery date and approach, then send the proposal. **My proposals** tracks the outcome. Try a second freelancer in another browser profile to compare offers.
4. The client can sort pending proposals by price or delivery date, reject one with a private reason, or accept one. Accepting shares the full project and closes remaining bids. Check qualifications independently.
5. In **Brief**, review the accepted price and date, fill the remaining decisions and save a revision. The freelancer approves first. The client signs the same version next. Submitting a task and approving it are separate actions. A changed scope requires a fresh revision and both approvals.
6. The freelancer can post a percentage and a note from **Share a progress update**. Watch the client's dashboard and project. Use **Files** to share deliverables. The client can request changes or approve a task. Completed projects support an internal test checkout and a rating. No money moves.
7. In **Meetings**, choose **Start meeting now** or schedule a time in IST. The other participant opens the same meeting. Join with video or audio and use headphones. Choose **Share screen** to present a tab, window or display. The progress panel remains available during the meeting. Stop sharing before opening private material.
8. Both participants must agree to captions. Each chooses **I speak** and **Translate for me**, then starts **Share speech as captions** on their own device. Pick **Translated** for a spoken interpretation over lowered original audio, **Both** for full original audio plus speech, or **Captions** for text. **Original** leaves incoming captions in their source language. Try “Can you see my screen?” in English with Kannada or Telugu selected on the receiving side. Typed captions also work when connected. Use **Enable browser translation** for a supported device model. Review original wording for prices and dates.
9. End with grouped notes or close the meeting without saving notes. A spoken scope change never changes a signed agreement automatically.

## Device and privacy limits

The app supports direct WebRTC connections. Some networks need a configured relay. A microphone, camera, screen sharing, voices, translation models and recognition vary by device, browser and permission. The browser may send speech to its recognition provider. Translation uses built-in phrases, available browser models and optionally a configured translation service. Unsupported phrases retain their original text. For inaccessible audio, use project messages and progress reports. See SYSTEM-DESIGN.md in the source folder for provider configuration.

The local SQLite database, projects, authenticator secrets, files and voice notes are stored under Windows/data. Restrict access to the folder. Stop the server before backing it up. Never upload this data to a repository or put this local server on a public network. When moving from the earlier release, stop it and back up its data folder first. Copy that folder into Windows/data in the new release before the first launch. On-device accounts and hosted identities remain separate.

## Test

Run `node verify.mjs` in this Windows folder. The process launches a temporary isolated database, runs three-account tests including a restart, then removes its test data.
