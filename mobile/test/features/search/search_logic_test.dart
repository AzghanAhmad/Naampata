import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/storage/app_prefs.dart';
import 'package:naampata_mobile/features/maps/domain/place.dart';
import 'package:naampata_mobile/features/search/domain/category.dart';
import 'package:naampata_mobile/features/search/domain/filter_visibility.dart';
import 'package:naampata_mobile/features/search/domain/search_models.dart';
import 'package:naampata_mobile/features/search/domain/suggestions.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Shape from docs/api-contract.md 3.4.
Map<String, dynamic> cardJson() => {
  'id': 'b1',
  'slug': 'sweet-bakery-ab12',
  'publicPath': '/pk/lahore/sweet-bakery-ab12',
  'name': 'Sweet Bakery',
  'tagline': 'Fresh daily',
  'categoryName': 'Bakery',
  'categoryId': 'cat1',
  'area': 'Gulberg',
  'cityName': 'Lahore',
  'countryCode': 'PK',
  'thumbnailUrl': null,
  'ratingAverage': 4.5,
  'ratingCount': 12,
  'responseMinutes': 30,
  'fastResponse': true,
  'priceRange': 'MID_RANGE',
  'openNow': true,
  'distanceKm': 2.4,
  'group': 'NEARBY',
  'contact': {'phone': '+923001234567', 'whatsapp': null, 'email': 'a@b.com'},
};

