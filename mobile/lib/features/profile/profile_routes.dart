import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import 'presentation/edit_profile_screen.dart';
import 'presentation/profile_screen.dart';

/// Routes of the `profile` feature. The tab root is public (guests see a
/// sign-in card and the public links); everything below it needs sign-in
/// (`/profile/*` is a protected tree). `edit` keeps the tab bar (go_router
/// refuses a root-navigator sub-route inside a shell branch).
final List<RouteBase> profileRoutes = <RouteBase>[
  GoRoute(
    path: Routes.profile,
    builder: (context, state) => const ProfileScreen(),
    routes: [GoRoute(path: 'edit', builder: (context, state) => const EditProfileScreen())],
  ),
];
