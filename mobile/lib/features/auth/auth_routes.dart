import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import 'domain/auth_models.dart';
import 'presentation/code_screen.dart';
import 'presentation/login_screen.dart';
import 'presentation/password_reset_screens.dart';
import 'presentation/register_screen.dart';
import 'presentation/splash_welcome_screens.dart';

/// Auth flow routes (the app shell with the 5 tabs lives in
/// `core/routing/app_shell.dart`; each tab's root comes from its feature).
final List<RouteBase> authRoutes = <RouteBase>[
  GoRoute(path: Routes.splash, builder: (context, state) => const SplashScreen()),
  GoRoute(path: Routes.welcome, builder: (context, state) => const WelcomeScreen()),
  GoRoute(
    path: Routes.login,
    builder: (context, state) => LoginScreen(
      returnTo: state.uri.queryParameters['returnTo'],
      notice: state.uri.queryParameters['notice'],
    ),
  ),
  GoRoute(
    path: Routes.register,
    builder: (context, state) => RegisterScreen(returnTo: state.uri.queryParameters['returnTo']),
  ),
  GoRoute(
    path: Routes.verify,
    // Without its arguments (e.g. app restored on this URL) go back to Join.
    redirect: (context, state) => state.extra is CodeScreenArgs ? null : Routes.register,
    builder: (context, state) => CodeScreen(args: state.extra! as CodeScreenArgs),
  ),
  GoRoute(path: Routes.forgotPassword, builder: (context, state) => const ForgotPasswordScreen()),
  GoRoute(
    path: Routes.resetPassword,
    redirect: (context, state) => state.extra is String ? null : Routes.forgotPassword,
    builder: (context, state) => NewPasswordScreen(resetToken: state.extra! as String),
  ),
];
