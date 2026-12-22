import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/href_mapper.dart';
import '../domain/notification_models.dart';
import 'notifications_providers.dart';

IconData notificationIcon(NotificationCategory c) => switch (c) {
  NotificationCategory.account => Icons.person_outline_rounded,
  NotificationCategory.security => Icons.shield_outlined,
  NotificationCategory.reviews => Icons.star_outline_rounded,
  NotificationCategory.reports => Icons.flag_outlined,
  NotificationCategory.appeals => Icons.gavel_rounded,
  NotificationCategory.support => Icons.support_agent_rounded,
  NotificationCategory.business => Icons.storefront_outlined,
  NotificationCategory.listings => Icons.local_offer_outlined,
  NotificationCategory.marketing => Icons.campaign_outlined,
  NotificationCategory.system => Icons.info_outline_rounded,
};

/// Notifications tab (signed-in users; the route wraps it in `AuthGate`).
class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(notificationsProvider);
    final unreadOnly = ref.watch(notificationsUnreadOnlyProvider);
    final unreadCount = ref.watch(unreadNotificationsProvider);
    final notifier = ref.read(notificationsProvider.notifier);
    final hasUnreadLoaded = state.value?.items.any((n) => !n.read) ?? false;
    final canMarkAll = unreadCount > 0 || hasUnreadLoaded;

    Future<void> markAll() async {
      try {
        await notifier.markAllRead();
      } on ApiException catch (e) {
        if (context.mounted) AppToast.error(context, e);
      }
    }

    return Scaffold(
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Notifications',
                    style: Theme.of(context).textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.w700, color: AppColors.navy900),
                  ),
                ),
                TextButton(
                  onPressed: canMarkAll ? markAll : null,
                  child: const Text('Mark all read'),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Row(
              children: [
                ChoiceChip(
                  label: const Text('All'),
                  selected: !unreadOnly,
                  onSelected: (_) => ref.read(notificationsUnreadOnlyProvider.notifier).set(false),
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  label: const Text('Unread'),
                  selected: unreadOnly,
                  onSelected: (_) => ref.read(notificationsUnreadOnlyProvider.notifier).set(true),
                ),
              ],
            ),
          ),
          Expanded(
            child: PagedListView<AppNotification>(
              value: state,
              onRefresh: () async {
                await notifier.refresh();
                await ref.read(unreadNotificationsProvider.notifier).refresh();
              },
              onLoadMore: notifier.loadMore,
              padding: const EdgeInsets.all(16),
              emptyIcon: Icons.notifications_none_rounded,
              emptyTitle: unreadOnly ? "You're all caught up" : 'No notifications yet',
              emptyMessage: unreadOnly
                  ? 'Nothing unread. Switch to All to see older ones.'
                  : 'Replies, review updates and account news will show up here.',
              itemBuilder: (context, n, _) =>
                  NotificationTile(notification: n, onTap: () => _open(context, ref, n)),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _open(BuildContext context, WidgetRef ref, AppNotification n) async {
    final route = nativeRouteForHref(n.href);
    if (!n.read) {
      try {
        await ref.read(notificationsProvider.notifier).markRead(n.id);
      } on ApiException catch (e) {
        if (context.mounted) AppToast.error(context, e);
      }
    }
    if (route != null && context.mounted) context.push(route);
  }
}

class NotificationTile extends StatelessWidget {
  const NotificationTile({super.key, required this.notification, required this.onTap});
  final AppNotification notification;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final n = notification;
    final t = Theme.of(context).textTheme;
    final when = n.createdAt == null ? '' : relativeTime(n.createdAt!);
    return Semantics(
      label: '${n.read ? '' : 'Unread. '}${n.title}',
      child: AppCard(
        onTap: onTap,
        color: n.read ? AppColors.surface : AppColors.brand50,
        padding: const EdgeInsets.all(14),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: n.read ? AppColors.slate100 : AppColors.brand100,
                child: Icon(
                  notificationIcon(n.category),
                  size: 20,
                  color: n.read ? AppColors.muted : AppColors.brand700,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      n.title,
                      style: t.titleSmall?.copyWith(
                        fontWeight: n.read ? FontWeight.w500 : FontWeight.w700,
                      ),
                    ),
                    if (n.body.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        n.body,
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: t.bodyMedium?.copyWith(color: AppColors.slate700),
                      ),
                    ],
                    if (when.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(when, style: t.bodySmall?.copyWith(color: AppColors.muted)),
                    ],
                  ],
                ),
              ),
              if (!n.read)
                const Padding(
                  padding: EdgeInsets.only(left: 8, top: 6),
                  child: Icon(Icons.circle, size: 10, color: AppColors.brand500),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
