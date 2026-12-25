# NAAMPATA mobile: architecture

## Stack and state management

* **Riverpod 3**, plain `Notifier` / `AsyncNotifier` / `Provider` (no codegen,
  no annotations). `ProviderScope(retry: (_, _) => null)`: failed providers are
  not retried silently; the UI shows the error with a Retry button.
* **go_router** for navigation, **dio** for HTTP, hand-written models.
* Material 3 via `package:material_ui/material_ui.dart` (the new import for
  Flutter 3.50). Brand tokens in `core/theme`.

## Folder map

```
lib/
  main.dart            bootstraps prefs + config, ProviderScope
  app.dart             MaterialApp.router
  core/
    config/            AppConfig (--dart-define), the ONLY place with default hosts
    constants/         limits (auth, forms)
    errors/            ApiException (+ friendlyError)
    network/           ApiClient, AuthInterceptor, TokenRefresher, Paged, uploads
    storage/           TokenStore (secure), AppPrefs (non-sensitive)
    theme/             AppColors, AppTheme, AppRadius
    routing/           routes.dart, app_router.dart, redirect.dart, guards.dart,
                       app_shell.dart, navigator_keys.dart
    utils/             validators
    providers.dart     config, prefs, token store, ApiClient, connectivity
  features/<feature>/  data/ (repository, DTO/models)  domain/ (entities)
                       presentation/ (screens, widgets, providers)
                       <feature>_routes.dart  -> `List<RouteBase> <feature>Routes`
  shared/
    widgets/           import 'shared/widgets/widgets.dart'
    models/            PagedState + PagedNotifier
    extensions/        formatting.dart (phone, counts, time, price, rating)
```

Features: auth (done), home, search, businesses, listings, reviews,
notifications, support, profile, saved, following, requests, chat, maps, settings.

## Networking

`ApiClient` (`apiClientProvider`) is the only gateway. Repositories call it:
`get/post/patch/put/delete` return the unwrapped `data` (`Map`, `List` or null);
`getPaged<T>` returns `Paged<T>` (`items,page,limit,total,totalPages,meta`);
`uploadImage(bytes)` posts `POST /uploads` and returns the URL (compress first with
`compressImageForUpload`).

* Base URL is `<API_BASE_URL>/api/v1`; timeouts connect 15 s / receive 30 s;
  User-Agent `NAAMPATAMobile/<version> (<platform>)`.
* Every error is an `ApiException` (`kind, statusCode, code, message, details,
  fieldErrors`). `message` is always user-safe. 400 validation `details` become
  `fieldErrors` keyed by the first word (`firstName`).
* `AuthMode` per call: `required` (default; 401 -> single-flight refresh -> retry
  once), `optional` (`Opt` routes: token sent when present, bad token = guest),
  `none` (public). `viewerKey: true` adds `x-viewer-key`.

## Auth and session

* `TokenStore`: refresh token in secure storage; access token + expiry in memory.
* `TokenRefresher.refresh()` is **single-flight** (one shared future). The new
  refresh token is persisted before it completes. A 401/403 from the refresh call
  wipes storage and emits `onSignedOut`; network/5xx failures keep the session.
* `AuthInterceptor`: refreshes proactively 20 s before expiry, retries a 401 once
  (flagged, never loops).
* `AuthController` (`authControllerProvider`, `AsyncNotifier<AuthState>`):
  `AuthUnknown` (restoring) / `AuthGuest` / `AuthAuthenticated(user)` /
  `AuthSessionOffline` (stored session kept, server unreachable; splash offers
  Retry). Restore on launch follows contract 2.4. Forced session end flows
  interceptor -> `onSignedOut` -> `AuthGuest`.
* Read auth with `ref.watch(currentUserProvider)` (nullable `AppUser`),
  `isSignedInProvider`, or `authStateProvider`. **Make user-scoped providers watch
  `currentUserProvider`** so they reset on sign-out.
* Router redirect (pure, `appRedirect`, unit-tested): unknown -> splash; guests
  hitting a protected subtree -> `/login?returnTo=...`; signed-in users leaving auth
  pages go to `returnTo` or Home. After login the router returns the user; screens
  never navigate themselves.

## Routing conventions

