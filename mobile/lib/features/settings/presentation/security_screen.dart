import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/settings_models.dart';
import 'settings_providers.dart';

/// `/settings/security`: where you are signed in. End one session or sign out
/// everywhere.
class SecurityScreen extends ConsumerWidget {
  const SecurityScreen({super.key});

  Future<void> _end(BuildContext context, WidgetRef ref, SessionInfo s) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Sign out this device?',
      message: s.device,
      confirmLabel: 'Sign out',
      destructive: true,
    );
    if (!ok) return;
    try {
      await ref.read(settingsRepositoryProvider).endSession(s.id);
      ref.invalidate(sessionsProvider);
      if (context.mounted) AppToast.show(context, 'Device signed out.');
    } on ApiException catch (e) {
      if (context.mounted) AppToast.error(context, e);
    }
  }

  Future<void> _everywhere(BuildContext context, WidgetRef ref) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Sign out everywhere?',
      message: 'This signs you out on every device, including this one.',
      confirmLabel: 'Sign out everywhere',
      destructive: true,
    );
    if (!ok) return;
    try {
      await ref.read(authControllerProvider.notifier).signOutEverywhere();
    } on ApiException catch (e) {
      if (context.mounted) AppToast.error(context, e);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(sessionsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Where you are signed in')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(sessionsProvider);
            try {
              await ref.read(sessionsProvider.future);
            } catch (_) {}
          },
          child: AsyncValueView<List<SessionInfo>>(
            value: value,
            onRetry: () => ref.invalidate(sessionsProvider),
            isEmpty: (l) => l.isEmpty,
            emptyTitle: 'No active sessions',
            emptyIcon: Icons.devices_rounded,
            data: (list) => ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              children: [
                for (final s in list) ...[
                  _SessionCard(session: s, onEnd: () => _end(context, ref, s)),
                  const SizedBox(height: 12),
                ],
                const SizedBox(height: 8),
                AppButton(
                  label: 'Sign out everywhere',
                  icon: Icons.logout_rounded,
                  variant: AppButtonVariant.danger,
                  onPressed: () => _everywhere(context, ref),
                ),
                if (ref.watch(currentUserProvider)?.hasPassword ?? false) ...[
                  const SizedBox(height: 12),
                  AppButton(
                    label: 'Change password',
                    variant: AppButtonVariant.outline,
                    onPressed: () => context.push('/settings/password'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SessionCard extends StatelessWidget {
  const _SessionCard({required this.session, required this.onEnd});
  final SessionInfo session;
  final VoidCallback onEnd;

  @override
  Widget build(BuildContext context) {
    final s = session;
    final used = s.lastUsedAt ?? s.createdAt;
    return AppCard(
      child: Row(
        children: [
          const Icon(Icons.smartphone_rounded, color: AppColors.navy700),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(s.device, style: const TextStyle(fontWeight: FontWeight.w600)),
                if (used != null)
                  Text(
                    'Last active ${relativeTime(used)}',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
                  ),
                if (s.ipAddress != null && s.ipAddress!.isNotEmpty)
                  Text(
                    s.ipAddress!,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
                  ),
                if (s.current) ...[
                  const SizedBox(height: 6),
                  const AppBadge('This device', tone: BadgeTone.success),
                ],
              ],
            ),
          ),
          if (!s.current) TextButton(onPressed: onEnd, child: const Text('Sign out')),
        ],
      ),
    );
  }
}
