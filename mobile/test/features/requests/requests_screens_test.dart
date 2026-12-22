import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/features/requests/data/request_repository.dart';
import 'package:naampata_mobile/features/requests/domain/request_models.dart';
import 'package:naampata_mobile/features/requests/presentation/request_form_screen.dart';
import 'package:naampata_mobile/features/requests/presentation/requests_screen.dart';

import '../../helpers/engagement_pump.dart';
import 'request_fixtures.dart';

class MockRequestRepo extends Mock implements RequestRepository {}

Paged<ConsumerRequest> page(List<ConsumerRequest> items) =>
    Paged(items: items, page: 1, limit: 50, total: items.length, totalPages: 1);

final _cats = [
  const CategoryNode(
    id: 'p1',
    name: 'Home services',
    children: [
      CategoryNode(id: 'c1', name: 'Plumber'),
      CategoryNode(id: 'c2', name: 'Electrician'),
      CategoryNode(id: 'c3', name: 'Painter'),
      CategoryNode(id: 'c4', name: 'Carpenter'),
    ],
  ),
  const CategoryNode(id: 'p2', name: 'Other'),
];

void main() {
  late MockRequestRepo repo;
  setUpAll(() {
    registerFallbackValue(
      const RequestDraft(title: '', description: '', categoryIds: [], place: PlaceSelection()),
    );
  });
  setUp(() {
    repo = MockRequestRepo();
    when(() => repo.categories()).thenAnswer((_) async => _cats);
    when(() => repo.countries())
        .thenAnswer((_) async => const [Country(code: 'PK', name: 'Pakistan')]);
    when(() => repo.cities('PK', q: any(named: 'q'))).thenAnswer(
      (_) async => const [
        CityRef(id: 'city1', name: 'Lahore', region: 'Punjab'),
        CityRef(id: 'city2', name: 'Karachi', region: 'Sindh'),
      ],
    );
    when(() => repo.cityName(any())).thenAnswer((_) async => 'Lahore');
  });

  List<Override> ov() => [requestRepositoryProvider.overrideWithValue(repo)];

  group('list', () {
    testWidgets('card shows title, categories, badge and the web summary text', (t) async {
      final soon = DateTime.now()
          .add(const Duration(hours: 4, minutes: 30))
          .toUtc()
          .toIso8601String();
      when(() => repo.mine(page: any(named: 'page'))).thenAnswer(
        (_) async => page([
          ConsumerRequest.fromJson({
            ...requestJson(expiresAt: soon),
            'createdAt': DateTime.now().toUtc().toIso8601String(),
          }),
        ]),
      );
      await pumpFeature(t, const RequestsScreen(), overrides: ov());
      await t.pump();
      await t.pump();
      expect(find.text('AC repair for split unit'), findsOneWidget);
      expect(find.text('Live'), findsWidgets);
      expect(find.text('Plumber, Electrician'), findsOneWidget);
      expect(
        find.text('Sent to 3 businesses · 2 businesses responded · Expires in 4 hours'),
        findsOneWidget,
      );
      expect(find.text('Edit'), findsOneWidget);
      expect(find.text('Mark as solved'), findsOneWidget);
      expect(find.text('View responses'), findsOneWidget);
    });

    testWidgets('chips filter Live / Closed / Expired and closed offers Repost', (t) async {
      final future = DateTime.now().add(const Duration(days: 3)).toUtc().toIso8601String();
      when(() => repo.mine(page: any(named: 'page'))).thenAnswer(
        (_) async => page([
          ConsumerRequest.fromJson({
            ...requestJson(expiresAt: future),
            'id': 'a',
            'title': 'Live one',
          }),
          ConsumerRequest.fromJson({
            ...requestJson(status: 'CLOSED', expiresAt: future),
            'id': 'b',
            'title': 'Closed one',
          }),
          ConsumerRequest.fromJson({
            ...requestJson(expiresAt: '2020-01-01T00:00:00.000Z'),
            'id': 'c',
            'title': 'Old one',
          }),
        ]),
      );
      await pumpFeature(t, const RequestsScreen(), overrides: ov());
      await t.pump();
      await t.pump();
      expect(find.text('Live one'), findsOneWidget);
      await t.tap(find.widgetWithText(ChoiceChip, 'Closed'));
      await t.pump();
      expect(find.text('Closed one'), findsOneWidget);
      expect(find.text('Live one'), findsNothing);
      expect(find.text('Repost'), findsOneWidget);
      await t.tap(find.widgetWithText(ChoiceChip, 'Expired'));
      await t.pump();
      expect(find.text('Old one'), findsOneWidget);
    });

    testWidgets('Mark as solved confirms, then PATCHes close', (t) async {
      final future = DateTime.now().add(const Duration(days: 3)).toUtc().toIso8601String();
      when(
        () => repo.mine(page: any(named: 'page')),
      ).thenAnswer((_) async => page([ConsumerRequest.fromJson(requestJson(expiresAt: future))]));
      when(() => repo.close('q1')).thenAnswer((_) async {});
      await pumpFeature(t, const RequestsScreen(), overrides: ov());
      await t.pump();
      await t.pump();
      await t.tap(find.text('Mark as solved'));
      await t.pumpAndSettle();
      expect(find.text('Mark as solved?'), findsOneWidget);
      await t.tap(find.widgetWithText(TextButton, 'Mark as solved').last);
      await t.pumpAndSettle();
      verify(() => repo.close('q1')).called(1);
    });

    testWidgets('empty state offers posting; error offers retry', (t) async {
      when(() => repo.mine(page: any(named: 'page'))).thenAnswer((_) async => page(const []));
      await pumpFeature(t, const RequestsScreen(), overrides: ov());
      await t.pump();
      await t.pump();
      expect(find.text('No Requests yet'), findsOneWidget);
      expect(find.widgetWithText(OutlinedButton, 'Post a Request'), findsOneWidget);
    });

    testWidgets('load error shows retry', (t) async {
      when(() => repo.mine(page: any(named: 'page'))).thenThrow(ApiException.noNetwork);
      await pumpFeature(t, const RequestsScreen(), overrides: ov());
      await t.pump();
      await t.pump();
      expect(find.text('Try again'), findsOneWidget);
    });
  });

  group('form', () {
    Future<void> pumpForm(WidgetTester t) =>
        pumpFeature(t, const Scaffold(body: RequestForm()), overrides: ov());

    testWidgets('empty submit shows every rule and does not call the API', (t) async {
      await pumpForm(t);
      await t.pump();
      await t.pump();
      final post = find.widgetWithText(FilledButton, 'Post Request');
      await t.ensureVisible(post);
      await t.tap(post);
      await t.pump();
      expect(find.text('Select 1 to 3 categories.'), findsOneWidget);
      expect(find.textContaining('short title'), findsOneWidget);
      expect(find.textContaining('little more detail'), findsOneWidget);
      expect(find.textContaining('Tell us where you need it'), findsOneWidget);
      verifyNever(() => repo.create(any()));
    });

    testWidgets('categories: parent headings, children chips, at most 3', (t) async {
      await pumpForm(t);
      await t.pump();
      await t.pump();
      expect(find.text('Home services'), findsOneWidget);
      for (final n in ['Plumber', 'Electrician', 'Painter']) {
        await t.tap(find.widgetWithText(FilterChip, n));
        await t.pump();
      }
      final fourth = t.widget<FilterChip>(find.widgetWithText(FilterChip, 'Carpenter'));
      expect(fourth.onSelected, isNull);
    });

    testWidgets('valid submit posts the documented body; daily limit error shown readably', (
      t,
    ) async {
      when(() => repo.create(any())).thenThrow(
        ApiException.fromEnvelope(409, {
          'success': false,
          'error': {
            'statusCode': 409,
            'code': 'CONFLICT',
            'message': "You've reached today's limit of 3 requests. Try again tomorrow.",
          },
        }),
      );
      await pumpForm(t);
      await t.pump();
      await t.pump();
      await t.tap(find.widgetWithText(FilterChip, 'Plumber'));
      await t.pump();
      final fields = find.byType(TextFormField);
      await t.enterText(fields.at(0), 'Fix my sink');
      await t.enterText(fields.at(1), 'The kitchen sink leaks badly.');
      // Country is preset from the signed-in user (PK); pick a city.
      await t.pump();
      await t.pump();
      await t.ensureVisible(find.text('Lahore').first);
      await t.tap(find.text('Lahore').first);
      await t.pump();
      final post = find.widgetWithText(FilledButton, 'Post Request');
      await t.ensureVisible(post);
      await t.tap(post);
      await t.pump();
      await t.pump();
      final d = verify(() => repo.create(captureAny())).captured.single as RequestDraft;
      expect(d.toBody()['title'], 'Fix my sink');
      expect(d.toBody()['cityIds'], ['city1']);
      expect(d.toBody()['categoryIds'], ['c1']);
      expect(find.textContaining("today's limit"), findsOneWidget);
    });
  });
}
