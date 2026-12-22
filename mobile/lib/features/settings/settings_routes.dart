import 'package:go_router/go_router.dart';

import 'presentation/activity_screen.dart';
import 'presentation/change_password_screen.dart';
import 'presentation/data_screens.dart';
import 'presentation/notification_prefs_screen.dart';
import 'presentation/security_screen.dart';
import 'presentation/settings_screen.dart';

/// `/settings` and its sub-pages. The whole `/settings` tree is protected by
/// the router redirect (sign-in required).
final List<RouteBase> settingsRoutes = <RouteBase>[
  GoRoute(
    path: '/settings',
    builder: (context, state) => const SettingsScreen(),
    routes: [
      GoRoute(path: 'password', builder: (_, _) => const ChangePasswordScreen()),
      GoRoute(path: 'notifications', builder: (_, _) => const NotificationPrefsScreen()),
      GoRoute(path: 'security', builder: (_, _) => const SecurityScreen()),
      GoRoute(path: 'activity', builder: (_, _) => const ActivityScreen()),
      GoRoute(path: 'data', builder: (_, _) => const DownloadDataScreen()),
      GoRoute(path: 'delete', builder: (_, _) => const DeleteAccountScreen()),
    ],
  ),
];
