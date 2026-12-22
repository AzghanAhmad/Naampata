import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../saved/presentation/saved_providers.dart';
import '../domain/following_models.dart';

class FollowingList extends ConsumerWidget {
  const FollowingList({super.key});

  Future<void> _unfollow(BuildContext context, WidgetRef ref, FollowedBusiness b) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Unfollow ${b.name}?',
      message: 'You will stop hearing about their new offers and events.',
      confirmLabel: 'Unfollow',
      destructive: true,
    );
    if (!ok || !context.mounted) return;
    try {
      await ref.read(followingProvider.notifier).unfollow(b);
    } catch (e) {
      if (context.mounted) AppToast.error(context, e);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    return RefreshIndicator(
      onRefresh: ref.read(followingProvider.notifier).refresh,
      child: AsyncValueView<List<FollowedBusiness>>(
        value: ref.watch(followingProvider),
        onRetry: () => ref.invalidate(followingProvider),
        isEmpty: (l) => l.isEmpty,
        emptyTitle: "You're not following anyone yet",
        emptyMessage: 'Follow a business to hear about its new offers, events and auctions.',
        emptyIcon: Icons.notifications_none_rounded,
        emptyActionLabel: 'Find businesses',
        onEmptyAction: () => context.go(Routes.search),
        data: (items) => ListView.separated(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          itemCount: items.length + 1,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (context, i) {
            if (i == 0) {
              return Text(
                "You'll hear about new offers, events and auctions from these businesses. They can see that you follow them.",
                style: t.bodySmall?.copyWith(color: AppColors.muted),
              );
            }
            final b = items[i - 1];
            final route = b.route;
            return AppCard(
              padding: const EdgeInsets.all(12),
              onTap: route == null ? null : () => context.push(route),
              child: Row(
                children: [
                  AppAvatar(imageUrl: b.logoUrl, name: b.name, size: 48),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          b.name,
                          style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        if (b.subtitle.isNotEmpty)
                          Text(
                            b.subtitle,
                            style: t.bodySmall?.copyWith(color: AppColors.muted),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                      ],
                    ),
                  ),
                  TextButton(
                    onPressed: () => _unfollow(context, ref, b),
                    style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                    child: const Text('Unfollow'),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
