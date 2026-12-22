import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/presentation/auth_controller.dart';
import 'routes.dart';

/// Per-route guard for routes OUTSIDE the conventional protected trees:
///
/// ```dart
/// GoRoute(path: '/reviews/new', redirect: requireSignIn, builder: ...)
/// ```
/// Guests are sent to `/login?returnTo=<this route>`.
String? requireSignIn(BuildContext context, GoRouterState state) {
  final auth = ProviderScope.containerOf(context).read(authControllerProvider).value;
  if (auth is AuthGuest) return Routes.loginReturning(state.uri.toString());
  return null;
}
