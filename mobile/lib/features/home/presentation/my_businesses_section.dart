import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../businesses/domain/my_business_models.dart';
import '../../businesses/presentation/my_business_providers.dart';
import '../../businesses/presentation/my_business_screen.dart';
import '../../profile/presentation/url_opener.dart';

/// Home: every business the signed-in user runs, above the hero title.
/// Hidden for guests.
class MyBusinessesSection extends ConsumerWidget {
  const MyBusinessesSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(currentUserProvider) == null) return const SizedBox.shrink();
    final t = Theme.of(context).textTheme;
    final list = ref.watch(myBusinessesProvider);
    final empty = list.maybeWhen(data: (l) => l.isEmpty, orElse: () => false);
    return Padding(
      key: const Key('my-businesses-section'),
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'My businesses',
                  style: t.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                ),
              ),
              if (!empty)
                TextButton(
                  key: const Key('my-businesses-manage'),
                  onPressed: () => context.push('/my-business'),
                  child: const Text('Manage'),
                ),
            ],
          ),
          const SizedBox(height: 4),
          list.when(
            loading: () =>
                const Skeleton(key: Key('my-businesses-loading'), height: 88, radius: 16),
            error: (e, _) => Row(
              children: [
                Expanded(child: Text(friendlyError(e), style: t.bodyMedium)),
                TextButton(
                  key: const Key('my-businesses-retry'),
                  onPressed: () => ref.invalidate(myBusinessProvider),
                  child: const Text('Retry'),
                ),
              ],
            ),
            data: (items) => items.isEmpty
                ? AppCard(
                    key: const Key('my-businesses-empty'),
                    onTap: () async {
                      final site = ref.read(appConfigProvider).siteUrl;
                      await ref.read(urlOpenerProvider)(Uri.parse('$site$siteCreateBusinessPath'));
                    },
                    child: const Row(
                      children: [
                        Icon(Icons.add_business_outlined, color: AppColors.brand600),
                        SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'List your business',
                                style: TextStyle(fontWeight: FontWeight.w700),
                              ),
                              Text(
                                'You will be asked to sign in on the website the first time.',
                                key: Key('list-business-note'),
                                style: TextStyle(color: AppColors.muted, fontSize: 12.5),
                              ),
                            ],
                          ),
                        ),
                        Icon(Icons.open_in_new_rounded, color: AppColors.muted, size: 18),
                      ],
                    ),
                  )
                : _Cards(items: items),
          ),
        ],
      ),
    );
  }
}

class _Cards extends StatelessWidget {
  const _Cards({required this.items});
  final List<MyBusiness> items;

  @override
  Widget build(BuildContext context) {
    if (items.length == 1) return _BusinessCard(business: items.first);
    final w = MediaQuery.sizeOf(context).width;
    return SizedBox(
      height: 112,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: items.length,
        separatorBuilder: (_, _) => const SizedBox(width: 12),
        itemBuilder: (_, i) => SizedBox(
          width: w * 0.78,
          child: _BusinessCard(business: items[i]),
        ),
      ),
    );
  }
}

class _BusinessCard extends StatelessWidget {
  const _BusinessCard({required this.business});
  final MyBusiness business;

  @override
  Widget build(BuildContext context) {
    final b = business;
    return AppCard(
      key: Key('my-business-${b.id}'),
      onTap: () => context.push('/my-business'),
      child: Row(
        children: [
          ClipOval(
            child: SizedBox(
              width: 48,
              height: 48,
              child: NetworkImageBox(
                url: b.logoUrl,
                width: 48,
                height: 48,
                radius: 24,
                fallbackIcon: Icons.storefront_outlined,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  b.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    AppBadge(businessStatusLabel(b.status), tone: statusTone(b.status), dot: true),
                    AppBadge(
                      b.isPaid ? 'PAID' : 'FREE',
                      tone: b.isPaid ? BadgeTone.brand : BadgeTone.neutral,
                    ),
                    Text(
                      b.ratingCount > 0 ? ratingText(b.ratingAverage, b.ratingCount) : 'No reviews',
                      style: const TextStyle(fontSize: 12, color: AppColors.muted),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
