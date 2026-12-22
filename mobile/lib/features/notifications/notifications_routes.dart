import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../auth/presentation/widgets/auth_gate.dart';
import 'presentation/notifications_screen.dart';

/// Routes of the `notifications` feature: the tab root. Guests see a sign-in
/// prompt (`AuthGate`).
final List<RouteBase> notificationsRoutes = <RouteBase>[
  GoRoute(
    path: Routes.notifications,
    builder: (context, state) =>
        const AuthGate(message: 'Sign in to see your notifications.', child: NotificationsScreen()),
  ),
];
