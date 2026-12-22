import 'package:flutter_test/flutter_test.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/businesses/data/business_repository.dart';
import 'package:naampata_mobile/features/businesses/domain/business_models.dart';
import 'package:naampata_mobile/features/businesses/presentation/business_screen.dart';
import 'package:naampata_mobile/features/businesses/presentation/business_sections.dart';
import 'package:naampata_mobile/features/listings/data/listings_repository.dart';
import 'package:naampata_mobile/features/listings/domain/listing_models.dart';
import 'package:naampata_mobile/features/maps/data/places_repository.dart';
import 'package:naampata_mobile/features/maps/domain/place.dart';
import 'package:naampata_mobile/features/search/data/search_repository.dart';
import 'package:naampata_mobile/features/search/domain/category.dart';

import '../../helpers/browse_pump.dart';
import '../listings/listing_logic_test.dart' show listingJson;
import 'business_logic_test.dart' show businessJson, hoursOf, row;

void main() {
  late MockBusinessRepository repo;
  late MockListingsRepository listings;
  late MockSearchRepository search;
  late MockPlacesRepository places;

  setUp(() {
    repo = MockBusinessRepository();
    listings = MockListingsRepository();
    search = MockSearchRepository();
    places = MockPlacesRepository();
    when(() => repo.recordView(any())).thenAnswer((_) async {});
    when(() => repo.engagement(any())).thenAnswer((_) async => const EngagementState());
    when(
      () => listings.forBusiness(
        any(),
        page: any(named: 'page'),
        limit: any(named: 'limit'),
      ),
    ).thenAnswer(
      (_) async => const Paged<Listing>(items: [], page: 1, limit: 10, total: 0, totalPages: 0),
    );
    when(() => search.categories()).thenAnswer(
      (_) async => CategoryTree([
        CategoryNode.fromJson({
          'id': 'cat0',
          'name': 'Food & Drink',
          'children': [
            {'id': 'cat1', 'parentId': 'cat0', 'name': 'Bakery', 'children': []},
          ],
        }),
      ]),
    );
    when(() => places.countries())
        .thenAnswer((_) async => const [Country(code: 'PK', name: 'Pakistan')]);
  });

  Future<void> pumpBusiness(
    WidgetTester tester,
    Map<String, dynamic> json, {
    bool signedIn = false,
  }) async {
    when(() => repo.bySlug('sweet-bakery-ab12'))
        .thenAnswer((_) async => BusinessDetail.fromJson(json));
    await pumpBrowse(
      tester,
      const BusinessScreen(slug: 'sweet-bakery-ab12'),
      signedIn: signedIn,
      overrides: [
        businessRepositoryProvider.overrideWithValue(repo),
        listingsRepositoryProvider.overrideWithValue(listings),
        searchRepositoryProvider.overrideWithValue(search),
        placesRepositoryProvider.overrideWithValue(places),
      ],
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
  }

  testWidgets('shows the sections the API returned and records one view', (tester) async {
    await pumpBusiness(tester, businessJson());
    expect(find.text('Sweet Bakery'), findsWidgets);
    expect(find.text('Fresh daily'), findsOneWidget);
    expect(find.text('Food & Drink > Bakery'), findsOneWidget);
    expect(find.text('About'), findsOneWidget);
    expect(find.text('Products and services'), findsOneWidget);
    expect(find.text('Photos'), findsOneWidget);
    expect(find.text('Opening hours'), findsOneWidget);
    expect(find.text('Details'), findsOneWidget);
    expect(find.text('Urdu, English'), findsOneWidget);
    expect(find.text('Based in Lahore · Lahore'), findsOneWidget);
    expect(find.text('4.5 (12 reviews)'), findsWidgets);
    expect(find.text('See all reviews'), findsOneWidget);
    expect(find.text('Write a review'), findsOneWidget);
    verify(() => repo.recordView('b1')).called(1);
    verify(() => repo.bySlug('sweet-bakery-ab12')).called(1);
  });

  testWidgets('contact: only what exists, phone formatted, report icon', (tester) async {
    await pumpBusiness(tester, businessJson());
    expect(find.text('Call'), findsOneWidget);
    expect(find.text('SMS'), findsOneWidget);
    expect(find.text('WhatsApp'), findsNothing);
    expect(find.text('Email'), findsNothing);
    expect(find.text('Phone: +92 300 1234567'), findsOneWidget);
    expect(find.byTooltip('Report this number'), findsOneWidget);
  });

  testWidgets('sections vanish when the API returns nothing for them', (tester) async {
    final json = businessJson()
      ..['description'] = null
      ..['products'] = <String>[]
      ..['media'] = <Map<String, dynamic>>[]
      ..['languages'] = <String>[]
      ..['website'] = null
      ..['yearEstablished'] = null
      ..['priceRange'] = null
      ..['contactPhone'] = null
      ..['hours'] = <Map<String, dynamic>>[]
      ..['ratingCount'] = 0
      ..['ratingAverage'] = null;
    await pumpBusiness(tester, json);
    expect(find.text('About'), findsNothing);
    expect(find.text('Products and services'), findsNothing);
    expect(find.text('Photos'), findsNothing);
    expect(find.text('Details'), findsNothing);
    expect(find.text('Opening hours'), findsNothing);
    expect(find.text('Call'), findsNothing);
    expect(find.text('See all reviews'), findsNothing);
    expect(find.text('No reviews yet'), findsOneWidget);
  });

  testWidgets('map: consent button first, nothing loaded before the tap', (tester) async {
    await pumpBusiness(tester, businessJson());
    expect(find.text('12 Main Blvd, Gulberg, Lahore, Pakistan'), findsOneWidget);
    expect(find.text('Open in Google Maps'), findsOneWidget);
    expect(find.text('Show map · the map service may set its own cookies'), findsOneWidget);
    expect(find.byType(GoogleMap), findsNothing);
    expect(find.textContaining('8J2V'), findsNothing, reason: 'a plus code is never printed');
  });

  testWidgets('home-based: area and city only, no street, no map button', (tester) async {
    await pumpBusiness(tester, businessJson(modes: ['HOME_BASED']));
    expect(find.text('Gulberg, Lahore, Pakistan'), findsOneWidget);
    expect(find.textContaining('12 Main Blvd'), findsNothing);
    expect(find.text('Show map · the map service may set its own cookies'), findsNothing);
    expect(find.text('Open in Google Maps'), findsOneWidget);
  });

  testWidgets('404 shows a friendly not-found, other errors a retry', (tester) async {
    when(() => repo.bySlug('gone')).thenThrow(
      const ApiException(
        kind: ApiErrorKind.notFound,
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Not found',
      ),
    );
    await pumpBrowse(
      tester,
      const BusinessScreen(slug: 'gone'),
      overrides: [
        businessRepositoryProvider.overrideWithValue(repo),
        searchRepositoryProvider.overrideWithValue(search),
      ],
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text("We couldn't find this business"), findsOneWidget);

    when(() => repo.bySlug('flaky')).thenThrow(ApiException.noNetwork);
    await pumpBrowse(
      tester,
      const BusinessScreen(slug: 'flaky'),
      overrides: [
        businessRepositoryProvider.overrideWithValue(repo),
        searchRepositoryProvider.overrideWithValue(search),
      ],
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Try again'), findsOneWidget);
  });

  testWidgets('live posts of the business appear when there are some', (tester) async {
    when(
      () => listings.forBusiness(
        'b1',
        page: any(named: 'page'),
        limit: any(named: 'limit'),
      ),
    ).thenAnswer(
      (_) async => Paged(
        items: [Listing.fromJson(listingJson())],
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      ),
    );
    await pumpBusiness(tester, businessJson());
    expect(find.text('Offers, events and more'), findsOneWidget);
    expect(find.text('Cake sale'), findsOneWidget);
  });

  group('HoursCard zone note', () {
    final at = DateTime.utc(2026, 3, 2, 10);
    BusinessDetail withHours() =>
        BusinessDetail.fromJson(businessJson(hours: [row(1, '09:00', '17:00')]));

    testWidgets('"Shown in Lahore time" only when the viewer is elsewhere', (tester) async {
      await pumpBrowse(
        tester,
        Scaffold(
          body: HoursCard(
            business: withHours(),
            now: at,
            viewerOffset: (_) => const Duration(hours: -5),
          ),
        ),
      );
      expect(find.text('Shown in Lahore time'), findsOneWidget);
      expect(find.text('Open now · 9:00 AM – 5:00 PM'), findsOneWidget);
    });

    testWidgets('no note in the same zone', (tester) async {
      await pumpBrowse(
        tester,
        Scaffold(
          body: HoursCard(
            business: withHours(),
            now: at,
            viewerOffset: (_) => const Duration(hours: 5),
          ),
        ),
      );
      expect(find.textContaining('Shown in'), findsNothing);
    });

    testWidgets('unknown zone: no status and no note, the schedule still shows', (tester) async {
      final b = BusinessDetail.fromJson(
        businessJson(hours: [row(1, '09:00', '17:00', zone: 'Nowhere/Land')]),
      );
      await pumpBrowse(
        tester,
        Scaffold(
          body: HoursCard(business: b, now: at, viewerOffset: (_) => const Duration(hours: -5)),
        ),
      );
      expect(find.textContaining('Shown in'), findsNothing);
      expect(find.textContaining('Open now'), findsNothing);
      expect(find.text('9:00 AM – 5:00 PM'), findsOneWidget);
    });
  });

  test('hours fixture helper is consistent', () {
    expect(hoursOf([row(1, '09:00', '17:00')]).hasAny, isTrue);
  });
}
