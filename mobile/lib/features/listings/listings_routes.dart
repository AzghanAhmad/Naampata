import 'package:go_router/go_router.dart';

import '../../core/routing/navigator_keys.dart';
import 'domain/listing_models.dart';
import 'presentation/listing_screen.dart';
import 'presentation/listings_screen.dart';

/// Offers / events / auctions / opportunities (full-screen routes).
final List<RouteBase> listingsRoutes = <RouteBase>[
  GoRoute(
    path: '/listings',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => ListingsScreen(
      initialKind: ListingKind.parse(state.uri.queryParameters['kind']) ?? ListingKind.offer,
    ),
  ),
  GoRoute(
    path: '/listing/:id',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => ListingScreen(id: state.pathParameters['id']!),
  ),
];
