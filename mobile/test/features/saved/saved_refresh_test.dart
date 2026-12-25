import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/businesses/data/business_repository.dart';
import 'package:naampata_mobile/features/businesses/domain/business_models.dart';
import 'package:naampata_mobile/features/businesses/presentation/business_screen.dart';
import 'package:naampata_mobile/features/following/domain/following_models.dart';
import 'package:naampata_mobile/features/listings/data/listings_repository.dart';
import 'package:naampata_mobile/features/listings/domain/listing_models.dart';
import 'package:naampata_mobile/features/maps/data/places_repository.dart';
import 'package:naampata_mobile/features/maps/domain/place.dart';
import 'package:naampata_mobile/features/saved/data/saved_repository.dart';
import 'package:naampata_mobile/features/saved/domain/saved_models.dart';
import 'package:naampata_mobile/features/saved/presentation/saved_screen.dart';
import 'package:naampata_mobile/features/search/data/search_repository.dart';
import 'package:naampata_mobile/features/search/domain/category.dart';

import '../../helpers/browse_pump.dart';
import '../../helpers/engagement_pump.dart';
import '../businesses/business_logic_test.dart' show businessJson;

class MockSavedRepo extends Mock implements SavedRepository {}

void main() {
  late MockSavedRepo saved;
  late MockBusinessRepository biz;
  late MockListingsRepository listings;
  late MockSearchRepository search;
  late MockPlacesRepository places;
  var isSaved = false;

  setUpAll(() => registerFallbackValue(SavedItem.fromJson(const {'id': 'x', 'type': 'BUSINESS'})));

  setUp(() {
    isSaved = false;
    saved = MockSavedRepo();
    biz = MockBusinessRepository();
    listings = MockListingsRepository();
    search = MockSearchRepository();
    places = MockPlacesRepository();
    when(() => saved.saved()).thenAnswer(
      (_) async => [
        if (isSaved)
          SavedItem.fromJson(const {
            'id': 'b1',
            'type': 'BUSINESS',
            'kind': 'LISTING',
            'title': 'Sweet Bakery',
            'subtitle': 'Bakery',
            'href': '/pk/lahore/sweet-bakery-ab12',
          }),
      ],
    );
    when(() => saved.following()).thenAnswer((_) async => <FollowedBusiness>[]);
    when(() => saved.unsave(any())).thenAnswer((_) async => isSaved = false);
    when(() => biz.recordView(any())).thenAnswer((_) async {});
    when(() => biz.bySlug('sweet-bakery-ab12'))
        .thenAnswer((_) async => BusinessDetail.fromJson(businessJson()));
    when(() => biz.engagement(any())).thenAnswer((_) async => EngagementState(saved: isSaved));
    when(() => biz.setSaved(any(), any())).thenAnswer((i) async {
      isSaved = i.positionalArguments[1] as bool;
    });
    when(
      () => listings.forBusiness(
        any(),
        page: any(named: 'page'),
        limit: any(named: 'limit'),
      ),
    ).thenAnswer(
      (_) async => const Paged<Listing>(items: [], page: 1, limit: 10, total: 0, totalPages: 0),
    );
    when(() => search.categories()).thenAnswer((_) async => CategoryTree(const []));
    when(() => places.countries())
        .thenAnswer((_) async => const [Country(code: 'PK', name: 'Pakistan')]);
  });

  Future<GoRouter> pump(WidgetTester t) => pumpFeature(
    t,
    const SavedScreen(),
    extraRoutes: [
      GoRoute(
        path: '/business/:slug',
        builder: (_, s) => BusinessScreen(slug: s.pathParameters['slug']!),
      ),
    ],
    overrides: [
      savedRepositoryProvider.overrideWithValue(saved),
      businessRepositoryProvider.overrideWithValue(biz),
      listingsRepositoryProvider.overrideWithValue(listings),
      searchRepositoryProvider.overrideWithValue(search),
      placesRepositoryProvider.overrideWithValue(places),
    ],
  );

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 4; i++) {
      await t.pump(const Duration(milliseconds: 50));
    }
  }

  testWidgets('saving a business makes it appear on Saved without a restart; unsave removes it', (
    t,
  ) async {
    final inList = find.descendant(of: find.byType(SavedCard), matching: find.text('Sweet Bakery'));
    final router = await pump(t);
    await settle(t);
    expect(find.text('Nothing saved yet'), findsOneWidget);

    router.push('/business/sweet-bakery-ab12');
    await settle(t);
    await t.tap(find.widgetWithText(OutlinedButton, 'Save').first);
    await settle(t);
    verify(() => biz.setSaved('b1', true)).called(1);

    Navigator.of(t.element(find.byType(BusinessScreen))).pop();
    for (var i = 0; i < 6; i++) {
      await t.pump(const Duration(milliseconds: 300));
    }
    await settle(t);
    expect(find.byType(BusinessScreen).hitTestable(), findsNothing);
    expect(inList, findsOneWidget, reason: 'list refetched after the save');
    expect(find.text('Nothing saved yet'), findsNothing);

    await t.tap(find.byTooltip('Remove Sweet Bakery from saved'));
    await settle(t);
    verify(() => saved.unsave(any())).called(1);
    expect(inList, findsNothing);
    expect(find.text('Nothing saved yet'), findsOneWidget);
  });
}
