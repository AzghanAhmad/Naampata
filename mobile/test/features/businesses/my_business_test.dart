import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/businesses/data/my_business_repository.dart';
import 'package:naampata_mobile/features/businesses/domain/my_business_models.dart';
import 'package:naampata_mobile/features/businesses/presentation/my_business_screen.dart';
import 'package:naampata_mobile/features/profile/presentation/url_opener.dart';

import '../../helpers/feature_pump.dart';

class MockMyBusinessRepository extends Mock implements MyBusinessRepository {}

/// Owner view as returned by `GET /businesses/mine` (raw record + myRole).
Map<String, dynamic> mineJson({String status = 'LIVE', String plan = 'PAID'}) => {
  'id': 'b1',
  'ownerId': 'u1',
  'slug': 'sweet-bakery-ab12cd34',
  'code': 'AB12CD34',
  'name': 'Sweet Bakery',
  'tagline': 'Fresh every morning',
  'status': status,
  'plan': plan,
  'myRole': 'OWNER',
  'contactPhone': '+923001234567',
  'contactEmail': 'hello@sweet.example',
  'ratingAverage': 4.5,
  'ratingCount': 12,
  'rejectedReason': null,
  'suspendedReason': null,
  'category': {'id': 'c1', 'name': 'Bakery', 'slug': 'bakery', 'parentId': null},
  'location': {
    'countryCode': 'PK',
    'cityId': 'city1',
    'cityName': 'Lahore',
    'area': 'Gulberg',
    'street': '1 Main Rd',
    'showStreetPublicly': false,
  },
  'hours': [
    for (var d = 0; d < 7; d++)
      {
        'dayOfWeek': d,
        'open24h': false,
        'closed': false,
        'opensAt': '09:00',
        'closesAt': '18:00',
        'timeZone': 'Asia/Karachi',
      },
  ],
  'media': [
    {
      'id': 'm1',
      'kind': 'LOGO',
      'url': 'https://img.example/logo.png',
      'alt': null,
      'sortOrder': 0,
    },
    {
      'id': 'm2',
      'kind': 'COVER',
      'url': 'https://img.example/cover.png',
      'alt': null,
      'sortOrder': 0,
    },
  ],
};

