import 'package:go_router/go_router.dart';

import '../../core/routing/navigator_keys.dart';
import '../search/presentation/category_screen.dart';
import 'presentation/business_screen.dart';
import 'presentation/my_business_screen.dart';

/// Public business page. `/business/:slug/reviews` belongs to the reviews
/// feature; `/chat/new` and `/report` to chat and support.
final List<RouteBase> businessesRoutes = <RouteBase>[
  GoRoute(
    path: '/my-business',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => const MyBusinessScreen(),
  ),
  GoRoute(
    path: '/business/:slug',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => BusinessScreen(slug: state.pathParameters['slug']!),
  ),
  GoRoute(
    path: '/category/:id',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => CategoryScreen(
      categoryId: state.pathParameters['id']!,
      name: state.uri.queryParameters['name'],
    ),
  ),
];
