import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../notifications/presentation/notifications_screen.dart' show notificationIcon;
import '../domain/settings_models.dart';
import 'settings_providers.dart';

/// `/settings/notifications`. In-app and email per category; ACCOUNT and
/// SECURITY are always on. There is no push channel (the backend has none).
class NotificationPrefsScreen extends ConsumerWidget {
  const NotificationPrefsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(notificationPrefsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Notification preferences')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(notificationPrefsProvider);
            try {
              await ref.read(notificationPrefsProvider.future);
            } catch (_) {}
          },
          child: AsyncValueView<List<NotificationPreference>>(
            value: value,
            onRetry: () => ref.invalidate(notificationPrefsProvider),
            isEmpty: (l) => l.isEmpty,
            emptyTitle: 'No preferences to show',
            emptyIcon: Icons.notifications_none_rounded,
            data: (list) => ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  'Choose how we tell you about each kind of update. Account and security messages are always on.',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: AppColors.muted),
                ),
                const SizedBox(height: 12),
                for (final p in list) ...[_PrefCard(pref: p), const SizedBox(height: 12)],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PrefCard extends ConsumerWidget {
  const _PrefCard({required this.pref});
  final NotificationPreference pref;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Future<void> change({bool? inApp, bool? email}) async {
      try {
        await ref
            .read(notificationPrefsProvider.notifier)
            .setPref(pref, inApp: inApp, email: email);
      } on ApiException catch (e) {
        if (context.mounted) AppToast.error(context, e);
      }
    }

    final locked = pref.locked;
    return AppCard(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ListTile(
            minTileHeight: 48,
            leading: Icon(notificationIcon(pref.category), color: AppColors.navy700),
            title: Text(pref.category.label, style: const TextStyle(fontWeight: FontWeight.w600)),
            subtitle: locked ? const Text('Always on') : null,
          ),
          SwitchListTile(
            title: const Text('In the app'),
            value: pref.inApp,
            onChanged: locked ? null : (v) => change(inApp: v),
          ),
          SwitchListTile(
            title: const Text('By email'),
            value: pref.email,
            onChanged: locked ? null : (v) => change(email: v),
          ),
        ],
      ),
    );
  }
}
