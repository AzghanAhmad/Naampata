import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/home/presentation/home_screen.dart';
import 'package:naampata_mobile/shared/widgets/widgets.dart';
import 'package:naampata_mobile/features/search/data/search_repository.dart';
import 'package:naampata_mobile/features/search/domain/category.dart';

import '../../helpers/browse_pump.dart';

void main() {
  late MockSearchRepository repo;
  setUp(() => repo = MockSearchRepository());

  testWidgets('hero, search entry, place, trending, real categories, post kinds', (tester) async {
    when(() => repo.categories()).thenAnswer(
      (_) async => CategoryTree([
        for (var i = 0; i < 25; i++)
          CategoryNode.fromJson({
            'id': 'c$i',
            'name': 'Category $i',
            'sortOrder': i,
            'children': [],
          }),
      ]),
    );
    await pumpBrowse(
      tester,
      const HomeScreen(),
      size: const Size(420, 4000),
      overrides: [searchRepositoryProvider.overrideWithValue(repo)],
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.text('Find local businesses near you'), findsWidgets);
    expect(find.byKey(const Key('home-search')), findsOneWidget);
    expect(find.text('Worldwide'), findsOneWidget);
    for (final s in [
      'bakery',
      'plumber near me',
      'dentist',
      'mobile repair',
      'tutor',
      'car wash',
      'wedding photographer',
      'web design',
    ]) {
      expect(find.text(s), findsOneWidget, reason: s);
    }
    // at most 20 tiles, names straight from the API, no counts
    expect(
      find.byWidgetPredicate((w) => w is AppCard && '${w.key}'.contains("'category-")),
      findsNWidgets(20),
    );
    expect(find.text('Category 0'), findsOneWidget);
    expect(find.text('Category 24'), findsNothing);
    for (final k in ['OFFER', 'EVENT', 'AUCTION', 'OPPORTUNITY']) {
      expect(find.byKey(Key('kind-$k')), findsOneWidget);
    }
    expect(find.textContaining('Location is off'), findsNothing);
  });

  testWidgets('categories failing shows an error with retry; the rest of Home stays', (
    tester,
  ) async {
    var calls = 0;
    when(() => repo.categories()).thenAnswer((_) async {
      calls++;
      if (calls == 1) throw ApiException.noNetwork;
      return CategoryTree([
        CategoryNode.fromJson({'id': 'a', 'name': 'Bakery', 'children': []}),
      ]);
    });
    await pumpBrowse(
      tester,
      const HomeScreen(),
      size: const Size(420, 4000),
      overrides: [searchRepositoryProvider.overrideWithValue(repo)],
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text("Couldn't load categories"), findsOneWidget);
    expect(find.textContaining('No internet connection'), findsOneWidget);
    expect(find.text('Find local businesses near you'), findsWidgets);
    await tester.tap(find.text('Try again'));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Bakery'), findsOneWidget);
  });
}
