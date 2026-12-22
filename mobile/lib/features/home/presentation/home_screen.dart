import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../maps/presentation/place_widgets.dart';
import '../../search/data/search_repository.dart';
import '../../search/domain/category.dart';
import '../../search/domain/suggestions.dart';
import '../../businesses/presentation/my_business_providers.dart';
import 'greeting_banner.dart';
import 'my_businesses_section.dart';

/// Home tab: hero, search entry, place, trending, category tiles, posts.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final categories = ref.watch(categoriesProvider);
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(categoriesProvider);
            ref.invalidate(myBusinessProvider);
            try {
              await ref.read(categoriesProvider.future);
            } catch (_) {
              // shown in the categories section
            }
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.only(bottom: 24),
            children: [
              const GreetingBanner(),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const MyBusinessesSection(),
                    Text(
                      'Find local businesses near you',
                      style: t.headlineMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy900,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Semantics(
                      button: true,
                      label: 'Search businesses',
                      child: InkWell(
                        key: const Key('home-search'),
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => context.go('${Routes.search}?focus=1'),
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 52),
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: AppColors.line),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.search_rounded, color: AppColors.muted),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  'Search for a business or service',
                                  style: t.bodyLarge?.copyWith(color: AppColors.placeholder),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Align(alignment: Alignment.centerLeft, child: PlaceChip()),
                    const ViewingBanner(),
                    const SizedBox(height: 16),
                    Text('Trending', style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 0,
                      children: [
                        for (final s in kTrendingSearches)
                          ActionChip(
                            label: Text(s),
                            materialTapTargetSize: MaterialTapTargetSize.padded,
                            onPressed: () =>
                                context.go('${Routes.search}?q=${Uri.encodeQueryComponent(s)}'),
                          ),
                      ],
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'Browse by category',
                      style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    categories.when(
                      loading: () => const _TilesSkeleton(),
                      error: (e, _) => AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              "Couldn't load categories",
                              style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600),
                            ),
                            const SizedBox(height: 4),
                            Text(friendlyError(e), style: t.bodyMedium),
                            const SizedBox(height: 12),
                            AppButton(
                              label: 'Try again',
                              variant: AppButtonVariant.outline,
                              expand: false,
                              onPressed: () => ref.invalidate(categoriesProvider),
                            ),
                          ],
                        ),
                      ),
                      data: (tree) => _CategoryGrid(tiles: tree.homeTiles()),
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'Offers, events and more',
                      style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    const _PostKinds(),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CategoryGrid extends StatelessWidget {
  const _CategoryGrid({required this.tiles});
  final List<CategoryNode> tiles;

  @override
  Widget build(BuildContext context) {
    if (tiles.isEmpty) {
      return const EmptyState(
        title: 'No categories yet',
        message: 'Pull down to refresh, or use the search box.',
        icon: Icons.category_outlined,
      );
    }
    return GridView.count(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      crossAxisCount: 2,
      mainAxisSpacing: 8,
      crossAxisSpacing: 8,
      childAspectRatio: 2.6,
      children: [
        for (final c in tiles)
          AppCard(
            key: Key('category-${c.id}'),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            onTap: () => context.go(
              '${Routes.search}?categoryId=${Uri.encodeQueryComponent(c.id)}'
              '&categoryName=${Uri.encodeQueryComponent(c.name)}',
            ),
            child: Row(
              children: [
                const Icon(Icons.category_outlined, color: AppColors.brand600),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    c.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.bodyMedium
                        ?.copyWith(fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _TilesSkeleton extends StatelessWidget {
  const _TilesSkeleton();

  @override
  Widget build(BuildContext context) => GridView.count(
    shrinkWrap: true,
    physics: const NeverScrollableScrollPhysics(),
    crossAxisCount: 2,
    mainAxisSpacing: 8,
    crossAxisSpacing: 8,
    childAspectRatio: 2.6,
    children: List.generate(6, (_) => const Skeleton(height: 60, radius: 12)),
  );
}

class _PostKinds extends StatelessWidget {
  const _PostKinds();

  @override
  Widget build(BuildContext context) {
    const items = <(String, String, IconData, String)>[
      ('Offers', 'OFFER', Icons.local_offer_outlined, 'Deals from local businesses'),
      ('Events', 'EVENT', Icons.event_outlined, 'Things happening near you'),
      ('Auctions', 'AUCTION', Icons.gavel_rounded, 'Auctions run by businesses'),
      ('Opportunities', 'OPPORTUNITY', Icons.handshake_outlined, 'Franchise, partners and more'),
    ];
    return Column(
      children: [
        for (final (title, kind, icon, sub) in items)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              key: Key('kind-$kind'),
              onTap: () => context.push('/listings?kind=$kind'),
              child: Row(
                children: [
                  Icon(icon, color: AppColors.navy700),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: Theme.of(context).textTheme.titleSmall
                              ?.copyWith(fontWeight: FontWeight.w600),
                        ),
                        Text(
                          sub,
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: AppColors.muted),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
