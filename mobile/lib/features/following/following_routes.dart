import 'package:go_router/go_router.dart';

/// `/following` is part of the Saved tab (Following segment).
final List<RouteBase> followingRoutes = <RouteBase>[
  GoRoute(path: '/following', redirect: (_, _) => '/saved?tab=following'),
];
