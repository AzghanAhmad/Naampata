import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import 'presentation/home_screen.dart';

/// Routes of the `home` feature (tab root).
final List<RouteBase> homeRoutes = <RouteBase>[
  GoRoute(path: Routes.home, builder: (context, state) => const HomeScreen()),
];
