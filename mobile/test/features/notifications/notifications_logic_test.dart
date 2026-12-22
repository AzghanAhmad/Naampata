import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/features/notifications/domain/href_mapper.dart';
import 'package:naampata_mobile/features/notifications/domain/notification_models.dart';

void main() {
  group('AppNotification.fromJson (contract 3.12 shape)', () {
    test('parses a real-shaped row', () {
      final n = AppNotification.fromJson({
        'id': 'n1',
        'category': 'REVIEWS',
        'title': 'New review',
        'body': 'Someone reviewed you',
        'href': '/account/reviews',
        'read': false,
        'createdAt': '2026-03-01T10:00:00.000Z',
      });
      expect(n.id, 'n1');
      expect(n.category, NotificationCategory.reviews);
      expect(n.read, isFalse);
      expect(n.href, '/account/reviews');
      expect(n.createdAt, DateTime.utc(2026, 3, 1, 10));
    });

    test('null or empty href becomes null; unknown category is system', () {
      expect(AppNotification.fromJson({'id': 'a', 'category': 'WHAT', 'href': null}).href, isNull);
      expect(AppNotification.fromJson({'id': 'a', 'href': ''}).href, isNull);
      expect(
        AppNotification.fromJson({'id': 'a', 'category': 'WHAT'}).category,
        NotificationCategory.system,
      );
    });

    test('asRead keeps everything else', () {
      final n = AppNotification.fromJson({'id': 'a', 'title': 'T', 'read': false}).asRead();
      expect(n.read, isTrue);
      expect(n.title, 'T');
    });
  });

  group('nativeRouteForHref', () {
    final cases = <String?, String?>{
      '/account/reviews': '/account/reviews',
      '/account/messages': '/chat',
      '/account/messages/abc': '/chat',
      '/account/requests': '/requests',
      '/account/saved': '/saved',
      '/account/following': '/following',
      '/account/security': '/settings/security',
      '/account/notifications': '/settings/notifications',
      '/account/history': '/settings/activity',
      '/account/settings': '/settings',
      '/account/profile': '/profile/edit',
      '/account': '/profile',
      '/support': '/support',
      '/support/3f2a-bc': '/support/3f2a-bc',
      '/contact': '/support/new',
      '/business/joes-cafe': '/business/joes-cafe',
      '/pk/lahore/joes-cafe': '/business/joes-cafe',
      '/pk/lahore/joes-cafe/': '/business/joes-cafe',
      '/account/reviews?x=1#top': '/account/reviews',
      'https://naampata.com/account/saved': '/saved',
      // No screen in the app: stay.
      '/account/business/requests': null,
      '/account/business': null,
      '/business/posts': null,
      '/appeals/123': null,
      '/queues': null,
      'https://evil.example/account/saved': null,
      '//evil.example/account/saved': null,
      'account/saved': null,
      '': null,
      null: null,
      '/': null,
    };
    cases.forEach((href, route) {
      test('$href -> $route', () => expect(nativeRouteForHref(href), route));
    });
  });
}
