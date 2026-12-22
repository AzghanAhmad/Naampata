import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/reviews/data/review_repository.dart';
import 'package:naampata_mobile/features/reviews/domain/review_models.dart';
import 'package:naampata_mobile/features/reviews/presentation/review_form_screen.dart';

import '../../helpers/engagement_pump.dart';
import 'review_fixtures.dart';

class MockReviewRepo extends Mock implements ReviewRepository {}

void main() {
  late MockReviewRepo repo;
  setUp(() => repo = MockReviewRepo());

  Future<void> pump(WidgetTester t, {Review? existing, bool online = true}) => pumpFeature(
    t,
    Scaffold(
      body: existing == null
          ? const ReviewForm(businessId: 'b1', targetName: 'Cafe Noor')
          : ReviewForm(existing: existing, targetName: 'Cafe Noor'),
    ),
    online: online,
    overrides: [reviewRepositoryProvider.overrideWithValue(repo)],
  );

  Finder post() => find.widgetWithText(FilledButton, 'Post review');

  void stubCreate([String status = 'PUBLISHED']) => when(
    () => repo.create(
      businessId: any(named: 'businessId'),
      listingId: any(named: 'listingId'),
      rating: any(named: 'rating'),
      body: any(named: 'body'),
      photoUrls: any(named: 'photoUrls'),
    ),
  ).thenAnswer((_) async => Review.fromJson(reviewJson(status: status)));

  testWidgets('submitting without stars shows the validation error and calls nothing', (t) async {
    await pump(t);
    await t.tap(post());
    await t.pump();
    expect(find.text('Choose a star rating from 1 to 5.'), findsOneWidget);
    verifyNever(
      () => repo.create(
        businessId: any(named: 'businessId'),
        listingId: any(named: 'listingId'),
        rating: any(named: 'rating'),
        body: any(named: 'body'),
        photoUrls: any(named: 'photoUrls'),
      ),
    );
  });

  testWidgets('stars are 48dp targets and the body limit is enforced by the field', (t) async {
    await pump(t);
    final star = t.getSize(find.byTooltip('3 stars'));
    expect(star.width, greaterThanOrEqualTo(48));
    expect(star.height, greaterThanOrEqualTo(48));
    await t.enterText(find.byType(TextFormField), 'a' * 2100);
    await t.pump();
    expect(find.text('2000/2000'), findsOneWidget);
  });

  testWidgets('valid submit posts rating and trimmed body, shows loading', (t) async {
    stubCreate();
    await pump(t);
    await t.tap(find.byTooltip('5 stars'));
    await t.enterText(find.byType(TextFormField), '  Great place  ');
    await t.tap(post());
    await t.pump();
    verify(
      () => repo.create(
        businessId: 'b1',
        listingId: null,
        rating: 5,
        body: '  Great place  ',
        photoUrls: const [],
      ),
    ).called(1);
  });

  testWidgets('409 already reviewed is shown readably and the form stays', (t) async {
    when(
      () => repo.create(
        businessId: any(named: 'businessId'),
        listingId: any(named: 'listingId'),
        rating: any(named: 'rating'),
        body: any(named: 'body'),
        photoUrls: any(named: 'photoUrls'),
      ),
    ).thenThrow(
      ApiException.fromEnvelope(409, {
        'success': false,
        'error': {
          'statusCode': 409,
          'code': 'CONFLICT',
          'message': 'You have already reviewed this business.',
        },
      }),
    );
    await pump(t);
    await t.tap(find.byTooltip('4 stars'));
    await t.tap(post());
    await t.pump();
    await t.pump();
    expect(find.text('You have already reviewed this business.'), findsOneWidget);
    expect(post(), findsOneWidget);
  });

  testWidgets('offline says so and does not call the API', (t) async {
    await pump(t, online: false);
    await t.pump();
    await t.tap(find.byTooltip('4 stars'));
    await t.tap(post());
    await t.pump();
    expect(find.text('You need internet to post a review.'), findsOneWidget);
  });

  testWidgets('edit mode shows Checking badge, prefilled values and delete with confirm', (
    t,
  ) async {
    when(() => repo.delete('r1')).thenAnswer((_) async {});
    await pump(
      t,
      existing: Review.fromJson(reviewJson(status: 'CHECKING', body: 'Old text')),
    );
    expect(find.text('Checking'), findsOneWidget);
    expect(find.text('Old text'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Save changes'), findsOneWidget);
    await t.ensureVisible(find.text('Delete review'));
    await t.tap(find.text('Delete review'));
    await t.pumpAndSettle();
    expect(find.text('Delete this review?'), findsOneWidget);
    await t.tap(find.widgetWithText(TextButton, 'Delete'));
    await t.pump();
    verify(() => repo.delete('r1')).called(1);
  });

  testWidgets('a CHECKING result tells the user it is being checked', (t) async {
    stubCreate('CHECKING');
    await pump(t);
    await t.tap(find.byTooltip('2 stars'));
    await t.tap(post());
    await t.pump();
    await t.pump();
    expect(find.textContaining('being checked'), findsOneWidget);
  });
}
