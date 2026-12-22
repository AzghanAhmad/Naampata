/// One `GET /search/suggest` entry.
class SearchSuggestion {
  const SearchSuggestion({
    required this.type,
    required this.text,
    this.query,
    this.categoryId,
    this.slug,
  });

  /// `didYouMean`, `business`, `category`, `product`, `popular`.
  final String type;
  final String text;
  final String? query;
  final String? categoryId;
  final String? slug;

  factory SearchSuggestion.fromJson(Map<String, dynamic> j) => SearchSuggestion(
    type: '${j['type'] ?? ''}',
    text: '${j['text'] ?? ''}',
    query: j['query'] as String?,
    categoryId: j['categoryId'] as String?,
    slug: j['slug'] as String?,
  );
}

/// A row in the suggestions list. The last row is ALWAYS [SearchTextRow].
sealed class SuggestionRow {
  const SuggestionRow();
}

class SuggestionItemRow extends SuggestionRow {
  const SuggestionItemRow(this.suggestion);
  final SearchSuggestion suggestion;
}

class SearchTextRow extends SuggestionRow {
  const SearchTextRow(this.text);
  final String text;
}

const _order = ['didYouMean', 'business', 'category', 'product', 'popular'];

/// Order: Did you mean, Businesses, Categories, Products, Popular searches,
/// then the always-present row `Search "<text>"`. The server order inside a
/// group is kept; unknown types are dropped.
List<SuggestionRow> buildSuggestionRows(String text, List<SearchSuggestion> items) {
  final rows = <SuggestionRow>[];
  for (final type in _order) {
    for (final s in items.where((e) => e.type == type && e.text.trim().isNotEmpty)) {
      rows.add(SuggestionItemRow(s));
    }
  }
  rows.add(SearchTextRow(text.trim()));
  return rows;
}

String suggestionGroupTitle(String type) => switch (type) {
  'didYouMean' => 'Did you mean',
  'business' => 'Businesses',
  'category' => 'Categories',
  'product' => 'Products',
  'popular' => 'Popular searches',
  _ => '',
};

/// Web constants (home trending chips, and the fallback "Popular searches").
const kTrendingSearches = <String>[
  'bakery',
  'plumber near me',
  'dentist',
  'mobile repair',
  'tutor',
  'car wash',
  'wedding photographer',
  'web design',
];
