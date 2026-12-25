import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/auth_routes.dart';
import '../../features/auth/presentation/auth_controller.dart';
import '../../features/businesses/businesses_routes.dart';
import '../../features/chat/chat_routes.dart';
import '../../features/following/following_routes.dart';
import '../../features/home/home_routes.dart';
import '../../features/listings/listings_routes.dart';
import '../../features/maps/maps_routes.dart';
import '../../features/notifications/notifications_routes.dart';
import '../../features/plans/plans_routes.dart';
import '../../features/profile/profile_routes.dart';
import '../../features/requests/requests_routes.dart';
import '../../features/reviews/reviews_routes.dart';
import '../../features/saved/saved_routes.dart';
import '../../features/search/search_routes.dart';
import '../../features/settings/settings_routes.dart';
import '../../features/support/support_routes.dart';
import '../providers.dart';
import 'app_shell.dart';
import 'navigator_keys.dart';
import 'redirect.dart';
import 'routes.dart';

/// Assembles EVERY feature's routes. Feature agents only edit their own
/// `<feature>_routes.dart`; this file should not need to change.
///
/// * Tab branches (home, search, saved, notifications, profile) render inside
///   the bottom-navigation shell.
/// * Every other list is spread at the top level (root navigator): those
///   pages are full-screen and cover the bottom navigation.
final appRouterProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.onDispose(refresh.dispose);
  ref.listen(authControllerProvider, (_, _) => refresh.value++);

  final router = GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: Routes.splash,
    refreshListenable: refresh,
    // Read the controller directly: derived providers may not have been
    // invalidated yet when the listener above triggers the redirect.
    redirect: (context, state) => appRedirect(
      ref.read(authControllerProvider).value ?? const AuthUnknown(),
      state.uri,
      onboardingSeen: ref.read(appPrefsProvider).onboardingSeen,
    ),
    routes: [
      ...authRoutes,
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => AppShell(navigationShell: shell),
        branches: [
          StatefulShellBranch(routes: homeRoutes),
          StatefulShellBranch(routes: searchRoutes),
          StatefulShellBranch(routes: savedRoutes),
          StatefulShellBranch(routes: notificationsRoutes),
          StatefulShellBranch(routes: profileRoutes),
        ],
      ),
      ...businessesRoutes,
      ...listingsRoutes,
      ...reviewsRoutes,
      ...supportRoutes,
      ...followingRoutes,
      ...requestsRoutes,
      ...chatRoutes,
      ...mapsRoutes,
      ...plansRoutes,
      ...settingsRoutes,
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
