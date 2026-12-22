import 'package:go_router/go_router.dart';

import '../../core/routing/guards.dart';
import '../../core/routing/navigator_keys.dart';
import 'presentation/business_reviews_screen.dart';
import 'presentation/my_reviews_screen.dart';
import 'presentation/review_form_screen.dart';

/// Optional `extra` map keys: businessId, businessName (query params win).
String? _arg(GoRouterState s, String key) {
  final q = s.uri.queryParameters[key];
  if (q != null && q.isNotEmpty) return q;
  final extra = s.extra;
  if (extra is Map && extra[key] is String) return extra[key] as String;
  return null;
}

final List<RouteBase> reviewsRoutes = <RouteBase>[
  GoRoute(
    path: '/business/:slug/reviews',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => BusinessReviewsScreen(
      slug: state.pathParameters['slug']!,
      businessId: _arg(state, 'businessId'),
      businessName: _arg(state, 'businessName'),
    ),
  ),
  GoRoute(
    path: '/reviews/new',
    parentNavigatorKey: rootNavigatorKey,
    redirect: requireSignIn,
    builder: (context, state) => ReviewFormScreen(
      businessId: _arg(state, 'businessId'),
      listingId: _arg(state, 'listingId'),
      targetName: _arg(state, 'businessName') ?? _arg(state, 'listingTitle'),
    ),
  ),
  GoRoute(
    path: '/reviews/:id/edit',
    parentNavigatorKey: rootNavigatorKey,
    redirect: requireSignIn,
    builder: (context, state) => ReviewFormScreen(reviewId: state.pathParameters['id']!),
  ),
  GoRoute(
    path: '/account/reviews',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => const MyReviewsScreen(),
  ),
];
