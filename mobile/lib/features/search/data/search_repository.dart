import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/category.dart';
import '../domain/search_models.dart';
import '../domain/suggestions.dart';

/// `GET /search`, `GET /search/suggest`, `GET /categories`.
class SearchRepository {
  SearchRepository(this._api);
  final ApiClient _api;

  Future<Paged<BusinessSummary>> search(SearchQuery q, {int page = 1}) => _api.getPaged(
    '/search',
    BusinessSummary.fromJson,
    query: q.toParams(page: page),
    auth: AuthMode.optional,
    viewerKey: true,
  );

  Future<List<SearchSuggestion>> suggest(String text, {String? countryCode}) async {
    final data = await _api.get(
      '/search/suggest',
      query: {'q': text.trim(), 'countryCode': countryCode},
      auth: AuthMode.optional,
    );
    if (data is! List) return const [];
    return data
        .whereType<Map>()
        .map((e) => SearchSuggestion.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  Future<CategoryTree> categories() async {
    final data = await _api.get('/categories', auth: AuthMode.none);
    final roots = data is List
        ? data
              .whereType<Map>()
              .map((e) => CategoryNode.fromJson(Map<String, dynamic>.from(e)))
              .toList()
        : <CategoryNode>[];
    return CategoryTree(roots);
  }
}

final searchRepositoryProvider = Provider<SearchRepository>(
  (ref) => SearchRepository(ref.watch(apiClientProvider)),
);

/// The category tree (real, from the API).
final categoriesProvider = FutureProvider<CategoryTree>(
  (ref) => ref.watch(searchRepositoryProvider).categories(),
);
