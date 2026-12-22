import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../businesses/presentation/my_business_providers.dart';
import '../../notifications/presentation/notifications_providers.dart';
import '../../saved/presentation/saved_providers.dart';

/// Banner colour: brand-600 (#e86920). White on it is 3.4:1, which passes
/// WCAG AA for large/bold text (>= 3:1); brand-500 would only give 2.6:1.
/// All banner text is bold and >= 16sp (the name is 26sp).
const greetingBannerColor = AppColors.brand600;

/// 'Good Morning' (<12), 'Good Afternoon' (<17), else 'Good Evening'.
String timeGreeting(DateTime now) => now.hour < 12
    ? 'Good Morning'
    : now.hour < 17
    ? 'Good Afternoon'
    : 'Good Evening';

/// Solid orange block under the header: greeting + name on the left, a white
/// info card on the right (unread notifications, saved, my businesses).
class GreetingBanner extends ConsumerWidget {
  const GreetingBanner({super.key, this.now});

  /// Injectable clock for tests.
  final DateTime? now;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final signedIn = user != null;
    final name = signedIn && user.displayName.trim().isNotEmpty
        ? user.displayName.trim()
        : 'Welcome';
    final left = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          timeGreeting(now ?? DateTime.now()),
          key: const Key('greeting-time'),
          style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 4),
        Text(
          name,
          key: const Key('greeting-name'),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 26,
            height: 1.15,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          signedIn ? 'Welcome back to NAAMPATA' : 'Find local businesses near you',
          key: const Key('greeting-text'),
          style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600),
        ),
      ],
    );
    final card = signedIn ? const _MemberCard() : const _GuestCard();
    return Container(
      key: const Key('greeting-banner'),
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: const BoxDecoration(
        color: greetingBannerColor,
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(24)),
      ),
      child: LayoutBuilder(
        builder: (context, c) {
          final big = MediaQuery.textScalerOf(context).scale(16) / 16 > 1.6;
          if (big || c.maxWidth < 300) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                left,
                const SizedBox(height: 16),
                ConstrainedBox(constraints: const BoxConstraints(minHeight: 150), child: card),
              ],
            );
          }
          return ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 150),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    flex: 6,
                    child: Align(alignment: Alignment.centerLeft, child: left),
                  ),
                  const SizedBox(width: 12),
                  Expanded(flex: 4, child: card),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _CardShell extends StatelessWidget {
  const _CardShell({required this.child, this.onTap});
  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    elevation: 4,
    shadowColor: Colors.black38,
    borderRadius: BorderRadius.circular(16),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Center(child: child),
      ),
    ),
  );
}

class _MemberCard extends ConsumerWidget {
  const _MemberCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(unreadNotificationsProvider);
    final saved = ref.watch(savedProvider);
    final mine = ref.watch(myBusinessesProvider);
    String stat(AsyncValue<List<Object?>> v) =>
        v.maybeWhen(data: (l) => '${l.length}', orElse: () => '–');
    return Semantics(
      button: true,
      label: 'Open notifications',
      child: _CardShell(
        onTap: () => context.go(Routes.notifications),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                '$unread',
                key: const Key('greeting-unread'),
                style: const TextStyle(
                  fontSize: 34,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy900,
                ),
              ),
            ),
            const Text(
              'unread notifications',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: AppColors.muted),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: _Mini(
                    key: const Key('greeting-saved'),
                    value: stat(saved),
                    label: 'Saved',
                  ),
                ),
                Expanded(
                  child: _Mini(
                    key: const Key('greeting-mine'),
                    value: stat(mine),
                    label: 'My businesses',
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Mini extends StatelessWidget {
  const _Mini({super.key, required this.value, required this.label});
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(
        value,
        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy900),
      ),
      FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(label, style: const TextStyle(fontSize: 11, color: AppColors.muted)),
      ),
    ],
  );
}

class _GuestCard extends StatelessWidget {
  const _GuestCard();

  @override
  Widget build(BuildContext context) => _CardShell(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(
            'Join NAAMPATA',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.navy900),
          ),
        ),
        const SizedBox(height: 10),
        FilledButton(
          key: const Key('greeting-signin'),
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.brand700,
            minimumSize: const Size(0, 44),
          ),
          onPressed: () => context.go(Routes.loginReturning(Routes.home)),
          child: const Text('Sign in'),
        ),
      ],
    ),
  );
}
