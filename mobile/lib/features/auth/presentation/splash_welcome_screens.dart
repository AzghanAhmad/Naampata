import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/providers.dart';
import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import 'auth_controller.dart';

/// Shown while the session is restored. If a stored session could not be
/// verified because we are offline, offers Retry or browsing as a guest
/// (the session is kept, never wiped on network trouble).
class SplashScreen extends ConsumerWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authStateProvider);
    return Scaffold(
      backgroundColor: AppColors.surface,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Image.asset('assets/images/logo.png', width: 220, semanticLabel: 'NAAMPATA'),
                const SizedBox(height: 32),
                if (auth is AuthSessionOffline) ...[
                  ErrorStateInline(error: auth.reason),
                  const SizedBox(height: 16),
                  AppButton(
                    label: 'Try again',
                    onPressed: () => ref.read(authControllerProvider.notifier).retryRestore(),
                  ),
                  const SizedBox(height: 8),
                  AppButton(
                    label: 'Browse without signing in',
                    variant: AppButtonVariant.ghost,
                    onPressed: () => context.go(Routes.home),
                  ),
                ] else
                  const SizedBox(
                    width: 28,
                    height: 28,
                    child: CircularProgressIndicator(strokeWidth: 3, color: AppColors.brand500),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Compact error text used on the splash.
class ErrorStateInline extends StatelessWidget {
  const ErrorStateInline({super.key, required this.error});
  final Object? error;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      const Icon(Icons.wifi_off_rounded, color: AppColors.muted, size: 36),
      const SizedBox(height: 8),
      const Text(
        "We couldn't reach NAAMPATA. You are still signed in; try again when you are back online.",
        textAlign: TextAlign.center,
      ),
    ],
  );
}

/// First-launch screen for guests (shown once).
class WelcomeScreen extends ConsumerWidget {
  const WelcomeScreen({super.key});

  Future<void> _continue(BuildContext context, WidgetRef ref, String route) async {
    await ref.read(appPrefsProvider).setOnboardingSeen();
    if (context.mounted) context.go(route);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    backgroundColor: AppColors.brand50,
    body: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Spacer(),
            Center(
              child: Image.asset('assets/images/logo.png', width: 240, semanticLabel: 'NAAMPATA'),
            ),
            const SizedBox(height: 32),
            Text(
              'Find local businesses near you',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineMedium
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 12),
            const Text(
              'Search, compare, call and chat. Join to save your favourites and post Requests.',
              textAlign: TextAlign.center,
            ),
            const Spacer(),
            AppButton(label: 'Join', onPressed: () => _continue(context, ref, Routes.register)),
            const SizedBox(height: 12),
            AppButton(
              label: 'Sign in',
              variant: AppButtonVariant.outline,
              onPressed: () => _continue(context, ref, Routes.login),
            ),
            const SizedBox(height: 4),
            AppButton(
              label: 'Browse without an account',
              variant: AppButtonVariant.ghost,
              onPressed: () => _continue(context, ref, Routes.home),
            ),
          ],
        ),
      ),
    ),
  );
}
