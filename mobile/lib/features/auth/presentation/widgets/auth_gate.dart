import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/routing/routes.dart';
import '../../../../shared/widgets/widgets.dart';
import '../auth_controller.dart';

/// Shows [child] only for signed-in users. Guests see [SignInPrompt]; an
/// unreachable stored session sees an offline retry; restoring shows a spinner.
///
/// ```dart
/// builder: (_, _) => const AuthGate(message: 'Sign in to see your saved list.', child: SavedScreen())
/// ```
class AuthGate extends ConsumerWidget {
  const AuthGate({
    super.key,
    required this.child,
    this.title = 'Sign in to continue',
    this.message,
  });

  final Widget child;
  final String title;
  final String? message;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authStateProvider);
    return switch (auth) {
      AuthAuthenticated() => child,
      AuthGuest() => SignInPrompt(title: title, message: message),
      AuthSessionOffline() => Scaffold(
        body: ErrorState(
          error: auth.reason,
          title: "Can't reach NAAMPATA",
          onRetry: () => ref.read(authControllerProvider.notifier).retryRestore(),
        ),
      ),
      AuthUnknown() => const Scaffold(body: LoadingView()),
    };
  }
}

/// Full-screen call to sign in or join; returns here afterwards.
class SignInPrompt extends StatelessWidget {
  const SignInPrompt({super.key, this.title = 'Sign in to continue', this.message});
  final String title;
  final String? message;

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.toString();
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 360),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Image.asset('assets/images/icon-mark.png', height: 56, semanticLabel: 'NAAMPATA'),
                  const SizedBox(height: 20),
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.w600),
                  ),
                  if (message != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      message!,
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                  ],
                  const SizedBox(height: 24),
                  AppButton(
                    label: 'Sign in',
                    onPressed: () => context.go(Routes.loginReturning(location)),
                  ),
                  const SizedBox(height: 12),
                  AppButton(
                    label: 'Join',
                    variant: AppButtonVariant.outline,
                    onPressed: () => context.go(Routes.registerReturning(location)),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
