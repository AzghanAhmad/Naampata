import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/maps/data/places_repository.dart';
import 'package:naampata_mobile/features/search/data/search_repository.dart';
import 'package:naampata_mobile/features/search/domain/category.dart';
import 'package:naampata_mobile/features/search/domain/search_models.dart';
import 'package:naampata_mobile/features/search/domain/suggestions.dart';
import 'package:naampata_mobile/features/search/presentation/search_screen.dart';

import '../../helpers/browse_pump.dart';
import 'search_logic_test.dart' show cardJson;

Paged<BusinessSummary> page(
  List<Map<String, dynamic>> items, {
  Map<String, dynamic>? meta,
  int? total,
}) => Paged(
  items: items.map(BusinessSummary.fromJson).toList(),
  page: 1,
  limit: 20,
  total: total ?? items.length,
  totalPages: 1,
  meta: meta ?? const {},
);

void main() {
  late MockSearchRepository repo;
  late MockPlacesRepository places;

  setUpAll(() {
    registerFallbackValue(const SearchQuery());
  });

  setUp(() {
    repo = MockSearchRepository();
    places = MockPlacesRepository();
    when(() => repo.categories()).thenAnswer(
      (_) async => CategoryTree([
        CategoryNode.fromJson({
          'id': 'f',
          'name': 'Food & Drink',
          'children': [
            {'id': 'cat1', 'parentId': 'f', 'name': 'Bakery', 'children': []},
          ],
        }),
      ]),
    );
    when(() => places.countries()).thenAnswer((_) async => []);
  });

  List<dynamic> overrides() => [
    searchRepositoryProvider.overrideWithValue(repo),
    placesRepositoryProvider.overrideWithValue(places),
  ];

  testWidgets('results: card details, groups, count and only the contacts that exist', (
    tester,
  ) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer(
      (_) async => page([
        cardJson(),
        {
          ...cardJson(),
          'id': 'b2',
          'name': 'Far Bakery',
          'group': 'ALSO_AVAILABLE',
          'contact': null,
          'openNow': false,
          'categoryName': 'Cafe',
          'ratingAverage': null,
          'ratingCount': 0,
          'priceRange': null,
          'distanceKm': null,
        },
      ], total: 2),
    );
    await pumpBrowse(tester, const SearchScreen(), overrides: overrides().cast());
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.text('Sweet Bakery'), findsOneWidget);
    expect(find.text('Bakery · Gulberg, Lahore'), findsOneWidget);
    expect(find.text('No reviews yet'), findsOneWidget);
    expect(find.textContaining('4.5 (12 reviews)'), findsOneWidget);
    expect(find.text('Mid-range'), findsOneWidget);
    expect(find.text('Open now'), findsOneWidget); // only the open one
    expect(find.text('2.4 km away'), findsOneWidget);
    expect(find.text('NEARBY'), findsOneWidget);
    expect(find.text('ALSO AVAILABLE'), findsOneWidget);
    expect(find.text('2 businesses'), findsOneWidget);
    // contacts: phone + email only on the first card
    expect(find.text('Call'), findsOneWidget);
    expect(find.text('SMS'), findsOneWidget);
    expect(find.text('Email'), findsOneWidget);
    expect(find.text('WhatsApp'), findsNothing);
    // the first request is an EMPTY search sorted Recommended
    final q = verify(() => repo.search(captureAny(), page: 1)).captured.first as SearchQuery;
    expect(q.q, isEmpty);
    expect(q.sort, SearchSort.relevance);
  });

  testWidgets('suggestions: debounce 300 ms, exact order, Search row always last', (tester) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer((_) async => page([]));
    when(() => repo.suggest(any(), countryCode: any(named: 'countryCode'))).thenAnswer(
      (_) async => const [
        SearchSuggestion(type: 'popular', text: 'cake'),
        SearchSuggestion(type: 'category', text: 'Bakery', categoryId: 'cat1'),
        SearchSuggestion(type: 'business', text: 'Cake House', slug: 'cake-house'),
        SearchSuggestion(type: 'didYouMean', text: 'cake', query: 'cake'),
        SearchSuggestion(type: 'product', text: 'cupcake'),
      ],
    );
    await pumpBrowse(tester, const SearchScreen(), overrides: overrides().cast());
    await tester.pump(const Duration(milliseconds: 50));

    await tester.enterText(find.byKey(const Key('search-field')), 'ca');
    await tester.pump(const Duration(milliseconds: 100));
    // before the debounce, typed text already has the Search row; nothing requested
    expect(find.text('Search “ca”'), findsOneWidget);
    verifyNever(() => repo.suggest('ca', countryCode: any(named: 'countryCode')));

    await tester.pump(const Duration(milliseconds: 250));
    await tester.pump(const Duration(milliseconds: 50));
    verify(() => repo.suggest('ca', countryCode: any(named: 'countryCode'))).called(1);

    final order = ['Did you mean', 'Businesses', 'Categories', 'Products', 'Popular searches'];
    var last = -1.0;
    for (final title in order) {
      final y = tester.getTopLeft(find.text(title)).dy;
      expect(y, greaterThan(last), reason: '$title out of order');
      last = y;
    }
    // categories show the full path
    expect(find.text('Food & Drink > Bakery'), findsOneWidget);
    // the Search row is below everything
    expect(tester.getTopLeft(find.text('Search “ca”')).dy, greaterThan(last));
  });

  testWidgets('the Search row stays while suggestions are loading and after they fail', (
    tester,
  ) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer((_) async => page([]));
    final pending = Completer<List<SearchSuggestion>>();
    when(() => repo.suggest(any(), countryCode: any(named: 'countryCode')))
        .thenAnswer((_) => pending.future);
    await pumpBrowse(tester, const SearchScreen(), overrides: overrides().cast());
    await tester.pump(const Duration(milliseconds: 50));
    await tester.enterText(find.byKey(const Key('search-field')), 'plumb');
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.byType(LinearProgressIndicator), findsOneWidget);
    expect(find.text('Search “plumb”'), findsOneWidget);

    pending.completeError(ApiException.noNetwork);
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.textContaining("Suggestions aren't available"), findsOneWidget);
    expect(find.text('Search “plumb”'), findsOneWidget);
  });

  testWidgets('empty box: popular searches; recent only when signed in', (tester) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer((_) async => page([]));
    await pumpBrowse(
      tester,
      const SearchScreen(focus: true),
      overrides: overrides().cast(),
      prefs: {
        'naampata.recentSearches': ['roof repair'],
      },
    );
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Popular searches'), findsOneWidget);
    expect(find.text('bakery'), findsOneWidget);
    expect(find.text('Recent searches'), findsNothing);
    expect(find.text('roof repair'), findsNothing);
  });

  testWidgets('signed in: recent searches come first and can be cleared', (tester) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer((_) async => page([]));
    await pumpBrowse(
      tester,
      const SearchScreen(focus: true),
      overrides: overrides().cast(),
      signedIn: true,
      prefs: {
        'naampata.recentSearches': ['roof repair'],
      },
    );
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Recent searches'), findsOneWidget);
    expect(find.text('roof repair'), findsOneWidget);
    expect(
      tester.getTopLeft(find.text('Recent searches')).dy,
      lessThan(tester.getTopLeft(find.text('Popular searches')).dy),
    );
    await tester.tap(find.text('Clear all'));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('roof repair'), findsNothing);
  });

  testWidgets('loading skeleton, then error with retry', (tester) async {
    final gate = Completer<Paged<BusinessSummary>>();
    var calls = 0;
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer((_) {
      calls++;
      return calls == 1 ? gate.future : Future.value(page([cardJson()]));
    });
    await pumpBrowse(tester, const SearchScreen(), overrides: overrides().cast());
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.byType(ListView), findsWidgets);
    expect(find.text('Sweet Bakery'), findsNothing); // still loading

    gate.completeError(ApiException.noNetwork);
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text("You're offline"), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Sweet Bakery'), findsOneWidget);
  });

  testWidgets('empty results offer "Widen to <next>" and the place empty state', (tester) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer((_) async => page([]));
    await pumpBrowse(
      tester,
      const SearchScreen(),
      overrides: overrides().cast(),
      prefs: {
        'naampata.place': '{"kind":"city","countryCode":"PK","countryName":"Pakistan","regionId":"r1","regionName":"Punjab","cityId":"c1","cityName":"Lahore","latitude":31.5,"longitude":74.3}',
      },
    );
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('No live content in Lahore yet'), findsOneWidget);
    expect(find.text('Widen to Punjab'), findsOneWidget);
    // the Location notice never shows on load
    expect(find.textContaining('Location is off'), findsNothing);

    await tester.tap(find.text('Widen to Punjab'));
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Viewing Punjab ·'), findsOneWidget);
    expect(find.text('Back to my area'), findsOneWidget);
    expect(find.text('No live content in Punjab yet'), findsOneWidget);
    expect(find.text('Widen to Pakistan'), findsOneWidget);
  });

  testWidgets('did you mean and corrected notices', (tester) async {
    when(() => repo.search(any(), page: any(named: 'page'))).thenAnswer(
      (_) async => page([cardJson()], meta: {'didYouMean': 'bakery', 'corrected': 'bakry'}),
    );
    await pumpBrowse(tester, const SearchScreen(), overrides: overrides().cast());
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Showing results for “bakry”'), findsOneWidget);
    expect(find.text('Did you mean “bakery”?'), findsOneWidget);
  });
}
