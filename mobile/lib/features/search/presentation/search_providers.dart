import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../core/providers.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../maps/presentation/place_provider.dart';
import '../data/search_repository.dart';
import '../domain/search_models.dart';
import '../domain/suggestions.dart';

/// What the user typed / picked on the Search tab (place is added later).
class SearchInputController extends Notifier<SearchQuery> {
  @override
  SearchQuery build() => const SearchQuery();

  void setQuery(String q) => state = state.copyWith(q: q);
  void setSort(SearchSort sort) => state = state.copyWith(sort: sort);
  void setFilters(SearchFilters f) => state = state.copyWith(filters: f);
  void clearFilters() => state = state.copyWith(filters: SearchFilters.none);

  /// Replace everything (deep links from Home: text and/or a category).
  void start({String q = '', String? categoryId, String? categoryName}) {
    state = SearchQuery(
      q: q,
      filters: SearchFilters(categoryId: categoryId, categoryName: categoryName),
    );
  }
}

final searchInputProvider = NotifierProvider<SearchInputController, SearchQuery>(
  SearchInputController.new,
);

/// The query to run now: input + the current place.
final currentSearchQueryProvider = Provider<SearchQuery>((ref) {
  final input = ref.watch(searchInputProvider);
  return input.copyWith(place: ref.watch(effectivePlaceProvider));
});

class SearchResultsNotifier extends PagedNotifier<BusinessSummary> {
  SearchResultsNotifier(this.query);
  final SearchQuery query;

  @override
  Future<Paged<BusinessSummary>> fetchPage(int page) =>
      ref.read(searchRepositoryProvider).search(query, page: page);
}

final searchResultsProvider = AsyncNotifierProvider.autoDispose
    .family<SearchResultsNotifier, PagedState<BusinessSummary>, SearchQuery>(
      SearchResultsNotifier.new,
    );

/// Debounced suggestions are requested by the screen; one request per text.
final suggestionsProvider = FutureProvider.autoDispose.family<List<SearchSuggestion>, String>((
  ref,
  text,
) {
  final place = ref.watch(effectivePlaceProvider);
  return ref.watch(searchRepositoryProvider).suggest(text, countryCode: place.countryCode);
});

// ------------------------------------------------------------ recent ----

/// Recent searches: local, max 10, kept and shown only while signed in.
class RecentSearchesController extends Notifier<List<String>> {
  @override
  List<String> build() {
    if (ref.watch(currentUserProvider) == null) return const [];
    return ref.read(appPrefsProvider).recentSearches;
  }

  Future<void> add(String q) async {
    if (ref.read(currentUserProvider) == null) return;
    await ref.read(appPrefsProvider).addRecentSearch(q);
    state = ref.read(appPrefsProvider).recentSearches;
  }

  Future<void> remove(String q) async {
    await ref.read(appPrefsProvider).removeRecentSearch(q);
    state = ref.read(appPrefsProvider).recentSearches;
  }

  Future<void> clear() async {
    await ref.read(appPrefsProvider).clearRecentSearches();
    state = const [];
  }
}

final recentSearchesProvider = NotifierProvider<RecentSearchesController, List<String>>(
  RecentSearchesController.new,
);

/// Popular searches shown under recent ones (web constants).
const popularSearches = kTrendingSearches;
