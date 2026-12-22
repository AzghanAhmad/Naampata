import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../maps/presentation/place_provider.dart';
import '../../maps/presentation/place_widgets.dart';
import '../data/search_repository.dart';
import '../domain/search_models.dart';
import 'widgets/results_list.dart';

/// Businesses of one category in the current place (`GET /search`).
class CategoryScreen extends ConsumerWidget {
  const CategoryScreen({super.key, required this.categoryId, this.name});

  final String categoryId;
  final String? name;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tree = ref.watch(categoriesProvider).value;
    final title = name ?? tree?.byId(categoryId)?.name ?? 'Category';
    final query = SearchQuery(
      filters: SearchFilters(categoryId: categoryId, categoryName: title),
      place: ref.watch(effectivePlaceProvider),
      sort: SearchSort.rating,
    );
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Column(
        children: [
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 12),
            child: Align(alignment: Alignment.centerLeft, child: PlaceChip()),
          ),
          const ViewingBanner(),
          Expanded(child: SearchResultsList(query: query)),
        ],
      ),
    );
  }
}
