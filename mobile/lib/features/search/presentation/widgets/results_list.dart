import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../../maps/presentation/place_provider.dart';
import '../../domain/search_models.dart';
import '../search_providers.dart';
import 'business_card.dart';

/// Paged, pull-to-refresh list of businesses for [query] with the total,
/// did-you-mean / corrected notices, NEARBY / ALSO_AVAILABLE headings and the
/// "no live content in PLACE" empty state with "Widen to NEXT".
class SearchResultsList extends ConsumerWidget {
  const SearchResultsList({super.key, required this.query, this.onSearchText});

  final SearchQuery query;

  /// Called when the user taps the did-you-mean suggestion.
  final ValueChanged<String>? onSearchText;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final provider = searchResultsProvider(query);
    final state = ref.watch(provider);
    final notifier = ref.read(provider.notifier);
    final place = query.place;
    final next = place.wider;
    final meta = state.hasValue ? SearchMeta.from(state.requireValue.meta) : const SearchMeta();
    final items = state.value?.items ?? const <BusinessSummary>[];
    final hasText = query.q.trim().isNotEmpty;

    final emptyTitle = hasText
        ? 'No results for “${query.q.trim()}”'
        : (place.isWorldwide ? 'No businesses yet' : 'No live content in ${place.shortName} yet');
    final emptyMessage = next != null
        ? 'Try a wider area, or change your filters.'
        : 'Try a different search, or change your filters.';

    if (state.hasValue && items.isEmpty) {
      return RefreshIndicator(
        onRefresh: notifier.refresh,
        child: LayoutBuilder(
          builder: (context, c) => ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              SizedBox(
                height: c.maxHeight,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (meta.didYouMean != null && onSearchText != null)
                      TextButton(
                        onPressed: () => onSearchText!(meta.didYouMean!),
                        child: Text('Did you mean “${meta.didYouMean}”?'),
                      ),
                    Flexible(
                      child: EmptyState(
                        title: emptyTitle,
                        message: emptyMessage,
                        icon: Icons.search_off_rounded,
                        actionLabel: next == null ? null : 'Widen to ${next.shortName}',
                        onAction: next == null
                            ? null
                            : () => ref.read(placeProvider.notifier).widen(),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }

    final total = state.value?.total ?? 0;
    return PagedListView<BusinessSummary>(
      value: state,
      onRefresh: notifier.refresh,
      onLoadMore: notifier.loadMore,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      header: _Header(total: total, meta: meta, onSearchText: onSearchText, query: query),
      itemBuilder: (context, b, i) {
        final prev = i > 0 ? items[i - 1].group : null;
        final heading = b.group != null && (i == 0 || prev != b.group)
            ? (b.group == ResultGroup.nearby ? 'Nearby' : 'Also available')
            : null;
        final card = BusinessCard(business: b);
        if (heading == null) return card;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 4, bottom: 8),
              child: Semantics(
                header: true,
                child: Text(
                  heading.toUpperCase(),
                  style: Theme.of(context).textTheme.labelMedium
                      ?.copyWith(color: AppColors.muted, letterSpacing: 0.6),
                ),
              ),
            ),
            card,
          ],
        );
      },
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.total, required this.meta, required this.query, this.onSearchText});

  final int total;
  final SearchMeta meta;
  final SearchQuery query;
  final ValueChanged<String>? onSearchText;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (meta.corrected != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Text('Showing results for “${meta.corrected}”', style: t.bodyMedium),
          ),
        if (meta.didYouMean != null && onSearchText != null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => onSearchText!(meta.didYouMean!),
              child: Text('Did you mean “${meta.didYouMean}”?'),
            ),
          ),
        Text(resultCountText(total), style: t.bodySmall?.copyWith(color: AppColors.muted)),
      ],
    );
  }
}
