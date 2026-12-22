import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/notifications/data/notifications_repository.dart';
import 'package:naampata_mobile/features/notifications/domain/notification_models.dart';
import 'package:naampata_mobile/features/notifications/presentation/notifications_providers.dart';
import 'package:naampata_mobile/features/notifications/presentation/notifications_screen.dart';

import '../../helpers/feature_pump.dart';

class MockNotificationsRepository extends Mock implements NotificationsRepository {}

AppNotification note(String id, {bool read = false, String? href = '/account/reviews'}) =>
    AppNotification.fromJson({
      'id': id,
      'category': 'REVIEWS',
      'title': 'Title $id',
      'body': 'Body $id',
      'href': href,
      'read': read,
      'createdAt': DateTime.now().subtract(const Duration(minutes: 5)).toIso8601String(),
    });

Paged<AppNotification> page(List<AppNotification> items) =>
    Paged(items: items, page: 1, limit: 20, total: items.length, totalPages: 1);

void main() {
  late MockNotificationsRepository repo;

  setUp(() {
    repo = MockNotificationsRepository();
    when(() => repo.unreadCount()).thenAnswer((_) async => 2);
    when(() => repo.markRead(any())).thenAnswer((_) async {});
    when(() => repo.markAllRead()).thenAnswer((_) async => 2);
  });

  Future<void> pumpScreen(WidgetTester tester) => pumpFeature(
    tester,
    child: const NotificationsScreen(),
    user: testUser(),
    stubs: ['/account/reviews'],
    overrides: [notificationsRepositoryProvider.overrideWithValue(repo)],
  );

  testWidgets('shows unread and read rows; unread has the dot', (tester) async {
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer((_) async => page([note('1'), note('2', read: true)]));
    await pumpScreen(tester);
    await tester.pump();
    expect(find.text('Title 1'), findsOneWidget);
    expect(find.text('Title 2'), findsOneWidget);
    expect(find.byIcon(Icons.circle), findsOneWidget);
    expect(find.text('5 min ago'), findsNWidgets(2));
  });

  testWidgets('tap marks read, updates the row and opens the mapped route', (tester) async {
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer((_) async => page([note('1')]));
    await pumpScreen(tester);
    await tester.pump();
    await tester.tap(find.text('Title 1'));
    await tester.pump();
    await tester.pump();
    verify(() => repo.markRead('1')).called(1);
    await tester.pumpAndSettle();
    expect(find.text('STUB /account/reviews'), findsOneWidget);
  });

  testWidgets('unknown href: marks read but stays on the list', (tester) async {
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer((_) async => page([note('1', href: '/account/business/followers')]));
    await pumpScreen(tester);
    await tester.pump();
    await tester.tap(find.text('Title 1'));
    await tester.pump();
    await tester.pump();
    verify(() => repo.markRead('1')).called(1);
    expect(find.text('Title 1'), findsOneWidget);
    expect(find.byIcon(Icons.circle), findsNothing);
  });

  testWidgets('Mark all read calls the API and clears the dots', (tester) async {
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer((_) async => page([note('1'), note('2')]));
    await pumpScreen(tester);
    await tester.pump();
    expect(find.byIcon(Icons.circle), findsNWidgets(2));
    await tester.tap(find.text('Mark all read'));
    await tester.pump();
    await tester.pump();
    verify(() => repo.markAllRead()).called(1);
    expect(find.byIcon(Icons.circle), findsNothing);
  });

  testWidgets('empty state', (tester) async {
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer((_) async => page([]));
    when(() => repo.unreadCount()).thenAnswer((_) async => 0);
    await pumpScreen(tester);
    await tester.pump();
    expect(find.text('No notifications yet'), findsOneWidget);
  });

  testWidgets('error shows a message and Try again reloads', (tester) async {
    var fail = true;
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer((_) async {
      if (fail) throw ApiException.noNetwork;
      return page([note('1')]);
    });
    await pumpScreen(tester);
    await tester.pump();
    expect(find.text("You're offline"), findsOneWidget);
    fail = false;
    await tester.tap(find.text('Try again'));
    await tester.pump();
    await tester.pump();
    expect(find.text('Title 1'), findsOneWidget);
  });

  testWidgets('Unread chip reloads with unread=true', (tester) async {
    when(
      () => repo.list(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        unreadOnly: any(named: 'unreadOnly'),
      ),
    ).thenAnswer(
      (i) async => page(
        i.namedArguments[#unreadOnly] == true ? [note('9')] : [note('1'), note('2', read: true)],
      ),
    );
    await pumpScreen(tester);
    await tester.pump();
    await tester.tap(find.widgetWithText(ChoiceChip, 'Unread'));
    await tester.pump();
    await tester.pump();
    verify(() => repo.list(page: 1, limit: any(named: 'limit'), unreadOnly: true)).called(1);
    expect(find.text('Title 9'), findsOneWidget);
    expect(find.text('Title 2'), findsNothing);
  });
}