* Tab roots: `/home /search /saved /notifications /profile` (`Routes.*`). Each is
  the first route of its feature's list and renders inside the bottom-nav shell.
  Nest sub-routes under the root (`/profile/edit`) to keep the tab bar, or use
  `parentNavigatorKey: rootNavigatorKey` to go full-screen.
* All other features (`businesses`, `listings`, ...) are spread at the top level,
  so their routes are full-screen (e.g. `/business/:slug`, `/chat/:id`).
* Protection: guests may open tab roots (screens wrap content in `AuthGate`, which
  shows a sign-in prompt) and everything public. Subtrees listed in
  `core/routing/redirect.dart` (`protectedTrees`: `/saved/*`, `/notifications/*`,
  `/profile/*`, `/following`, `/requests`, `/chat`, `/messages`, `/settings`,
  `/my-reviews`, `/account`, `/support/tickets`) need sign-in automatically. For
  any other path add `redirect: requireSignIn` to the `GoRoute`.
* Placeholder screens say "coming in the next phase": replace them.

---

## FEATURE AGENT GUIDE

You only edit your own `lib/features/<feature>/` (+ tests in `test/features/<feature>/`).
Do not edit `core/` or `shared/` except to add something generic that every feature
can use (small and additive).

### 1. Add routes

```dart
// lib/features/businesses/businesses_routes.dart
import 'package:go_router/go_router.dart';
import '../../core/routing/navigator_keys.dart';

final List<RouteBase> businessesRoutes = <RouteBase>[
  GoRoute(
    path: '/business/:slug',
    parentNavigatorKey: rootNavigatorKey, // full-screen, hides the tab bar
    builder: (context, state) =>
        BusinessScreen(slug: state.pathParameters['slug']!),
  ),
];
```
The app router already spreads `businessesRoutes`; do not touch `app_router.dart`.
Tab features (home/search/saved/notifications/profile): replace the placeholder
`GoRoute(path: Routes.home, ...)` and keep it first in the list.
Navigate with `context.push('/business/$slug')`. Guests: `redirect: requireSignIn`.

### 2. Repository + models (hand-written JSON, null-safe, no codegen)

```dart
class Review {
  const Review({required this.id, required this.rating, this.body});
  final String id;
  final int rating;
  final String? body;
  factory Review.fromJson(Map<String, dynamic> j) => Review(
    id: '${j['id']}',
    rating: (j['rating'] as num?)?.toInt() ?? 0,
    body: j['body'] as String?,
  );
}

class ReviewRepository {
  ReviewRepository(this._api);
  final ApiClient _api;

  Future<Paged<Review>> list(String businessId, {int page = 1}) =>
      _api.getPaged('/reviews', Review.fromJson,
          query: {'businessId': businessId, 'page': page, 'limit': 10},
          auth: AuthMode.optional); // contract says Opt

  Future<Review> create(String businessId, int rating, String? body) async {
    final data = await _api.post('/reviews',
        body: {'businessId': businessId, 'rating': rating, 'body': body});
    return Review.fromJson(Map<String, dynamic>.from(data! as Map));
  }
}

final reviewRepositoryProvider =
    Provider((ref) => ReviewRepository(ref.watch(apiClientProvider)));
```
Rules: send only documented fields (the API rejects unknown ones with 400); pick
`AuthMode` from the contract (`Pub` = `none`, `Opt` = `optional`, `User` = default);
never use Dio directly; never catch an error just to hide it. Parse defensively
(`as num?`, `as String?`, `?? default`). Keep "business" and "listing (post)"
models separate.

### 3. Providers + screens

```dart
// one-shot data (family args are plain arguments)
final businessProvider = FutureProvider.family<Business, String>((ref, slug) {
  ref.watch(currentUserProvider); // only if the data is user-scoped
  return ref.watch(businessRepositoryProvider).bySlug(slug);
});

// screen
class BusinessScreen extends ConsumerWidget {
  const BusinessScreen({super.key, required this.slug});
  final String slug;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(),
      body: AsyncValueView<Business>(
        value: ref.watch(businessProvider(slug)),
        onRetry: () => ref.invalidate(businessProvider(slug)),
        data: (b) => BusinessBody(b),
      ),
    );
  }
}
```
`AsyncValueView` always renders loading (skeleton), error (message + Retry) and
optionally empty (`isEmpty`, `emptyTitle`, `emptyMessage`): no screen may be blank.

