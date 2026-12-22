import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../auth/presentation/widgets/auth_gate.dart';
import 'presentation/saved_screen.dart';

/// Saved tab root (segmented Saved | Following). `/saved?tab=following`
/// opens the Following segment.
final List<RouteBase> savedRoutes = <RouteBase>[
  GoRoute(
    path: Routes.saved,
    builder: (context, state) => AuthGate(
      message: 'Sign in to see your saved.',
      child: SavedScreen(
        initialTab: state.uri.queryParameters['tab'] == 'following'
            ? SavedTab.following
            : SavedTab.saved,
      ),
    ),
  ),
];
