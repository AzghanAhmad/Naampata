import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/businesses/data/my_business_repository.dart';
import 'package:naampata_mobile/features/businesses/domain/my_business_models.dart';
import 'package:naampata_mobile/features/home/presentation/greeting_banner.dart';
import 'package:naampata_mobile/features/home/presentation/my_businesses_section.dart';
import 'package:naampata_mobile/features/profile/presentation/url_opener.dart';
import 'package:naampata_mobile/features/saved/data/saved_repository.dart';

import '../../helpers/feature_pump.dart';
import '../businesses/my_business_test.dart' show MockMyBusinessRepository, mineJson;

class MockSavedRepository extends Mock implements SavedRepository {}

void main() {
  late MockMyBusinessRepository repo;
  late MockSavedRepository saved;
  setUp(() {
    repo = MockMyBusinessRepository();
    saved = MockSavedRepository();
    when(() => saved.saved()).thenAnswer((_) async => []);
  });

  Future<List<Uri>> pump(
    WidgetTester tester, {
    bool signedIn = true,
    Widget child = const MyBusinessesSection(),
    Size size = const Size(360, 800),
    double scale = 1,
  }) async {
    final opened = <Uri>[];
    await pumpFeature(
      tester,
      child: SingleChildScrollView(child: child),
      user: signedIn ? testUser() : null,
      size: size,
      textScale: scale,
      stubs: const ['/my-business', '/notifications', '/login'],
      overrides: [
        myBusinessRepositoryProvider.overrideWithValue(repo),
        savedRepositoryProvider.overrideWithValue(saved),
        urlOpenerProvider.overrideWithValue((u) async {
          opened.add(u);
          return true;
        }),
      ],
    );
    await tester.pump();
    await tester.pump();
    return opened;
  }

  testWidgets('signed in with one business: card + Manage', (tester) async {
    when(() => repo.mine()).thenAnswer((_) async => MyBusiness.fromJson(mineJson()));
    await pump(tester);
    expect(find.text('My businesses'), findsOneWidget);
    expect(find.text('Sweet Bakery'), findsOneWidget);
    expect(find.text('Live'), findsOneWidget);
    expect(find.text('PAID'), findsOneWidget);
    expect(find.byKey(const Key('my-businesses-manage')), findsOneWidget);
    await tester.tap(find.text('Sweet Bakery'));
    await tester.pumpAndSettle();
    expect(find.text('STUB /my-business'), findsOneWidget);
  });

  testWidgets('none: List your business opens the website', (tester) async {
    when(() => repo.mine()).thenAnswer((_) async => null);
    final opened = await pump(tester);
    expect(find.text('List your business'), findsOneWidget);
    await tester.tap(find.text('List your business'));
    await tester.pump();
    expect(opened.single.toString(), 'https://naampata.com/account/business/new');
  });

  testWidgets('guest: section hidden', (tester) async {
    await pump(tester, signedIn: false);
    expect(find.text('My businesses'), findsNothing);
    expect(find.text('List your business'), findsNothing);
  });

  testWidgets('error shows inline retry and recovers', (tester) async {
    var n = 0;
    when(() => repo.mine()).thenAnswer((_) async {
      if (n++ == 0) throw ApiException.noNetwork;
      return null;
    });
    await pump(tester);
    expect(find.byKey(const Key('my-businesses-retry')), findsOneWidget);
    await tester.tap(find.byKey(const Key('my-businesses-retry')));
    await tester.pump();
    await tester.pump();
    expect(find.text('List your business'), findsOneWidget);
  });

  group('greeting banner', () {
    Future<void> pumpBanner(WidgetTester tester, {bool signedIn = true, double scale = 1}) => pump(
      tester,
      signedIn: signedIn,
      child: GreetingBanner(now: DateTime(2026, 1, 1, 9)),
      scale: scale,
    );

    testWidgets('signed in: name, unread, counts, no weather, no overflow', (tester) async {
      when(() => repo.mine()).thenAnswer((_) async => MyBusiness.fromJson(mineJson()));
      await pumpBanner(tester, scale: 1.3);
      expect(find.text('Good Morning'), findsOneWidget);
      expect(find.text('Welcome back to NAAMPATA'), findsOneWidget);
      expect(find.text('unread notifications'), findsOneWidget);
      expect(find.byKey(const Key('greeting-unread')), findsOneWidget);
      expect(find.textContaining('°'), findsNothing);
      expect(find.textContaining(RegExp('weather', caseSensitive: false)), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('unread notifications'));
      await tester.pumpAndSettle();
      expect(find.text('STUB /notifications'), findsOneWidget);
    });

    testWidgets('errors show a dash, never a zero', (tester) async {
      when(() => repo.mine()).thenAnswer((_) async => throw ApiException.noNetwork);
      when(() => saved.saved()).thenAnswer((_) async => throw ApiException.noNetwork);
      await pumpBanner(tester);
      expect(
        find.descendant(of: find.byKey(const Key('greeting-saved')), matching: find.text('–')),
        findsOneWidget,
      );
      expect(
        find.descendant(of: find.byKey(const Key('greeting-mine')), matching: find.text('–')),
        findsOneWidget,
      );
    });

    testWidgets('guest: Join card and sign in, no overflow at 360x640', (tester) async {
      await pumpBanner(tester, signedIn: false);
      expect(find.text('Welcome'), findsOneWidget);
      expect(find.text('Join NAAMPATA'), findsOneWidget);
      expect(find.byKey(const Key('greeting-unread')), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('large text stacks the card below without overflow', (tester) async {
      when(() => repo.mine()).thenAnswer((_) async => null);
      await pumpBanner(tester, scale: 2.0);
      expect(tester.takeException(), isNull);
    });
  });
}