void main() {
  group('models', () {
    test('BusinessSummary parses the contract shape', () {
      final b = BusinessSummary.fromJson(cardJson());
      expect(b.name, 'Sweet Bakery');
      expect(b.placeLine, 'Gulberg, Lahore');
      expect(b.group, ResultGroup.nearby);
      expect(b.openNow, isTrue);
      expect(b.contact.phone, '+923001234567');
      expect(b.contact.whatsapp, isNull);
      expect(b.contact.isEmpty, isFalse);
      expect(
        BusinessSummary.fromJson({...cardJson(), 'group': null, 'contact': null}).contact.isEmpty,
        isTrue,
      );
    });

    test('SearchMeta reads facets, didYouMean and corrected', () {
      final m = SearchMeta.from({
        'page': 1,
        'facets': {
          'priceRange': {'BUDGET': 3, 'LUXURY': 0},
          'amenities': {'Free Wi-Fi': 2},
          'workModes': <String, dynamic>{},
          'sellsTo': {'Businesses': 1},
          'experience': {'5': 4, '10': 0},
          'openNow': 7,
        },
        'didYouMean': 'bakery',
        'corrected': 'bakry',
      });
      expect(m.facets!.priceRange['BUDGET'], 3);
      expect(m.facets!.experience['10'], 0);
      expect(m.facets!.openNow, 7);
      expect(m.didYouMean, 'bakery');
      expect(m.corrected, 'bakry');
      expect(SearchMeta.from({}).facets, isNull);
    });

    test('query params: repeated arrays, place, only set values', () {
      const place = Place(
        kind: PlaceKind.city,
        countryCode: 'PK',
        cityId: 'c1',
        latitude: 31.5,
        longitude: 74.3,
      );
      final q = const SearchQuery(
        q: '  cake ',
        sort: SearchSort.rating,
        filters: SearchFilters(
          categoryId: 'cat1',
          priceRange: ['BUDGET', 'PREMIUM'],
          openNow: true,
          amenities: ['Free Wi-Fi'],
          experience: 5,
        ),
        place: place,
      ).toParams(page: 2);
      expect(q['page'], 2);
      expect(q['q'], 'cake');
      expect(q['sort'], 'rating');
      expect(q['priceRange'], ['BUDGET', 'PREMIUM']);
      expect(q['openNow'], true);
      expect(q['cityId'], 'c1');
      expect(q['experience'], 5);
      expect(q.containsKey('onlineNow'), isFalse);
      expect(q.containsKey('workModes'), isFalse);
      // empty search with a place is valid (no q key at all)
      expect(const SearchQuery(place: place).toParams().containsKey('q'), isFalse);
    });

    test('filters equality is by value (provider family key)', () {
      const a = SearchFilters(priceRange: ['BUDGET']);
      expect(a, const SearchFilters(priceRange: ['BUDGET']));
      expect(const SearchQuery(filters: a), const SearchQuery(filters: a));
      expect(a.activeCount, 1);
      expect(a.copyWith(categoryId: 'x').activeCount, 2);
    });

    test('result count caps at 500+', () {
      expect(resultCountText(1), '1 business');
      expect(resultCountText(42), '42 businesses');
      expect(resultCountText(900), '500+ businesses');
    });

    test('category tree: full path and home tiles capped at 20', () {
      final tree = CategoryTree([
        CategoryNode.fromJson({
          'id': 'f',
          'parentId': null,
          'name': 'Food & Drink',
          'sortOrder': 1,
          'children': [
            {'id': 'b', 'parentId': 'f', 'name': 'Bakery', 'children': []},
          ],
        }),
        for (var i = 0; i < 25; i++)
          CategoryNode.fromJson({
            'id': 'r$i',
            'name': 'Root $i',
            'sortOrder': i + 2,
            'children': [],
          }),
      ]);
      expect(tree.pathOf('b'), 'Food & Drink > Bakery');
      expect(tree.homeTiles(), hasLength(20));
      expect(tree.homeTiles().first.name, 'Food & Drink');
    });
  });

  group('suggestions', () {
    test('order: didYouMean, business, category, product, popular, then Search row', () {
      const items = [
        SearchSuggestion(type: 'popular', text: 'cake'),
        SearchSuggestion(type: 'product', text: 'cupcake'),
        SearchSuggestion(type: 'category', text: 'Bakery', categoryId: 'c'),
        SearchSuggestion(type: 'business', text: 'Cake House', slug: 'cake-house'),
        SearchSuggestion(type: 'didYouMean', text: 'cake', query: 'cake'),
        SearchSuggestion(type: 'weird', text: 'x'),
      ];
      final rows = buildSuggestionRows(' cak ', items);
      final types = [
        for (final r in rows)
          switch (r) {
            SuggestionItemRow(:final suggestion) => suggestion.type,
            SearchTextRow() => 'search',
          },
      ];
      expect(types, ['didYouMean', 'business', 'category', 'product', 'popular', 'search']);
      expect((rows.last as SearchTextRow).text, 'cak');
    });

    test('the Search row is present even with no suggestions', () {
      final rows = buildSuggestionRows('ab', const []);
      expect(rows, hasLength(1));
      expect(rows.single, isA<SearchTextRow>());
    });

    test('trending constants are the web chips', () {
      expect(kTrendingSearches, hasLength(8));
      expect(kTrendingSearches.first, 'bakery');
    });
  });

  group('filter visibility', () {
    const facet = {'Free Wi-Fi': 3, 'Parking': 0, 'Pets': 0};
    final all = ['Free Wi-Fi', 'Parking', 'Pets'];

    test('zero-result values are hidden below 200 options', () {
      expect(visibleOptions(all, facet, const []), ['Free Wi-Fi']);
    });

    test('selected values are always visible', () {
      expect(visibleOptions(all, facet, const ['Parking']), ['Free Wi-Fi', 'Parking']);
      expect(isEmptyValue(facet, const ['Parking'], 'Parking'), isFalse);
    });

    test('at 200+ options all stay (empty ones become disabled)', () {
      expect(visibleOptions(all, facet, const [], optionCount: 200), all);
      expect(isEmptyValue(facet, const [], 'Parking'), isTrue);
    });

    test('no facets yet: nothing hidden, nothing disabled', () {
      expect(visibleOptions(all, null, const []), all);
      expect(isEmptyValue(null, const [], 'Parking'), isFalse);
    });

    test('a group with no values is empty (screen hides it)', () {
      expect(visibleOptions(const [], const {}, const []), isEmpty);
      expect(visibleOptions(['A'], const {'A': 0}, const []), isEmpty);
    });

    test('price ranges stay but zero ones are disabled', () {
      const f = SearchFacets(priceRange: {'BUDGET': 2, 'LUXURY': 0});
      expect(priceRangeDisabled(f, SearchFilters.none, 'LUXURY'), isTrue);
      expect(priceRangeDisabled(f, SearchFilters.none, 'BUDGET'), isFalse);
      expect(priceRangeDisabled(f, const SearchFilters(priceRange: ['LUXURY']), 'LUXURY'), isFalse);
      expect(priceRangeDisabled(null, SearchFilters.none, 'LUXURY'), isFalse);
    });

    test('open now / experience visibility', () {
      const none = SearchFacets();
      expect(openNowVisible(none, false), isFalse);
      expect(openNowVisible(none, true), isTrue);
      expect(openNowVisible(null, false), isTrue);
      const f = SearchFacets(experience: {'5': 2, '10': 0}, openNow: 3);
      expect(experienceVisible(f, null, 5), isTrue);
      expect(experienceVisible(f, null, 10), isFalse);
      expect(experienceVisible(f, 10, 10), isTrue);
    });

    test('option universe = facet values plus selected, most results first', () {
      expect(optionsFromFacet({'b': 1, 'a': 5}, const ['z']), ['a', 'b', 'z']);
    });
  });

  group('recent searches (local, max 10, no duplicates)', () {
    test('adds to the front, de-duplicates, caps at 10, removes, clears', () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = AppPrefs(await SharedPreferences.getInstance());
      for (var i = 0; i < 12; i++) {
        await prefs.addRecentSearch('q$i');
      }
      expect(prefs.recentSearches, hasLength(10));
      expect(prefs.recentSearches.first, 'q11');
      await prefs.addRecentSearch('Q5');
      expect(prefs.recentSearches.first, 'Q5');
      expect(prefs.recentSearches.where((e) => e.toLowerCase() == 'q5'), hasLength(1));
      await prefs.removeRecentSearch('Q5');
      expect(prefs.recentSearches.contains('Q5'), isFalse);
      await prefs.clearRecentSearches();
      expect(prefs.recentSearches, isEmpty);
    });
  });
}