### 4. Paged lists

```dart
class MyReviewsNotifier extends PagedNotifier<Review> {
  @override
  Future<Paged<Review>> fetchPage(int page) =>
      ref.read(reviewRepositoryProvider).mine(page: page);
}
final myReviewsProvider =
    AsyncNotifierProvider<MyReviewsNotifier, PagedState<Review>>(MyReviewsNotifier.new);

// in build():
final state = ref.watch(myReviewsProvider);
final n = ref.read(myReviewsProvider.notifier);
PagedListView<Review>(
  value: state,
  onRefresh: n.refresh,
  onLoadMore: n.loadMore,
  itemBuilder: (context, r, i) => ReviewCard(r),
  emptyTitle: 'No reviews yet',
  emptyMessage: 'Reviews you write show up here.',
)
```
Family: pass the argument through the notifier constructor
(`AsyncNotifierProvider.family<N, PagedState<T>, Arg>(N.new)`, `N(this.arg)`).

### 5. Errors, toasts, dialogs, offline

* Show `friendlyError(e)` / `AppToast.error(context, e)`; field errors:
  `e.fieldErrors['title']` into `AppTextField(errorText: ...)`.
* Actions that need the internet: check `ref.read(isOnlineProvider)` and say so
  ("You need internet to post a review."); never queue or fake success.
* Destructive actions: `showConfirmDialog(context, title:..., destructive: true)`.
* Sheets: `showAppBottomSheet(context, builder: ...)`.
* After a mutation, `ref.invalidate(...)` the affected providers.
* Gate signed-in-only screens with `AuthGate(message: ..., child: ...)`.

### 6. Shared building blocks

`AppButton` (primary/secondary/outline/ghost/danger, `loading`), `AppTextField`
(label, helper, error, counter, obscure), `AppCard`, `AppBadge`, `AppAvatar`,
`StarRating` (display, or `onChanged` for input), `NetworkImageBox`, `SectionHeader`,
`EmptyState`, `ErrorState`, `Skeleton`/`SkeletonList`/`CardSkeleton`, `LoadingView`.
Formatting (`shared/extensions/formatting.dart`): `formatPhoneDisplay`,
`phoneForUri`, `whatsAppUrl`, `countLabel('save', n)`, `relativeTime`, `expiryText`,
`formatDate`, `priceRangeLabel`, `ratingText`. Validators: `core/utils/validators.dart`.
Colours/radii: `AppColors`, `AppRadius` (never hard-code hex values).

### 7. Copy and rules

Say **Sign in** / **Join** / **Sign out**, brand **NAAMPATA**, short human sentences,
empty states name the next step. Business vs post (listing) naming per
`docs/web-features.md`. Follow the business rules in section 5 of that doc.

### 8. Tests

Put tests in `test/features/<feature>/`. Use `test/helpers/fakes.dart`
(`Harness` = ApiClient on a fake adapter + fake secure store, `ok()`, `errorBody()`)
for repositories, and `mocktail` for screens. Widget tests: `MaterialApp.router`
with `AppTheme.light(useGoogleFonts: false)`, override `authRepositoryProvider`
or your own repository provider. Avoid `pumpAndSettle` while a `Skeleton` (looping
animation) is visible; use `pump`.
`flutter analyze` must show 0 issues and `flutter test` must be green.


---

## Phase 6 notes (reviews, saved, following, requests, chat)

**Routes** (all full-screen on the root navigator except the Saved tab root):
`/business/:slug/reviews` (query or `extra`: `businessId`, `businessName`; resolves the business by slug when no id),
`/reviews/new?businessId=|listingId=&businessName=`, `/reviews/:id/edit` (both `requireSignIn`), `/account/reviews`,
`/saved` (segmented Saved | Following, `?tab=following`), `/following` (redirects to `/saved?tab=following`),
`/requests`, `/requests/new[?from=<id>]`, `/requests/:id/edit`, `/chat`, `/chat/new?businessId=&businessName=`, `/chat/:id`
(`/chat/new` is declared before `/chat/:id`). `/requests`, `/chat`, `/account` are already in `protectedTrees`.

