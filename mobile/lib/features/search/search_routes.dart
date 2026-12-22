import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import 'presentation/search_screen.dart';

/// Routes of the `search` feature: the Search tab root. (The category browse
/// screen is registered in `businesses_routes.dart`: a full-screen route cannot
/// live inside a tab branch.)
final List<RouteBase> searchRoutes = <RouteBase>[
  GoRoute(
    path: Routes.search,
    builder: (context, state) {
      final qp = state.uri.queryParameters;
      return SearchScreen(
        initialQuery: qp['q'],
        categoryId: qp['categoryId'],
        categoryName: qp['categoryName'],
        focus: qp['focus'] == '1',
      );
    },
  ),
];
