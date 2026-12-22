import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/listings/data/listings_repository.dart';
import 'package:naampata_mobile/features/listings/domain/listing_models.dart';
import 'package:naampata_mobile/features/listings/presentation/listing_screen.dart';
import 'package:naampata_mobile/features/listings/presentation/listings_screen.dart';
import 'package:naampata_mobile/features/search/data/search_repository.dart';
import 'package:naampata_mobile/features/search/domain/category.dart';

import '../../helpers/browse_pump.dart';
import 'listing_logic_test.dart' show listingJson;

void main() {
  late MockListingsRepository repo;
  late MockSearchRepository search;

  setUpAll(() async {
    await initializeDateFormatting('en_GB');
    registerFallbackValue(const ListingQuery(kind: ListingKind.offer));
  });

  setUp(() {
    repo = MockListingsRepository();
    search = MockSearchRepository();
    when(() => search.categories()).thenAnswer((_) async => CategoryTree(const []));
  });

  List<Override> overrides() => [
    listingsRepositoryProvider.overrideWithValue(repo),
    searchRepositoryProvider.overrideWithValue(search),
  ];

  Paged<Listing> pageOf(List<Map<String, dynamic>> items) => Paged(
    items: items.map(Listing.fromJson).toList(),
    page: 1,
    limit: 20,
    total: items.length,
    totalPages: 1,
  );

  testWidgets('browse: kind switcher, cards, empty state per kind', (tester) async {
    when(() => repo.browse(any(), page: any(named: 'page'))).thenAnswer((inv) async {
      final q = inv.positionalArguments.first as ListingQuery;
      return q.kind == ListingKind.offer ? pageOf([listingJson()]) : pageOf([]);
    });
    await pumpBrowse(tester, const ListingsScreen(), overrides: overrides());
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Cake sale'), findsOneWidget);
    expect(find.text('Sweet Bakery · Gulberg, Lahore'), findsOneWidget);

    await tester.tap(find.byKey(const Key('kind-EVENT')));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('No events yet'), findsOneWidget);
    final q =
        verify(() => repo.browse(captureAny(), page: any(named: 'page'))).captured.last
            as ListingQuery;
    expect(q.kind, ListingKind.event);
  });

  testWidgets('browse error has a retry', (tester) async {
    var n = 0;
    when(() => repo.browse(any(), page: any(named: 'page'))).thenAnswer((_) async {
      n++;
      if (n == 1) throw ApiException.noNetwork;
      return pageOf([listingJson()]);
    });
    await pumpBrowse(tester, const ListingsScreen(), overrides: overrides());
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Try again'), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Cake sale'), findsOneWidget);
  });

  testWidgets('detail: description, business, dates, generic detail rows, disclaimer', (
    tester,
  ) async {
    when(() => repo.byId('l1')).thenAnswer(
      (_) async => Listing.fromJson(
        listingJson(
          kind: 'EVENT',
          details: {'entry': 'Paid', 'price': 'Rs 500', 'bookingLink': 'https://book.example'},
        ),
      ),
    );
    await pumpBrowse(tester, const ListingScreen(id: 'l1'), overrides: overrides());
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Cake sale'), findsOneWidget);
    expect(find.text('20% off'), findsOneWidget);
    expect(find.text('Sweet Bakery'), findsOneWidget);
    expect(find.text('Entry'), findsOneWidget);
    expect(find.text('Price to attend'), findsOneWidget);
    expect(find.text('Rs 500'), findsOneWidget);
    expect(find.text('How to book'), findsOneWidget);
    expect(find.text('Event starts'), findsOneWidget);
    expect(find.textContaining('NAAMPATA does not arrange'), findsOneWidget);
    expect(find.text('Save'), findsOneWidget);
    expect(find.text('Report'), findsOneWidget);
  });

  testWidgets('auction: not-the-auctioneer line and no bid controls', (tester) async {
    when(() => repo.byId('l1')).thenAnswer(
      (_) async => Listing.fromJson(
        listingJson(kind: 'AUCTION', details: {'biddingLink': 'https://bid.example'}),
      ),
    );
    await pumpBrowse(tester, const ListingScreen(id: 'l1'), overrides: overrides());
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.textContaining('NAAMPATA is not the auctioneer'), findsOneWidget);
    expect(find.text('Bidding link'), findsOneWidget);
    expect(find.textContaining('Place bid'), findsNothing);
  });

  testWidgets('detail 404 is friendly', (tester) async {
    when(() => repo.byId('x')).thenThrow(
      const ApiException(
        kind: ApiErrorKind.notFound,
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'nope',
      ),
    );
    await pumpBrowse(tester, const ListingScreen(id: 'x'), overrides: overrides());
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('This post is no longer available'), findsOneWidget);
  });
}