**Entry points for other features:** Profile -> `/account/reviews`, `/requests`, `/chat`; Business page -> `/business/<slug>/reviews`,
`/reviews/new?businessId=`, `/chat/new?businessId=&businessName=`; Home -> `/requests`.
Saved cards open `/business/<slug>` (slug = last segment of the API `href`) and `/listing/<id>`.

**Design notes**
* `PhotoUploader` (`reviews/data/review_repository.dart`, `photoUploaderProvider`) = image_picker + `compressImageForUpload` + `POST /uploads`;
  `PhotoAttachments` widget is reused by the Request form. Override the provider in tests.
* Saved/Following are un-paged arrays: `AsyncNotifier<List<...>>` with optimistic remove + rollback. Real saved row shape:
  `{id,type,kind,title,subtitle,href,imageUrl,savedAt,unavailable}`; following row: `{id,listingName,category,city,href,logoUrl,followedAt}`.
* Request state (Live/Closed/Expired) and the card line ("Sent to N businesses · N businesses responded · Expires in ...") are derived in
  `ConsumerRequest` exactly like the web (`expiresAt` missing = created + 7 days). Daily-limit errors arrive as 409 with a readable message.
* Chat polling uses `ForegroundPoller`: runs only while the app is resumed AND the screen is visible (`TickerMode`), ticks at once on resume.
  Thread list 10 s, open thread 5 s (newest page merged by id). Sends are optimistic (`SendState.sending/failed`, tap Retry).
* The rating summary on the reviews screen is average + count from `GET /businesses/:id`; the API has no per-star breakdown, so none is shown.
* Test helper `test/helpers/engagement_pump.dart` (`pumpFeature`) pumps a screen in a real GoRouter, signed in by default, with stub routes.


---

## Phase 7-8 notes (notifications, support, reports, profile, settings)

**Routes.** `/notifications` (tab root, `AuthGate`), `/profile` (tab root, public: guests get a sign-in card + web links), `/profile/edit` (nested, keeps the tab bar: go_router asserts when a sub-route with `parentNavigatorKey: rootNavigatorKey` sits inside a shell branch), `/settings` + `password | notifications | security | activity | data | delete`, `/support` (public; signed-in users get "My tickets" + "Contact us"), `/support/new` (public, guests allowed), `/support/:id` (`requireSignIn`), `/report?targetType=&targetId=&name=` (public). Protection comes from the existing `protectedTrees`; `redirect.dart` was not touched.

**Unread badge.** `unreadNotificationsProvider` (`features/notifications/presentation/notifications_providers.dart`, `Notifier<int>`): `0` for guests; signed in -> `GET /notifications/unread-count` immediately and every 60 s (`unreadPollIntervalProvider`), timer paused while the app is inactive/paused and refreshed on resume, reset on sign-out. `AppShell` is now a `ConsumerWidget` and wraps the Notifications tab icon in a `Badge` (the only shared-file hook). The list marks read / read-all keep the badge in sync.

**No push / websocket.** The backend has no device-token endpoint and no sender, so notifications arrive by polling only (list refreshes on pull-to-refresh and when the tab is rebuilt).

**href mapper.** `nativeRouteForHref` (pure, `notifications/domain/href_mapper.dart`) maps website paths to native routes; owner-area and unknown paths return `null` (the row is marked read, nothing opens). Listing hrefs (`/offers/<id>`...) are not mapped yet: add a case once the listings detail route is final.

**Reports.** `showReportSheet(context, ReportTargetType.review, id, name: ...)` from `features/support/presentation/report_sheet.dart` (or push `/report?...`). Works for guests; 429 is explained.

**Server facts worth knowing.** Users cannot attach images to tickets (the API allows attachments from support agents only) and user replies are capped at 2000 characters (service), although the DTO says 5000. The emailed data export is the only export the app offers (the direct file download cannot be saved without a file/share plugin). `POST /users/me/export/email` answers 429 `EXPORT_COOLDOWN` with the next date in `message`.

**Helpers.** `urlOpenerProvider` (`features/profile/presentation/url_opener.dart`) opens website pages, `mailto:` and `tel:`; `test/helpers/feature_pump.dart` (`pumpFeature`, `authRepo`, `testUser`) mounts a screen with auth overrides.


---

## Phase 5 notes (home, search, businesses, listings, maps)

