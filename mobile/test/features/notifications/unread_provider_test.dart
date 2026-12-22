import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';
import 'package:naampata_mobile/features/notifications/data/notifications_repository.dart';
import 'package:naampata_mobile/features/notifications/presentation/notifications_providers.dart';

import '../../helpers/feature_pump.dart';

class MockNotificationsRepository extends Mock implements NotificationsRepository {}

ProviderContainer containerFor(MockNotificationsRepository repo, {bool signedIn = true}) {
  final c = ProviderContainer(
    overrides: [
      currentUserProvider.overrideWithValue(signedIn ? testUser() : null),
      notificationsRepositoryProvider.overrideWithValue(repo),
    ],
  );
  addTearDown(c.dispose);
  return c;
}

void main() {
  testWidgets('polls every 60 s while signed in and updates the count', (tester) async {
    var count = 2;
    final repo = MockNotificationsRepository();
    when(() => repo.unreadCount()).thenAnswer((_) async => count);
    final container = containerFor(repo);

    container.listen(unreadNotificationsProvider, (_, _) {});
    await tester.pump();
    expect(container.read(unreadNotificationsProvider), 2);
    verify(() => repo.unreadCount()).called(1);

    count = 5;
    await tester.pump(const Duration(seconds: 59));
    verifyNever(() => repo.unreadCount());
    await tester.pump(const Duration(seconds: 1));
    expect(container.read(unreadNotificationsProvider), 5);

    await tester.pump(const Duration(seconds: 60));
    verify(() => repo.unreadCount()).called(2);
  });

  testWidgets('guests: count is 0 and the API is never called', (tester) async {
    final repo = MockNotificationsRepository();
    final container = containerFor(repo, signedIn: false);
    container.listen(unreadNotificationsProvider, (_, _) {});
    await tester.pump(const Duration(minutes: 3));
    expect(container.read(unreadNotificationsProvider), 0);
    verifyNever(() => repo.unreadCount());
  });

  testWidgets('a failed poll keeps the last count', (tester) async {
    var fail = false;
    final repo = MockNotificationsRepository();
    when(() => repo.unreadCount()).thenAnswer((_) async {
      if (fail) throw Exception('offline');
      return 3;
    });
    final container = containerFor(repo);
    container.listen(unreadNotificationsProvider, (_, _) {});
    await tester.pump();
    expect(container.read(unreadNotificationsProvider), 3);
    fail = true;
    await tester.pump(const Duration(seconds: 60));
    expect(container.read(unreadNotificationsProvider), 3);
  });

  testWidgets('decrement never goes below zero', (tester) async {
    final repo = MockNotificationsRepository();
    when(() => repo.unreadCount()).thenAnswer((_) async => 0);
    final container = containerFor(repo);
    final n = container.read(unreadNotificationsProvider.notifier);
    n.setCount(1);
    n.decrement();
    n.decrement();
    expect(container.read(unreadNotificationsProvider), 0);
    await tester.pump();
  });

  testWidgets('stops polling when the provider is disposed', (tester) async {
    final repo = MockNotificationsRepository();
    when(() => repo.unreadCount()).thenAnswer((_) async => 1);
    final container = ProviderContainer(
      overrides: [
        currentUserProvider.overrideWithValue(testUser()),
        notificationsRepositoryProvider.overrideWithValue(repo),
      ],
    );
    container.listen(unreadNotificationsProvider, (_, _) {});
    await tester.pump();
    container.dispose();
    clearInteractions(repo);
    await tester.pump(const Duration(minutes: 5));
    verifyNever(() => repo.unreadCount());
  });
}