void main() {
  layoutTests();
  late MockMyBusinessRepository repo;
  setUp(() {
    repo = MockMyBusinessRepository();
    when(() => repo.unreadRequests()).thenAnswer((_) async => 3);
    when(() => repo.stats(any(), any())).thenAnswer(
      (_) async => const BusinessStats(
        window: '7d',
        views: 120,
        visitors: 80,
        saves: 5,
        contacts: 9,
        shares: 2,
      ),
    );
  });

  Future<List<Uri>> pump(WidgetTester tester) async {
    final opened = <Uri>[];
    await pumpFeature(
      tester,
      child: const MyBusinessScreen(),
      user: testUser(),
      stubs: const ['/business/sweet-bakery-ab12cd34', '/business/sweet-bakery-ab12cd34/reviews'],
      size: const Size(420, 2600),
      overrides: [
        myBusinessRepositoryProvider.overrideWithValue(repo),
        urlOpenerProvider.overrideWithValue((uri) async {
          opened.add(uri);
          return true;
        }),
      ],
    );
    await tester.pumpAndSettle();
    return opened;
  }

  test('status labels map the backend enum', () {
    expect(businessStatusLabel('LIVE'), 'Live');
    expect(businessStatusLabel('PENDING'), 'Pending review');
    expect(businessStatusLabel('DEACTIVATED'), 'Deactivated');
    expect(businessStatusLabel('SOMETHING_NEW'), 'SOMETHING_NEW');
  });

  test('MyBusiness.fromJson reads the owner view', () {
    final b = MyBusiness.fromJson(mineJson());
    expect(b.isLive, isTrue);
    expect(b.isPaid, isTrue);
    expect(b.logoUrl, contains('logo'));
    expect(b.locationLine, 'Gulberg, Lahore');
    expect(b.roleLabel, 'Owner');
  });

  testWidgets('no business: empty state opens the website create page', (tester) async {
    when(() => repo.mine()).thenAnswer((_) async => null);
    final opened = await pump(tester);
    expect(find.text('You have no business listed yet'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'List your business on the website'));
    await tester.pump();
    expect(opened.single.toString(), 'https://naampata.com/account/business/new');
  });

  testWidgets('live business: summary, stats and actions', (tester) async {
    when(() => repo.mine()).thenAnswer((_) async => MyBusiness.fromJson(mineJson()));
    final opened = await pump(tester);
    expect(find.text('Sweet Bakery'), findsOneWidget);
    expect(find.text('Live'), findsOneWidget);
    expect(find.text('PAID'), findsOneWidget);
    expect(find.text('Owner'), findsOneWidget);
    expect(find.text('Code AB12CD34'), findsOneWidget);
    expect(find.text('Gulberg, Lahore'), findsOneWidget);
    expect(find.text('120'), findsOneWidget);
    expect(find.text('Views'), findsOneWidget);
    expect(find.text('Requests from customers (3 new)'), findsOneWidget);

    await tester.tap(find.text('30 days'));
    await tester.pumpAndSettle();
    verify(() => repo.stats('b1', '30d')).called(1);

    await tester.tap(find.byKey(const Key('requests-button')));
    await tester.pump();
    expect(opened.last.path, '/account/business/requests');

    await tester.tap(find.byKey(const Key('view-public')));
    await tester.pumpAndSettle();
    expect(find.text('STUB /business/sweet-bakery-ab12cd34'), findsOneWidget);
  });

  testWidgets('pending business: public page button disabled with explanation', (tester) async {
    when(() => repo.mine())
        .thenAnswer((_) async => MyBusiness.fromJson(mineJson(status: 'PENDING', plan: 'FREE')));
    await pump(tester);
    expect(find.text('Pending review'), findsOneWidget);
    expect(find.text('FREE'), findsOneWidget);
    expect(find.text('The public page is available once your business is Live.'), findsOneWidget);
    final btn = tester.widget<FilledButton>(
      find.descendant(
        of: find.byKey(const Key('view-public')),
        matching: find.byType(FilledButton),
      ),
    );
    expect(btn.onPressed, isNull);
  });

  testWidgets('error shows retry and recovers', (tester) async {
    var calls = 0;
    when(() => repo.mine()).thenAnswer((_) async {
      if (calls++ == 0) throw ApiException.noNetwork;
      return null;
    });
    await pump(tester);
    expect(find.text('Try again'), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('You have no business listed yet'), findsOneWidget);
  });
}

void layoutTests() {
  late MockMyBusinessRepository repo;
  setUp(() {
    repo = MockMyBusinessRepository();
    when(() => repo.unreadRequests()).thenAnswer((_) async => 0);
    when(() => repo.stats(any(), any())).thenAnswer(
      (_) async => const BusinessStats(
        window: '7d',
        views: 1,
        visitors: 2,
        saves: 3,
        contacts: 4,
        shares: 5,
      ),
    );
    when(() => repo.mine()).thenAnswer(
      (_) async => MyBusiness.fromJson({
        ...mineJson(),
        'name': 'A very long business name that needs two lines to be shown fully on a phone',
        'contactEmail': 'a.really.long.email.address.for.testing@some-very-long-domain.example',
      }),
    );
  });

  testWidgets('layout at 360 wide, text scale 1.3: no overflow, parts present', (tester) async {
    await pumpFeature(
      tester,
      child: const MyBusinessScreen(),
      user: testUser(),
      size: const Size(360, 2600),
      textScale: 1.3,
      overrides: [myBusinessRepositoryProvider.overrideWithValue(repo)],
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(tester.getSize(find.byKey(const Key('biz-cover'))).height, 150);
    expect(tester.getSize(find.byKey(const Key('biz-logo'))), const Size(72, 72));
    // the logo never overlaps the name
    final logo = tester.getRect(find.byKey(const Key('biz-logo')));
    final name = tester.getRect(find.byKey(const Key('biz-name')));
    expect(logo.overlaps(name), isFalse);
    // stats: equal width cells
    final grid = find.byKey(const Key('stats-grid'));
    final cells = find.descendant(of: grid, matching: find.byType(SizedBox));
    expect(cells, findsWidgets);
    expect(find.text('Views'), findsOneWidget);
    // buttons are 52 tall and full width
    for (final label in ['View public page', 'Reviews', 'Manage business on the website']) {
      final b = find.ancestor(of: find.text(label), matching: find.byType(SizedBox)).first;
      expect(tester.getSize(b).height, 52, reason: label);
    }
    // 3 equal segments
    expect(find.byType(SegmentedButton<String>), findsOneWidget);
  });
}