**Routes.** `/home` (tab root), `/search` (tab root; query `q`, `categoryId`, `categoryName`, `focus=1` from Home), `/category/:id?name=` (full screen, registered in `businesses_routes.dart` because a root-navigator route cannot sit in a tab branch), `/business/:slug` (full screen), `/listings?kind=OFFER|EVENT|AUCTION|OPPORTUNITY` and `/listing/:id` (full screen). Routes owned by other features that these screens push to: `/business/:slug/reviews?businessId=&name=`, `/reviews/new?businessId=`, `/chat/new?businessId=`, `/report?targetType=BUSINESS|LISTING&targetId=`. `maps` registers no routes (its place picker is a bottom sheet).

**Place.** `placeProvider` (`maps/presentation/place_provider.dart`): `PlaceState{home, viewing}`; `home` is persisted in `AppPrefs.place` (Worldwide until chosen), `viewing` is the temporary result of "Widen to <next>" (city -> region -> country -> Worldwide; no region goes straight to the country) and is cleared by "Back to my area". Every query reads `effectivePlaceProvider`. Search params come from `Place.searchParams` (city adds the centre lat/lng), listings from `Place.listingParams`.

**Search.** `SearchQuery` (q, sort, filters, place; value equality) is the key of `searchResultsProvider` (auto-dispose family of `PagedNotifier`), so changing anything is a new list, and facets come from `PagedState.meta`. Suggestions are requested only after the 300 ms debounce and for >= 2 chars; `buildSuggestionRows` fixes the order and always appends the `Search "<text>"` row. Recent searches (max 10, `AppPrefs`) exist only while signed in. Filter-visibility rules (200-option threshold, price ranges disabled not hidden, selected always visible, empty groups hidden) live in `search/domain/filter_visibility.dart`. Amenity / how-they-work / who-they-sell-to options are taken from the facets the server returns (the web lists are mock data), so a value the server does not know never shows.

**Business page.** Hours status and the `Shown in <city> time` note are computed on the device in the business's zone with the `timezone` package (`businesses/domain/hours.dart`); the note appears only when the device's UTC offset (now, January, July) differs from the listing's, never for an unknown zone. Home-based (`operatingModes` has `HOME_BASED`) or `showStreetPublicly == false`: area + city only, no pin, no map button. A plus code is never shown.

**Maps.** `MapPreview` shows address + "Open in Google Maps" always; `GoogleMap` mounts only after the consent button. Keys: see README "Google Maps". `AndroidManifest`/`build.gradle.kts` (placeholder + coarse location), `Info.plist` (`GMSApiKey`, location usage text), `AppDelegate.swift` and the iOS xcconfig files were edited for this.

**Shared pieces added.** `businessEngagementProvider` (`businesses/presentation/business_providers.dart`) is the Save/Follow state; other features invalidate it after changing saves. `ContactButtons` / `ContactUris`, `showPhotoViewer`, `MapPreview`, `PlaceChip` are reusable. Packages added: `timezone`, `share_plus`.

**Not done.** Add-to-calendar (needs a new native plugin); radius / area / include-other-cities filters; the web's per-kind listing filters (the API only honours q, place and sort); owner-only fields of the business payload; embedded map could not be run here (no emulator).

## Header, greeting and My business

* `core/routing/app_header.dart`: orange `AppHeader` (logo, bell with unread badge,
  sign out / sign in, menu) and `AppDrawer` (end drawer). `AppShell` hosts both, so the
  five tab roots no longer draw their own AppBar (titles are inline). Pushed screens keep
  their own app bars. The bottom bar floats with 12 px side margins; its labels ignore
  text scale above 1.0 so "Notifications" fits at 360 dp.
* Home starts with `GreetingBanner` (animated orange to white gradient, navy text,
  static under reduced motion). Tests that `pumpAndSettle` on Home must set
  `disableAnimations`.
* `/my-business` (protected): read-only owner summary from `GET /businesses/mine`,
  `/businesses/:id/stats`, `/requests/feed/unread`. Creating/editing, inbox and requests
  open the website (`/account/business/new`, `/account/business`, `/inbox`, `/requests`).

## Revision 2 (after phone testing)

* Header: menu icon is the AppBar `leading` (leftmost); drawer is `Scaffold.drawer`
  (opens from the left). Bell + sign out/in stay on the right.
