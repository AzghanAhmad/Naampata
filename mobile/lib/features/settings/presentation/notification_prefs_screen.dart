import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../notifications/presentation/notifications_screen.dart' show notificationIcon;
import '../../notifications/domain/notification_models.dart';
import '../domain/settings_models.dart';
import 'settings_providers.dart';

/// Plain-words description shown under each category.
String notificationCategoryDescription(NotificationCategory c) => switch (c) {
  NotificationCategory.account => 'Sign-in, your profile and anything about your account.',
  NotificationCategory.security => 'Password changes and sign-ins from new devices.',
  NotificationCategory.reviews => 'New reviews on your business and replies to yours.',
  NotificationCategory.reports => 'Updates on reports you sent or that were made about you.',
  NotificationCategory.appeals => 'Decisions on appeals you filed.',
  NotificationCategory.support => 'Replies to your support tickets.',
  NotificationCategory.business => 'Approval and status changes for your business page.',
  NotificationCategory.listings => 'Offers, events and other posts you follow or have posted.',
  NotificationCategory.marketing => 'Tips, news and promotions from NAAMPATA.',
  NotificationCategory.system => 'Maintenance and service announcements.',
};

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
                  "Choose how NAAMPATA contacts you: in the app (the bell) and by email, for each type of update. Account and security messages can't be turned off.",
                  key: const Key('prefs-explainer'),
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
            subtitle: Text(
              locked
                  ? '${notificationCategoryDescription(pref.category)} Always on.'
                  : notificationCategoryDescription(pref.category),
            ),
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
