# Account / Chat / Support / Copyright (req2) coverage

Built in `frontend-user`. Mock-first; real endpoints are guesses marked in the services.

## Done
- Contact Us: required `topic` (list from `supportService.topics()`, fallback `SUPPORT_TOPICS_FALLBACK`), sent with ticket.
- Copyright complaint: W34 tick-box (exact text in `constants/policy.ts`), submit disabled until ticked, typed name = signature, code then one "Your copyright complaint is filed" screen with link; mock refuses a second open complaint per email+link for 2 min.
- Safety checks (AL 3.13): `useSafetyAgreement`, `<SafetyAgreementGate/>` (mounted in `app/account/layout.tsx`), `usePostGuard()` (= `useCanPost` + agreement). Agree saved before name check; name failure toast per A21; Not now sends nothing; version bump re-asks (`SAFETY.version`).
- Wired: My reviews (add, edit, photo pick), chat send + photo pick (text-only skips agreement), Request post, business reply-to-review "Message privately" send.
- Read-only (W33): `useCanAct("REPORT"|"BLOCK"|"APPEAL")`; chat Report/Block and the Appeal page never use the guard; notice copy updated.
- Settings: "FAQs & feedback" row before Contact Us, "Download my data", join consent line says Terms of Service.
- Must-pass displays: restriction/suspension days (banner), review edit hours (list, editor, add), Request end time (form), export frequency (already present).
- S3: `DecidedByLine` + `decidedBy` on notices, My reviews, Requests, account banner.
- Appeal page `/account/appeals/new?item=` with copyright extras (address, phone, R27 tick-box, "will be sent" line).
- Chat CH1/CH2/CH3: Message privately (business reviews), one-message lock, reviewer system line, notification text, "[Display name] · [Listing name]" in list/header.

## Gaps / for others to wire
- Business listing/item save, wizard photo pick, listing-editor: call `usePostGuard().guard(...)` (not my files).
- Business item/listing banners and bell dropdown (`components/layout/notifications-bell.tsx`): add `<DecidedByLine decidedBy=...>`; need `decidedBy` on item/listing types.
- Public `/delete-account` page still says "Export my data".
- Notification text for CH2 (display name + listing) is not applied; chat list/header only.
- Owner inbox view (`features/business/inbox`) is not wired to the lock/outreach fields.

## TODO(spec)
- SUSPENSION_DAYS default, REQUEST_LIFE_DAYS value (mock 7), real endpoints for topics, appeals, safety agreement, review message.
- CH 6.3: private message counts towards CHAT_NEW_PER_DAY; mock does not enforce it.
- Mock name check flags any display name containing "blockedname".
