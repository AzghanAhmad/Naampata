import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../shared/widgets/widgets.dart';
import '../../maps/presentation/place_provider.dart';
import '../../maps/presentation/place_widgets.dart';
import '../../search/data/search_repository.dart';
import '../domain/listing_models.dart';
import 'listing_card.dart';
import 'listings_providers.dart';

/// Browse offers / events / auctions / opportunities with a kind switcher.
class ListingsScreen extends ConsumerStatefulWidget {
  const ListingsScreen({super.key, this.initialKind = ListingKind.offer});
  final ListingKind initialKind;

  @override
  ConsumerState<ListingsScreen> createState() => _ListingsScreenState();
}

class _ListingsScreenState extends ConsumerState<ListingsScreen> {
  late ListingKind _kind = widget.initialKind;
  ListingSort _sort = ListingSort.newest;
  String? _categoryId;
  String? _categoryName;
  String _q = '';
  Timer? _timer;
  final _controller = TextEditingController();

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _onSearch(String v) {
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 300), () {
      if (mounted) setState(() => _q = v.trim());
    });
  }

  Future<void> _pickCategory() async {
    final tree = ref.read(categoriesProvider).value;
    if (tree == null) return;
    final flat = tree.flatten();
    final picked = await showAppBottomSheet<(String?, String?)>(
      context,
      builder: (ctx) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              title: const Text('Any category'),
              onTap: () => Navigator.of(ctx).pop((null, null)),
            ),
            for (final (node, depth) in flat)
              ListTile(
                minTileHeight: 48,
                contentPadding: EdgeInsets.only(left: 16.0 + 16 * depth, right: 16),
                title: Text(node.name),
                selected: node.id == _categoryId,
                onTap: () => Navigator.of(ctx).pop((node.id, node.name)),
              ),
          ],
        ),
      ),
    );
    if (picked != null) {
      setState(() {
        _categoryId = picked.$1;
        _categoryName = picked.$2;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final place = ref.watch(effectivePlaceProvider);
    final query = ListingQuery(
      kind: _kind,
      q: _q,
      sort: _sort,
      categoryId: _categoryId,
      place: place,
    );
    final provider = listingsProvider(query);
    final state = ref.watch(provider);
    final notifier = ref.read(provider.notifier);
    final next = place.wider;
    final noun = _kind.plural.toLowerCase();
    return Scaffold(
      appBar: AppBar(title: Text(_kind.plural)),
      body: Column(
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            child: Row(
              children: [
                for (final k in ListingKind.values)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      key: Key('kind-${k.value}'),
                      label: Text(k.plural),
                      selected: k == _kind,
                      materialTapTargetSize: MaterialTapTargetSize.padded,
                      onSelected: (_) => setState(() => _kind = k),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            child: TextField(
              controller: _controller,
              onChanged: _onSearch,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Search $noun',
                prefixIcon: const Icon(Icons.search_rounded),
              ),
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                const PlaceChip(),
                const SizedBox(width: 8),
                PopupMenuButton<ListingSort>(
                  tooltip: 'Sort',
                  onSelected: (s) => setState(() => _sort = s),
                  itemBuilder: (_) => [
                    for (final s in ListingSort.values)
                      PopupMenuItem(value: s, child: Text(s.label)),
                  ],
                  child: Chip(
                    avatar: const Icon(Icons.sort_rounded, size: 18),
                    label: Text(_sort.label),
                  ),
                ),
                const SizedBox(width: 8),
                ActionChip(
                  avatar: const Icon(Icons.category_outlined, size: 18),
                  label: Text(_categoryName ?? 'Category'),
                  materialTapTargetSize: MaterialTapTargetSize.padded,
                  onPressed: _pickCategory,
                ),
              ],
            ),
          ),
          const ViewingBanner(),
          Expanded(
            child: PagedListView<Listing>(
              value: state,
              onRefresh: notifier.refresh,
              onLoadMore: notifier.loadMore,
              itemBuilder: (context, l, i) => ListingCard(listing: l),
              emptyTitle: place.isWorldwide
                  ? 'No $noun yet'
                  : 'No live content in ${place.shortName} yet',
              emptyMessage: next == null ? 'Check back soon.' : 'Try a wider area.',
              emptyIcon: Icons.local_offer_outlined,
              emptyActionLabel: next == null ? null : 'Widen to ${next.shortName}',
              onEmptyAction: next == null ? null : () => ref.read(placeProvider.notifier).widen(),
            ),
          ),
        ],
      ),
    );
  }
}
