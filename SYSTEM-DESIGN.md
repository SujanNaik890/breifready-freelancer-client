# BriefReady system design and verification

## Runtime design

```mermaid
flowchart TD
    C[Client portal] --> A[Verified account and fixed role]
    F[Freelancer portal] --> A
    A --> B[Membership and revision checks]
    B --> D[(Projects and proposals)]
    B --> S[Private files]
    B --> M[Meeting access and signaling]
    M --> P[WebRTC media and captions]
    D --> R[Refresh authorized views]
    R --> C
    R --> F
```

| Area | Hosted website | Windows release |
| --- | --- | --- |
| Identity | Platform sign-in and access list | Local username, scrypt password hash and authenticator |
| Persistence | D1 records and R2 files | SQLite in WAL mode including local file blobs |
| Synchronization | Visible project or list refreshes about every 2.3 seconds | WebSocket invalidation, reconnect and periodic reconciliation |
| Session | Managed by the platform | HttpOnly, SameSite Strict cookie, eight-hour expiration and restart revocation |
| Meetings | Participant-scoped HTTP signaling and WebRTC | Same protocol on loopback |

## Access and consistency

A profile binds one login to one role. The UI routes are convenience entry points. The server checks the authenticated identity, project membership and permitted action. Applicants see a listing and their own bid. Their qualifications are self-declared. A submitted bid takes a snapshot of qualifications, price, portfolio, date and previous ratings. Clients see the comparison and can reject or select. Withdrawn and rejected bids cannot be selected. Accepting a bid closes other pending bids. Only the selected freelancer receives access to the project. No email or outside invitations are sent.

A project write checks the expected revision and updates only if it still matches. Two competing hires cannot both win. A conflict reloads the project and asks for review. Caption consent can retry against the newest revision. Message IDs and existing checkout receipts protect against duplicate retries of those actions. Signed versions, revision history and individual task reviews stay distinct. Estimated progress never signs off a deliverable or authorizes a payment. Closing a project blocks new writes.

A session can see only authorized file namespaces and open meeting signals. Uploaded files are bounded to 5 MB. Signaling records expire from reads after two minutes. Room controls support closing without notes, consent withdrawal and explicit note saving. Notes are editable records and are not a certified transcript. Review them before using them in an agreement.

## Optional services

All settings are process environment variables in the local build or managed server secrets in the hosted build. Do not put secrets in browser code, source, screenshots or the release archive. Omit unneeded providers. Provider charges and data-processing conditions depend on your account.

| Setting | Purpose |
| --- | --- |
| BR_STUN_URL | Operator-provided STUN endpoint for WebRTC network discovery |
| BR_TURN_URL and BR_TURN_SECRET | TURN relay with shared-secret, time-limited credentials. The server returns one-hour relay credentials only to current participants. |
| BR_TRANSLATOR_KEY and optionally BR_TRANSLATOR_REGION | Microsoft Translator global endpoint for meeting phrases unavailable locally. Both participants must consent. No provider key ships with the app. |
| BRIEFREADY_MODEL | Optional local Ollama model served at the loopback address on port 11434 for the Windows edition |
| BRIEFREADY_HOME | Optional private local database directory outside the release tree |

The speaker initiates recognition and sends final captions over the WebRTC data channel. The receiving browser checks the phrase list, enabled browser language pair and optional configured providers. The display preserves the original and rejects model results with changed protected numbers or currency. A supported installed voice reads the result. Headphones reduce audio feedback. Only the latest 300 lines are kept in the meeting window for optional saving, with the latest ten displayed. An unsupported language pair, missing voice, denied permission or network issue can interrupt interpretation. No automatic video recording takes place.

## Test evidence and limits

- Source tests cover English, Kannada and Telugu evidence, contradictions, scope changes, approvals, seven-language meeting prompts and interpreter fallbacks. Browser model reuse, cleanup and numeric preservation use a simulated translator.
- The Windows verifier runs three accounts against a temporary SQLite database. It covers enrollment, one-time codes, rate limiting, reset-key reuse, sign-out, profile roles, private bids, rejection, withdrawal, double hiring, progress, concurrent edits, attachments, meeting permissions, consent, cancellation of room access, sandbox receipts and ratings. It restarts the server to check persisted project and file data and invalidated sessions.
- The small parallel read test sends 40 revalidations on loopback. This measures a local burst only. Production capacity is unmeasured.
- Browser preview checks cover the workspace chooser, role entry screens, profile setup, posting a requirement, list refresh and wrong-portal handling. The preview database is separate from hosted data.
- Two physical participants, microphones, cross-network media, live cloud translation, screen capture permissions, hardware speech output and the full range of mobile browsers still need device testing. Before a demo, try both audio-only and video, an unsupported language pair, a denied screen permission, a dropped connection, reconnecting and revoking consent.

## Before wider use

The project list returns the latest 150 matching rows, proposals are capped at 150 per project and project JSON has a 1.2 MB limit. Introduce cursor pagination and indexed tables for bid history, tasks, events and messages before large deployments. Use a durable distributed throttle and event delivery service across server instances. Configure a monitored relay, protect backups and authenticator secrets, test restoration, scan uploads, remove orphaned attachments, review retention and test peak traffic with independent accounts. The payment screen is a sandbox ledger. Real billing would require a payment provider, verified events, reconciliation and dispute handling.

## Meeting diagnostics

The meeting check and project calls share the same offer, answer, track switching, audio constraints and stats code. A sender is reserved in each direction even when the camera is off. At /meeting-test the automated check uses a 440 Hz tone, two generated video sizes, a data-channel echo, actual received media counters and a return presentation. It does not ask for a microphone, camera or display. Manual capture requires a separate user action. Device-only mode uses local tracks without a peer connection and reports no network measurements.

The personal test uses no external ICE servers. Signed-in tests exchange short-lived descriptions via the account-scoped room endpoint. Signed-out desktop diagnostics use memory. The two-tab rehearsal requires the same signed-in account. Shared project calls use the project permissions, project signaling endpoint and configured ICE servers. The diagnostics do not test a remote network, hardware quality or relay availability. Use two actual devices for final acceptance. Unit tests cover sender selection, missing candidates and metric conversion. The desktop integration test checks answer permissions and isolation between accounts using the same private room ID.
