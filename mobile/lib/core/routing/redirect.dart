import '../../features/auth/presentation/auth_controller.dart';
import 'routes.dart';

/// Paths whose whole subtree needs a signed-in user. The tab roots
/// (`/saved`, `/notifications`, `/profile`) stay reachable for guests: those
/// screens show a sign-in prompt instead (see `AuthGate`). Everything BELOW a
/// root (`/profile/edit`) is protected.
const List<String> protectedTrees = [
  '/saved',
  '/notifications',
  '/profile',
  '/following',
  '/requests',
  '/chat',
  '/messages',
  '/settings',
  '/my-reviews',
  '/account',
  '/my-business',
  '/support/tickets',
];

bool isProtectedPath(String path) {
  for (final tree in protectedTrees) {
    if (path.startsWith('$tree/')) return true;
    if (path == tree && !Routes.tabRoots.contains(tree)) return true;
  }
  return false;
}

const _authFlowPaths = {
  Routes.login,
  Routes.register,
  Routes.welcome,
  Routes.verify,
  Routes.forgotPassword,
  Routes.resetPassword,
};

/// Only same-app absolute paths may be used as a return target.
String safeReturnTo(String? value) {
  if (value == null || value.isEmpty) return Routes.home;
  if (!value.startsWith('/') || value.startsWith('//')) return Routes.home;
  return value;
}

/// Global redirect (pure, unit-testable).
String? appRedirect(AuthState auth, Uri uri, {required bool onboardingSeen}) {
  final path = uri.path;

  if (auth is AuthUnknown) {
    if (path == Routes.splash) return null;
    return '${Routes.splash}?from=${Uri.encodeComponent(uri.toString())}';
  }

  if (path == Routes.splash) {
    if (auth is AuthSessionOffline) return null; // splash shows Retry
    if (auth is AuthGuest && !onboardingSeen) return Routes.welcome;
    return safeReturnTo(uri.queryParameters['from']);
  }

  if (auth is AuthAuthenticated && _authFlowPaths.contains(path)) {
    return safeReturnTo(uri.queryParameters['returnTo']);
  }

  if (isProtectedPath(path)) {
    if (auth is AuthGuest) return Routes.loginReturning(uri.toString());
    if (auth is AuthSessionOffline) {
      return '${Routes.splash}?from=${Uri.encodeComponent(uri.toString())}';
    }
  }
  return null;
}
