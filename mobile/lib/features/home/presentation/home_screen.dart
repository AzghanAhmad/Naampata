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

/// Soft tints (background, foreground) cycled over category tiles.
const _tints = <(Color, Color)>[
  (AppColors.brand50, AppColors.brand700),
  (AppColors.navy50, AppColors.navy700),
  (Color(0xFFF0FDF4), Color(0xFF15803D)),
  (Color(0xFFEFF6FF), Color(0xFF1D4ED8)),
  (Color(0xFFFFFBEB), Color(0xFFB45309)),
  (Color(0xFFFFF1F2), Color(0xFFBE123C)),
];

/// Material icon for a category name (generic fallback).
IconData categoryIconFor(String name) {
  final n = name.toLowerCase();
  bool has(List<String> keys) => keys.any(n.contains);
  if (has(['restaurant', 'food', 'cafe', 'dining', 'bakery', 'catering'])) {
    return Icons.restaurant_rounded;
  }
  if (has(['health', 'medical', 'doctor', 'dental', 'clinic', 'hospital', 'pharmac'])) {
    return Icons.medical_services_rounded;
  }
  if (has([
    'home service',
    'repair',
    'plumb',
    'electric',
    'clean',
    'construction',
    'maintenance',
  ])) {
    return Icons.home_repair_service_rounded;
  }
  if (has(['shop', 'retail', 'store', 'fashion', 'cloth', 'grocery'])) {
    return Icons.shopping_bag_rounded;
  }
  if (has(['educat', 'school', 'tutor', 'learn', 'training', 'college'])) {
    return Icons.school_rounded;
  }
  if (has(['automotive', 'auto ', 'car ', 'vehicle', 'motor', 'garage'])) {
    return Icons.directions_car_rounded;
  }
  if (has(['professional', 'legal', 'law', 'financ', 'account', 'consult', 'insurance', 'bank'])) {
    return Icons.business_center_rounded;
  }
  if (has(['beauty', 'salon', 'spa', 'barber', 'wellness', 'makeup'])) return Icons.spa_rounded;
  if (has(['travel', 'hotel', 'tour', 'holiday', 'flight', 'hospitality'])) {
    return Icons.flight_takeoff_rounded;
  }
  if (has(['fitness', 'gym', 'sport'])) return Icons.fitness_center_rounded;
  if (has(['event', 'wedding', 'party', 'photograph'])) return Icons.celebration_rounded;
  if (has(['technolog', 'software', 'computer', 'electronic', 'mobile', 'it '])) {
    return Icons.devices_rounded;
  }
  if (has(['pet', 'animal', 'vet'])) return Icons.pets_rounded;
  if (has(['real estate', 'property', 'rental'])) return Icons.apartment_rounded;
  return Icons.category_rounded;
}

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
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const MyBusinessesSection(),
                    Text(
                      'Find local businesses near you',
                      style: t.headlineMedium?.copyWith(
                        fontSize: 30,
                        height: 1.15,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.8,
                        color: AppColors.navy900,
                      ),
                    ),
                    const SizedBox(height: 16),
                    _SearchBar(onTap: () => context.go('${Routes.search}?focus=1')),
                    const SizedBox(height: 12),
                    const Align(alignment: Alignment.centerLeft, child: PlaceChip()),
                    const ViewingBanner(),
                    const _SectionGap(),
                    const SectionHeader('Trending', subtitle: 'What people are searching for'),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final s in kTrendingSearches)
                          _TrendingPill(
                            label: s,
                            onTap: () =>
                                context.go('${Routes.search}?q=${Uri.encodeQueryComponent(s)}'),
                          ),
                      ],
                    ),
                    const _SectionGap(),
                    const SectionHeader(
                      'Browse by category',
                      subtitle: 'Find what you need nearby',
                    ),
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
                    const _SectionGap(),
                    const SectionHeader(
                      'Offers, events and more',
                      subtitle: 'Deals, happenings and opportunities near you',
                    ),
                  ],
                ),
              ),
              const _PostKinds(),
            ],
          ),
        ),
      ),
    );
  }
}

/// 24 dp of air around a hairline divider between sections.
class _SectionGap extends StatelessWidget {
  const _SectionGap();
  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(vertical: 24),
    child: Divider(height: 1, color: AppColors.line),
  );
}