* Greeting banner: solid brand-600 (#e86920), rounded bottom corners, no animation.
  White on it is 3.4:1 (AA for large/bold text; brand-500 is only 2.6:1). Right card
  shows real data only: unread count, Saved and My businesses counts ('–' while
  loading/on error); guests get a 'Join NAAMPATA' card. Stacks at large text scale.
* Home 'My businesses' section uses `myBusinessesProvider` (List<MyBusiness>). The
  backend `GET /businesses/mine` returns one owner view or null (`findFirst`), so the
  result is wrapped into a list; horizontal cards appear automatically if it ever
  returns several. Empty state opens SITE_URL/account/business/new.
* My business screen: fixed 150 cover, 72 dp overlapping avatar, equal-width stats grid,
  52 dp action buttons.

## Revision 3 (more phone testing)

* **Chat thread**: full-screen on the root navigator. `Scaffold(resizeToAvoidBottomInset)`
  + `Column(Expanded(reverse ListView, keyboardDismissBehavior: onDrag), composer)`; the
  composer is a pinned `SafeArea(top:false)` bar (1 to 4 lines, send always visible).
  Opens on the newest message and animates to it after a send. Own bubbles navy
  #112d4e right, others white with border left, timestamps `d MMM yyyy, HH:mm`.
* **Saved / Following freshness**: `savedProvider` / `followingProvider` are cached by the
  IndexedStack, so every mutation calls `invalidateEngagementLists(ref)`
  (`saved_providers.dart`) and the per-item providers; `SavedNotifier.remove/clearAll`
  and `FollowingNotifier.unfollow` also invalidate the item state. `AppShell` also
  invalidates them when the Saved tab is selected and on app resume (with
  `myBusinessProvider`; Home re-invalidates it when selected).
* **Back / exit**: `AppShell` wraps the Scaffold in `PopScope(canPop:false)`. Pushed
  screens are popped by their own navigators before the shell sees the event. In the
  shell: drawer open -> close it; non-Home tab -> `goBranch(0)`; Home -> "Exit NAAMPATA?"
  (Stay / Exit), Exit calls `SystemNavigator.pop()`. Never exits without the dialog.
* **Home redesign**: hero 30/w800, `SectionHeader(title, subtitle:)` (20/w700 navy,
  muted subtitle; used by other screens too), 56 dp search bar with orange button,
  white pill trending chips, 2-column category grid with tinted icon squares
  (`categoryIconFor`), horizontal post-kind cards. Headings use Plus Jakarta Sans via
  google_fonts (body stays Inter; plain fonts in tests).
* **Notification preferences** explain themselves (top note + a line per category).
* **Plans** `/plans` (root navigator; drawer, Profile and My business 'Plan' button):
  Free vs Paid text from the website, prices from public `GET /plans/prices?country=`
  (country = account country, else chosen place). Read-only: there is no store-receipt
  endpoint, so no purchase UI; a note says paid plans are bought in the app store.
* **List your business** opens `SITE_URL/account/business/new` externally; a note says
  the website asks you to sign in the first time.

## Chat photos

* A message has `text` (may be empty) and `imageUrl` (nullable). `ChatRepository.send(threadId, {text, imageUrl})` and
  `start(businessId, {text, imageUrl})` send only the fields that are set; text OR image is required
  (`ChatValidation.compose`). `imageUrl` always comes from `POST /uploads` (`ChatPhotoPicker`, `chat_photo.dart`:
  image_picker gallery/camera, `compressImageForUpload` to JPEG <= 5 MB, overridable via `chatPhotoPickerProvider`).
* Composer: attach button -> Gallery / Take a photo sheet, preview chip with remove above the field, Send enabled with
  only a photo. Denied permission shows a readable toast; iOS `Info.plist` has the camera/photo usage texts.
* Optimistic bubble shows the local bytes with a spinner while uploading; on failure it shows Retry/Delete. The uploaded
  URL is kept on the local message, so Retry does not upload twice. Polling merges by id, and a local photo whose URL
  already arrived from the server is hidden (`Conversation.all`), so photos never appear twice.
* Bubbles: `ChatBubbleImage` (cached_network_image, rounded, 4:3, max 70% width, tap = zoomable `showPhotoViewer`).
  The thread list shows 'Photo' with a camera icon when `lastMessage == 'Photo'`.
