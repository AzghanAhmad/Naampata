import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:naampata_mobile/features/requests/data/request_repository.dart';
import 'package:naampata_mobile/features/requests/domain/request_models.dart';

import 'request_fixtures.dart';

void main() {
  setUpAll(() => initializeDateFormatting('en_GB'));
  final t0 = DateTime.utc(2026, 12, 1, 8);

  group('ConsumerRequest', () {
    test('parses the contract shape', () {
      final r = ConsumerRequest.fromJson(requestJson(expiresAt: '2026-12-08T08:00:00.000Z'));
      expect(r.categoryIds, ['c1', 'c2']);
      expect(r.cityIds, ['city1']);
      expect(r.scope, RequestScope.local);
      expect(r.radiusKm, 10);
      expect(r.matchedCount, 3);
      expect(r.expiresAt, DateTime.utc(2026, 12, 8, 8));
    });

    test('falls back to single ids and defaults', () {
      final r = ConsumerRequest.fromJson({
        'id': 'q2',
        'title': 'x',
        'categoryId': 'c9',
        'cityId': null,
        'countryCode': 'PK',
        'status': 'OPEN',
        'createdAt': '2026-12-01T08:00:00.000Z',
      });
      expect(r.categoryIds, ['c9']);
      expect(r.effectiveScope, RequestScope.national);
      expect(r.matchedCount, 0);
    });

    test('state: Live, Closed (status), Expired (past expiresAt)', () {
      final live = ConsumerRequest.fromJson(requestJson(expiresAt: '2026-12-08T08:00:00.000Z'));
      expect(live.stateAt(t0.add(const Duration(days: 1))), RequestState.live);
      expect(live.stateAt(t0.add(const Duration(days: 8))), RequestState.expired);
      final closed = ConsumerRequest.fromJson(
        requestJson(status: 'CLOSED', expiresAt: '2026-12-08T08:00:00.000Z'),
      );
      expect(closed.stateAt(t0), RequestState.closed);
    });

    test('missing expiresAt means created + 7 days like the web', () {
      final r = ConsumerRequest.fromJson(requestJson());
      expect(r.effectiveExpiry, t0.add(const Duration(days: 7)));
      expect(r.stateAt(t0.add(const Duration(days: 6))), RequestState.live);
      expect(r.stateAt(t0.add(const Duration(days: 7, minutes: 1))), RequestState.expired);
    });

    test('summary line: plural, with expiry while live', () {
      final r = ConsumerRequest.fromJson(requestJson(expiresAt: '2026-12-01T12:30:00.000Z'));
      expect(
        r.summaryLine(now: t0),
        'Sent to 3 businesses · 2 businesses responded · Expires in 4 hours',
      );
    });

    test('summary line: singular "Sent to 1 business" and "1 business responded"', () {
      final r = ConsumerRequest.fromJson(
        requestJson(matched: 1, responses: 1, expiresAt: '2026-12-01T08:20:00.000Z'),
      );
      expect(
        r.summaryLine(now: t0),
        'Sent to 1 business · 1 business responded · Expires in 20 minutes',
      );
    });

    test('summary line: zero, and no expiry part once closed or expired', () {
      final closed = ConsumerRequest.fromJson(
        requestJson(status: 'CLOSED', matched: 0, responses: 0),
      );
      expect(closed.summaryLine(now: t0), 'Sent to 0 businesses · 0 businesses responded');
      final expired = ConsumerRequest.fromJson(requestJson(expiresAt: '2026-12-02T08:00:00.000Z'));
      expect(expired.summaryLine(now: t0.add(const Duration(days: 3))), isNot(contains('Expires')));
    });
  });

  group('RequestValidation', () {
    test('title 5-120 and no links', () {
      expect(RequestValidation.title('abcd'), isNotNull);
      expect(RequestValidation.title('abcde'), isNull);
      expect(RequestValidation.title('a' * 121), isNotNull);
      expect(RequestValidation.title('see www.example.com'), isNotNull);
    });
    test('description 10-2000', () {
      expect(RequestValidation.description('short'), isNotNull);
      expect(RequestValidation.description('long enough text'), isNull);
      expect(RequestValidation.description('a' * 2001), isNotNull);
    });
    test('budget <= 100', () {
      expect(RequestValidation.budget('a' * 100), isNull);
      expect(RequestValidation.budget('a' * 101), isNotNull);
    });
    test('categories 1-3', () {
      expect(RequestValidation.categories([]), isNotNull);
      expect(RequestValidation.categories(['a', 'b', 'c']), isNull);
      expect(RequestValidation.categories(['a', 'b', 'c', 'd']), isNotNull);
    });
    test('place depends on scope', () {
      expect(RequestValidation.place(const PlaceSelection()), isNotNull);
      expect(
        RequestValidation.place(
          const PlaceSelection(
            cities: [CityRef(id: '1', name: 'Lahore')],
          ),
        ),
        isNull,
      );
      expect(
        RequestValidation.place(const PlaceSelection(scope: RequestScope.national)),
        isNotNull,
      );
      expect(
        RequestValidation.place(
          const PlaceSelection(scope: RequestScope.national, countryCode: 'PK'),
        ),
        isNull,
      );
      expect(
        RequestValidation.place(const PlaceSelection(scope: RequestScope.international)),
        isNull,
      );
    });
  });

  group('RequestDraft.toBody sends only documented fields', () {
    test('local, one city', () {
      final b = const RequestDraft(
        title: ' Need AC ',
        description: 'Details here ok',
        categoryIds: ['c1'],
        place: PlaceSelection(
          countryCode: 'PK',
          cities: [CityRef(id: 'city1', name: 'Lahore')],
          radiusKm: 25,
        ),
        budget: ' 50 ',
        photos: ['https://x/y.jpg'],
      ).toBody();
      expect(b, {
        'title': 'Need AC',
        'description': 'Details here ok',
        'categoryIds': ['c1'],
        'scope': 'LOCAL',
        'cityIds': ['city1'],
        'countryCode': 'PK',
        'radiusKm': 25,
        'budget': '50',
        'photos': ['https://x/y.jpg'],
      });
    });
    test('worldwide has no country, cities or radius', () {
      final b = const RequestDraft(
        title: 'Need AC',
        description: 'Details here ok',
        categoryIds: ['c1'],
        place: PlaceSelection(scope: RequestScope.international, countryCode: 'PK'),
      ).toBody();
      expect(b.keys, unorderedEquals(['title', 'description', 'categoryIds', 'scope']));
    });
  });
}
