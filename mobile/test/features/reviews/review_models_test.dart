import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/features/reviews/domain/review_models.dart';

import 'review_fixtures.dart';

void main() {
  group('Review.fromJson', () {
    test('parses a full contract-shaped review', () {
      final r = Review.fromJson(reviewJson(withReply: true, photos: 2, marked: true));
      expect(r.id, 'r1');
      expect(r.authorName, 'Sara K.');
      expect(r.rating, 4);
      expect(r.status, ReviewStatus.published);
      expect(r.photos.map((p) => p.url), [
        'https://cdn.example.com/p0.jpg',
        'https://cdn.example.com/p1.jpg',
      ]);
      expect(r.reply?.body, 'Thank you for visiting!');
      expect(r.helpfulCount, 2);
      expect(r.markedHelpful, isTrue);
      expect(r.targetName, 'Cafe Noor');
      expect(r.createdAt, DateTime.utc(2026, 11, 1, 10));
    });

    test('is defensive about missing fields', () {
      final r = Review.fromJson({'id': 7, 'rating': null, 'status': 'WEIRD'});
      expect(r.id, '7');
      expect(r.rating, 0);
      expect(r.status, ReviewStatus.unknown);
      expect(r.photos, isEmpty);
      expect(r.reply, isNull);
      expect(r.authorName, isNotEmpty);
    });

    test('CHECKING is flagged', () {
      expect(Review.fromJson(reviewJson(status: 'CHECKING')).isChecking, isTrue);
      expect(ReviewStatus.checking.label, 'Checking');
    });

    test('copyWith only changes helpful fields', () {
      final r = Review.fromJson(reviewJson());
      final c = r.copyWith(helpfulCount: 5, markedHelpful: true);
      expect(c.helpfulCount, 5);
      expect(c.markedHelpful, isTrue);
      expect(c.body, r.body);
    });

    test('RatingSummary parses the business payload', () {
      final s = RatingSummary.fromJson({
        'id': 'b1',
        'name': 'Cafe',
        'ratingAverage': 4.5,
        'ratingCount': 12,
        'slug': 'cafe',
      });
      expect(s.average, 4.5);
      expect(s.count, 12);
    });
  });

  group('ReviewValidation', () {
    test('rating is required 1-5', () {
      expect(ReviewValidation.rating(0), isNotNull);
      expect(ReviewValidation.rating(6), isNotNull);
      for (final i in [1, 3, 5]) {
        expect(ReviewValidation.rating(i), isNull);
      }
    });

    test('body max 2000, optional', () {
      expect(ReviewValidation.body(null), isNull);
      expect(ReviewValidation.body('a' * 2000), isNull);
      expect(ReviewValidation.body('a' * 2001), isNotNull);
    });

    test('report reasons mirror the API enum', () {
      expect(
        ReportReason.values.map((e) => e.api),
        containsAll([
          'FAKE_OR_MISLEADING',
          'SPAM',
          'SCAM',
          'INAPPROPRIATE',
          'COPYRIGHT',
          'BANNED_OR_REGULATED',
          'DEAD_OR_UNSAFE_LINK',
          'CHILD_SAFETY',
          'OTHER',
        ]),
      );
    });
  });
}
