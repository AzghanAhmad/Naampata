import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/following/domain/following_models.dart';
import 'package:naampata_mobile/features/saved/data/saved_repository.dart';
import 'package:naampata_mobile/features/saved/domain/saved_models.dart';
import 'package:naampata_mobile/features/saved/presentation/saved_screen.dart';

import '../../helpers/engagement_pump.dart';

class MockSavedRepo extends Mock implements SavedRepository {}

// Shapes taken from engagement.service.ts `listSaved` / `listFollowing`.
const _business = {
  'id': 'b1',
  'type': 'BUSINESS',
  'kind': 'LISTING',
  'title': 'Cafe Noor',
  'subtitle': 'Cafe · Lahore',
  'href': '/pk/lahore/cafe-noor-x7',
  'imageUrl': 'https://cdn.example.com/c.jpg',
  'savedAt': '2026-11-01T10:00:00.000Z',
  'unavailable': false,
};
const _listing = {
  'id': 'l1',
  'type': 'LISTING',
  'kind': 'OFFER',
  'title': 'Winter sale',
  'subtitle': 'Noor Bakers',
  'href': '/offers/l1',
  'imageUrl': null,
  'savedAt': '2026-11-02T10:00:00.000Z',
  'unavailable': false,
};
final _gone = {..._listing, 'id': 'l2', 'title': 'Old post', 'href': '', 'unavailable': true};
const _following = {
  'id': 'b2',
  'listingName': 'Green Grocer',
  'category': 'Food',
  'city': 'Karachi',
  'href': '/pk/karachi/green-grocer',
  'logoUrl': null,
  'followedAt': '2026-11-01T10:00:00.000Z',
};

