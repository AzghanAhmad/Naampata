/// Canonical paths owned by core/auth. Feature agents use their own literals
/// for routes inside their folder, following the conventions in
/// docs/architecture.md (tab roots below; sub-routes nest under them).
abstract final class Routes {
  // Auth flow
  static const splash = '/splash';
  static const welcome = '/welcome';
  static const login = '/login';
  static const register = '/register';
  static const verify = '/verify';
  static const forgotPassword = '/forgot-password';
  static const resetPassword = '/reset-password';

  // Bottom-navigation tab roots
  static const home = '/home';
  static const search = '/search';
  static const saved = '/saved';
  static const notifications = '/notifications';
  static const profile = '/profile';

  static const tabRoots = [home, search, saved, notifications, profile];

  /// `/login?returnTo=<current location>`
  static String loginReturning(String location) =>
      '$login?returnTo=${Uri.encodeComponent(location)}';

  static String registerReturning(String location) =>
      '$register?returnTo=${Uri.encodeComponent(location)}';
}
