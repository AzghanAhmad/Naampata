import 'package:go_router/go_router.dart';

import '../../core/routing/navigator_keys.dart';
import 'presentation/request_form_screen.dart';
import 'presentation/requests_screen.dart';

/// `/requests` is protected by the router (`protectedTrees`).
/// `/requests/new` must stay declared before any `/requests/:id` route.
final List<RouteBase> requestsRoutes = <RouteBase>[
  GoRoute(
    path: '/requests',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => const RequestsScreen(),
  ),
  GoRoute(
    path: '/requests/new',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => RequestFormScreen(fromId: state.uri.queryParameters['from']),
  ),
  GoRoute(
    path: '/requests/:id/edit',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => RequestFormScreen(editId: state.pathParameters['id']),
  ),
];
