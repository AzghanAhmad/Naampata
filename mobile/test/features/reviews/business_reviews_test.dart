import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/reviews/data/review_repository.dart';
import 'package:naampata_mobile/features/reviews/domain/review_models.dart';
import 'package:naampata_mobile/features/reviews/presentation/business_reviews_screen.dart';
import 'package:naampata_mobile/features/reviews/presentation/my_reviews_screen.dart';

import '../../helpers/engagement_pump.dart';
import 'review_fixtures.dart';

class MockReviewRepo extends Mock implements ReviewRepository {}

Paged<Review> pageOf(List<Review> items) =>
    Paged(items: items, page: 1, limit: 10, total: items.length, totalPages: 1);

void main() {
  late MockReviewRepo repo;
  setUpAll(() {
    registerFallbackValue(ReviewSort.newest);
    registerFallbackValue(ReportReason.spam);
  });
  setUp(() {
    repo = MockReviewRepo();
    when(
      () => repo.summary(
        businessId: any(named: 'businessId'),
        slug: any(named: 'slug'),
      ),
    ).thenAnswer(
      (_) async =>
          const RatingSummary(businessId: 'b1', name: 'Cafe Noor', average: 4.5, count: 12),
    );
  });

  void stubList(Future<Paged<Review>> Function(ReviewSort sort) answer) => when(
    () => repo.list(
      businessId: any(named: 'businessId'),
      listingId: any(named: 'listingId'),
      sort: any(named: 'sort'),
      page: any(named: 'page'),
    ),
  ).thenAnswer((i) => answer(i.namedArguments[#sort] as ReviewSort));

  Future<void> pump(WidgetTester t) => pumpFeature(
    t,
    const BusinessReviewsScreen(slug: 'cafe-noor', businessId: 'b1', businessName: 'Cafe Noor'),
    overrides: [reviewRepositoryProvider.overrideWithValue(repo)],
  );

  testWidgets('shows summary, reviews, owner reply and refetches on sort', (t) async {
    stubList(
      (s) async => pageOf(
        s == ReviewSort.highest
            ? [Review.fromJson(reviewJson(id: 'r9', rating: 5, body: 'Top notch'))]
            : [Review.fromJson(reviewJson(withReply: true, photos: 1))],
      ),
    );
    await pump(t);
    await t.pump();
    expect(find.text('4.5'), findsOneWidget);
    expect(find.text('12 reviews'), findsOneWidget);
    expect(find.text('Fast and friendly.'), findsOneWidget);
    expect(find.text('Thank you for visiting!'), findsOneWidget);

    await t.tap(find.text('Highest rated'));
    await t.pump();
    await t.pump();
    expect(find.text('Top notch'), findsOneWidget);
    verify(() => repo.list(businessId: 'b1', listingId: null, sort: ReviewSort.highest, page: 1))
        .called(1);
  });

  testWidgets('empty state with a call to action', (t) async {
    stubList((_) async => pageOf(const []));
    await pump(t);
    await t.pump();
    expect(find.text('No reviews yet'), findsWidgets);
    expect(find.text('Write a review'), findsWidgets);
  });

  testWidgets('error shows a message and Try again reloads', (t) async {
    var calls = 0;
    stubList((_) async {
      calls++;
      if (calls == 1) throw ApiException.noNetwork;
      return pageOf([Review.fromJson(reviewJson())]);
    });
    await pump(t);
    await t.pump();
    expect(find.text("You're offline"), findsOneWidget);
    await t.tap(find.text('Try again'));
    await t.pump();
    await t.pump();
    expect(find.text('Fast and friendly.'), findsOneWidget);
  });

  testWidgets('helpful toggles optimistically and calls the API', (t) async {
    stubList((_) async => pageOf([Review.fromJson(reviewJson(helpful: 2))]));
    when(() => repo.toggleHelpful('r1')).thenAnswer((_) async {});
    await pump(t);
    await t.pump();
    expect(find.text('Helpful · 2'), findsOneWidget);
    await t.tap(find.text('Helpful · 2'));
    await t.pump();
    expect(find.text('Helpful · 3'), findsOneWidget);
    verify(() => repo.toggleHelpful('r1')).called(1);
  });

  testWidgets('helpful failure reverts the count and shows the error', (t) async {
    stubList((_) async => pageOf([Review.fromJson(reviewJson(helpful: 2))]));
    when(() => repo.toggleHelpful('r1')).thenThrow(ApiException.noNetwork);
    await pump(t);
    await t.pump();
    await t.tap(find.text('Helpful · 2'));
    await t.pump();
    await t.pump();
    expect(find.text('Helpful · 2'), findsOneWidget);
    expect(find.textContaining('No internet connection'), findsOneWidget);
  });

  testWidgets('report sheet sends the chosen reason', (t) async {
    stubList((_) async => pageOf([Review.fromJson(reviewJson())]));
    when(() => repo.report(any(), any(), note: any(named: 'note'))).thenAnswer((_) async {});
    await pump(t);
    await t.pump();
    await t.tap(find.text('Report'));
    await t.pumpAndSettle();
    expect(find.text('Report this review'), findsOneWidget);
    await t.tap(find.text('Send report'));
    await t.pump();
    expect(find.text('Choose a reason.'), findsOneWidget);
    await t.tap(find.text('Spam'));
    await t.pump();
    await t.tap(find.text('Send report'));
    await t.pumpAndSettle();
    verify(() => repo.report('r1', ReportReason.spam, note: '')).called(1);
    expect(find.text('Thanks. We received your report.'), findsOneWidget);
  });

  testWidgets('own review offers Edit instead of helpful/report', (t) async {
    stubList((_) async => pageOf([Review.fromJson(reviewJson(authorId: 'u1'))]));
    await pump(t);
    await t.pump();
    expect(find.text('Edit'), findsOneWidget);
    expect(find.text('Report'), findsNothing);
  });

  testWidgets('My reviews: status chips filter and CHECKING badge shows', (t) async {
    when(
      () => repo.mine(
        status: any(named: 'status'),
        page: any(named: 'page'),
      ),
    ).thenAnswer((i) async {
      final s = i.namedArguments[#status] as ReviewStatus?;
      return pageOf([Review.fromJson(reviewJson(status: (s ?? ReviewStatus.checking).api))]);
    });
    await pumpFeature(
      t,
      const MyReviewsScreen(),
      overrides: [reviewRepositoryProvider.overrideWithValue(repo)],
    );
    await t.pump();
    expect(find.text('Checking'), findsWidgets);
    await t.tap(find.widgetWithText(ChoiceChip, 'Published'));
    await t.pump();
    await t.pump();
    verify(() => repo.mine(status: ReviewStatus.published, page: 1)).called(1);
  });
}
