import 'package:go_router/go_router.dart';

import '../../core/routing/navigator_keys.dart';
import 'presentation/plans_screen.dart';

/// `/plans`: public read-only Free vs Paid comparison (full screen).
final List<RouteBase> plansRoutes = <RouteBase>[
  GoRoute(
    path: '/plans',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => const PlansScreen(),
  ),
];