void main() {
  late MockSavedRepo repo;
  setUpAll(() => registerFallbackValue(SavedItem.fromJson(_business)));
  setUp(() {
    repo = MockSavedRepo();
    when(() => repo.following()).thenAnswer((_) async => [FollowedBusiness.fromJson(_following)]);
  });

  Future<void> pump(WidgetTester t, {SavedTab tab = SavedTab.saved}) => pumpFeature(
    t,
    SavedScreen(initialTab: tab),
    overrides: [savedRepositoryProvider.overrideWithValue(repo)],
  );

  group('models', () {
    test('saved rows parse and map to native routes', () {
      final b = SavedItem.fromJson(_business);
      expect(b.isBusiness, isTrue);
      expect(b.route, '/business/cafe-noor-x7');
      final l = SavedItem.fromJson(_listing);
      expect(l.type, SavedType.listing);
      expect(l.route, '/listing/l1');
      final g = SavedItem.fromJson(_gone);
      expect(g.route, isNull);
    });

    test('following rows parse', () {
      final f = FollowedBusiness.fromJson(_following);
      expect(f.name, 'Green Grocer');
      expect(f.subtitle, 'Food · Karachi');
      expect(f.route, '/business/green-grocer');
    });

    test('slugFromHref', () {
      expect(slugFromHref('/a/b/c'), 'c');
      expect(slugFromHref(''), isNull);
    });
  });

  testWidgets('Saved: lists businesses and offers', (t) async {
    when(() => repo.saved())
        .thenAnswer((_) async => [SavedItem.fromJson(_business), SavedItem.fromJson(_listing)]);
    await pump(t);
    await t.pump();
    expect(find.text('Cafe Noor'), findsOneWidget);
    expect(find.text('Winter sale'), findsOneWidget);
    expect(find.text('Clear all'), findsOneWidget);
  });

  testWidgets('Saved: empty state tells what to do', (t) async {
    when(() => repo.saved()).thenAnswer((_) async => []);
    await pump(t);
    await t.pump();
    expect(find.text('Nothing saved yet'), findsOneWidget);
    expect(find.text('Tap Save on a business or offer to keep it here.'), findsOneWidget);
    expect(find.text('Clear all'), findsNothing);
  });

  testWidgets('Saved: error then retry', (t) async {
    var n = 0;
    when(() => repo.saved()).thenAnswer((_) async {
      if (n++ == 0) throw ApiException.noNetwork;
      return [SavedItem.fromJson(_business)];
    });
    await pump(t);
    await t.pump();
    expect(find.text('Try again'), findsOneWidget);
    await t.tap(find.text('Try again'));
    await t.pump();
    await t.pump();
    expect(find.text('Cafe Noor'), findsOneWidget);
  });

  testWidgets('Saved: removing one calls DELETE for that item and hides it', (t) async {
    when(() => repo.saved())
        .thenAnswer((_) async => [SavedItem.fromJson(_business), SavedItem.fromJson(_listing)]);
    when(() => repo.unsave(any())).thenAnswer((_) async {});
    await pump(t);
    await t.pump();
    await t.tap(find.byTooltip('Remove Winter sale from saved'));
    await t.pump();
    expect(find.text('Winter sale'), findsNothing);
    final captured = verify(() => repo.unsave(captureAny())).captured.single as SavedItem;
    expect(captured.id, 'l1');
    expect(captured.type, SavedType.listing);
  });

  testWidgets('Saved: failed removal restores the row and shows the error', (t) async {
    when(() => repo.saved()).thenAnswer((_) async => [SavedItem.fromJson(_business)]);
    when(() => repo.unsave(any())).thenThrow(ApiException.noNetwork);
    await pump(t);
    await t.pump();
    await t.tap(find.byTooltip('Remove Cafe Noor from saved'));
    await t.pump();
    await t.pump();
    expect(find.text('Cafe Noor'), findsOneWidget);
    expect(find.textContaining('No internet connection'), findsOneWidget);
  });

  testWidgets('Saved: Clear all asks for confirmation first', (t) async {
    when(() => repo.saved()).thenAnswer((_) async => [SavedItem.fromJson(_business)]);
    when(() => repo.clearSaved()).thenAnswer((_) async {});
    await pump(t);
    await t.pump();
    await t.tap(find.text('Clear all'));
    await t.pumpAndSettle();
    expect(find.text('Clear your saved list?'), findsOneWidget);
    verifyNever(() => repo.clearSaved());
    await t.tap(find.widgetWithText(TextButton, 'Clear all').last);
    await t.pumpAndSettle();
    verify(() => repo.clearSaved()).called(1);
    expect(find.text('Nothing saved yet'), findsOneWidget);
  });

  testWidgets('Saved: tapping a business opens /business/<slug>; a gone one only explains', (
    t,
  ) async {
    when(() => repo.saved())
        .thenAnswer((_) async => [SavedItem.fromJson(_business), SavedItem.fromJson(_gone)]);
    await pump(t);
    await t.pump();
    await t.tap(find.text('Old post'));
    await t.pump();
    expect(find.textContaining('no longer available'), findsOneWidget);
    await t.tap(find.text('Cafe Noor'));
    await t.pumpAndSettle();
    expect(find.text('STUB /business/cafe-noor-x7'), findsOneWidget);
  });

  testWidgets('Following segment: list, unfollow with confirm, empty state', (t) async {
    when(() => repo.saved()).thenAnswer((_) async => []);
    when(() => repo.unfollow('b2')).thenAnswer((_) async {});
    await pump(t);
    await t.pump();
    await t.tap(find.text('Following'));
    await t.pump();
    await t.pump();
    expect(find.text('Green Grocer'), findsOneWidget);
    await t.tap(find.text('Unfollow'));
    await t.pumpAndSettle();
    expect(find.text('Unfollow Green Grocer?'), findsOneWidget);
    await t.tap(find.widgetWithText(TextButton, 'Unfollow').last);
    await t.pumpAndSettle();
    verify(() => repo.unfollow('b2')).called(1);
    expect(find.text("You're not following anyone yet"), findsOneWidget);
  });
}