class _SearchBar extends StatelessWidget {
  const _SearchBar({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Semantics(
      button: true,
      label: 'Search businesses',
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          boxShadow: const [
            BoxShadow(color: Color(0x1A112D4E), blurRadius: 16, offset: Offset(0, 4)),
          ],
        ),
        child: Material(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            key: const Key('home-search'),
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: Container(
              constraints: const BoxConstraints(minHeight: 56),
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.line),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Search for a business or service',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: t.bodyLarge?.copyWith(color: AppColors.muted),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: AppColors.brand600,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.search_rounded, color: Colors.white),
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

/// White pill with a thin border; the text turns orange while pressed.
class _TrendingPill extends StatefulWidget {
  const _TrendingPill({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;

  @override
  State<_TrendingPill> createState() => _TrendingPillState();
}

class _TrendingPillState extends State<_TrendingPill> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.surface,
    shape: const StadiumBorder(side: BorderSide(color: AppColors.line)),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: widget.onTap,
      onHighlightChanged: (v) => setState(() => _pressed = v),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 48),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Center(
            widthFactor: 1,
            child: Text(
              widget.label,
              style: TextStyle(
                fontWeight: FontWeight.w500,
                color: _pressed ? AppColors.brand700 : AppColors.slate700,
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

const _tileHeight = 76.0;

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
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: EdgeInsets.zero,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 12,
        crossAxisSpacing: 12,
        mainAxisExtent: _tileHeight,
      ),
      itemCount: tiles.length,
      itemBuilder: (context, i) {
        final c = tiles[i];
        final (bg, fg) = _tints[i % _tints.length];
        return AppCard(
          key: Key('category-${c.id}'),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          onTap: () => context.go(
            '${Routes.search}?categoryId=${Uri.encodeQueryComponent(c.id)}'
            '&categoryName=${Uri.encodeQueryComponent(c.name)}',
          ),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
                child: Icon(categoryIconFor(c.name), color: fg, size: 24),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  c.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodyMedium
                      ?.copyWith(fontWeight: FontWeight.w600, color: AppColors.navy900),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _TilesSkeleton extends StatelessWidget {
  const _TilesSkeleton();

  @override
  Widget build(BuildContext context) => GridView.count(
    shrinkWrap: true,
    physics: const NeverScrollableScrollPhysics(),
    padding: EdgeInsets.zero,
    crossAxisCount: 2,
    mainAxisSpacing: 12,
    crossAxisSpacing: 12,
    mainAxisExtent: _tileHeight,
    children: List.generate(6, (_) => const Skeleton(height: _tileHeight, radius: 16)),
  );
}

class _PostKinds extends StatelessWidget {
  const _PostKinds();

  @override
  Widget build(BuildContext context) {
    // (title, kind, icon, subtitle, tint, strong colour)
    const items = <(String, String, IconData, String, Color, Color)>[
      (
        'Offers',
        'OFFER',
        Icons.local_offer_rounded,
        'Deals from local businesses',
        AppColors.brand50,
        AppColors.brand600,
      ),
      (
        'Events',
        'EVENT',
        Icons.event_rounded,
        'Things happening near you',
        Color(0xFFEFF6FF),
        Color(0xFF1D4ED8),
      ),
      (
        'Auctions',
        'AUCTION',
        Icons.gavel_rounded,
        'Auctions run by businesses',
        Color(0xFFFFFBEB),
        Color(0xFFB45309),
      ),
      (
        'Opportunities',
        'OPPORTUNITY',
        Icons.handshake_rounded,
        'Franchise, partners and more',
        Color(0xFFF0FDF4),
        Color(0xFF15803D),
      ),
    ];
    return SizedBox(
      width: double.infinity,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (title, kind, icon, sub, tint, strong) in items)
                Padding(
                  padding: const EdgeInsets.only(right: 12),
                  child: SizedBox(
                    width: 168,
                    child: Material(
                      key: Key('kind-$kind'),
                      color: tint,
                      borderRadius: BorderRadius.circular(20),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => context.push('/listings?kind=$kind'),
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 44,
                                height: 44,
                                decoration: BoxDecoration(
                                  color: strong,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: Icon(icon, color: Colors.white),
                              ),
                              const SizedBox(height: 12),
                              Text(
                                title,
                                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.navy900,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                sub,
                                style: Theme.of(context).textTheme.bodySmall
                                    ?.copyWith(color: AppColors.slate700),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
