import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:naampata_mobile/core/theme/app_theme.dart';
import 'package:naampata_mobile/features/search/domain/search_models.dart';
import 'package:naampata_mobile/features/search/presentation/filters_sheet.dart';

Future<void> pumpSheet(
  WidgetTester tester, {
  required SearchFilters filters,
  SearchFacets? facets,
}) async {
  tester.view.physicalSize = const Size(420, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(useGoogleFonts: false),
      home: Scaffold(
        body: FiltersSheet(initial: filters, facets: facets),
      ),
    ),
  );
  await tester.pump();
}

void main() {
  const facets = SearchFacets(
    priceRange: {'BUDGET': 4, 'MID_RANGE': 0, 'PREMIUM': 1, 'LUXURY': 0},
    amenities: {'Free Wi-Fi': 3, 'Parking': 0},
    workModes: {'Retailer': 0},
    sellsTo: {'Businesses': 2},
    experience: {'5': 3, '10': 0},
    openNow: 5,
  );

  testWidgets('zero-result values are hidden, empty groups vanish', (tester) async {
    await pumpSheet(tester, filters: SearchFilters.none, facets: facets);
    expect(find.byKey(const Key('am-Free Wi-Fi')), findsOneWidget);
    expect(find.byKey(const Key('am-Parking')), findsNothing);
    // every work mode is empty: the whole group is hidden
    expect(find.text('How they work'), findsNothing);
    expect(find.byKey(const Key('sells-Businesses')), findsOneWidget);
    expect(find.byKey(const Key('experience-5')), findsOneWidget);
    expect(find.byKey(const Key('experience-10')), findsNothing);
    expect(find.byKey(const Key('filter-open-now')), findsOneWidget);
  });

  testWidgets('selected values stay visible even with zero results', (tester) async {
    await pumpSheet(
      tester,
      filters: const SearchFilters(amenities: ['Parking'], workModes: ['Retailer']),
      facets: facets,
    );
    expect(find.byKey(const Key('am-Parking')), findsOneWidget);
    expect(find.text('How they work'), findsOneWidget);
    final box = tester.widget<CheckboxListTile>(find.byKey(const Key('am-Parking')));
    expect(box.value, isTrue);
    expect(box.onChanged, isNotNull, reason: 'a picked value can always be removed');
  });

  testWidgets('price ranges stay visible; empty ones are disabled', (tester) async {
    await pumpSheet(tester, filters: SearchFilters.none, facets: facets);
    for (final p in ['BUDGET', 'MID_RANGE', 'PREMIUM', 'LUXURY']) {
      expect(find.byKey(Key('price-$p')), findsOneWidget);
    }
    expect(
      tester.widget<CheckboxListTile>(find.byKey(const Key('price-MID_RANGE'))).onChanged,
      isNull,
    );
    expect(
      tester.widget<CheckboxListTile>(find.byKey(const Key('price-BUDGET'))).onChanged,
      isNotNull,
    );
  });

  testWidgets('open now hides when nothing is open and it is off', (tester) async {
    await pumpSheet(tester, filters: SearchFilters.none, facets: const SearchFacets(openNow: 0));
    expect(find.byKey(const Key('filter-open-now')), findsNothing);
  });

  testWidgets('before facets arrive nothing is hidden or disabled', (tester) async {
    await pumpSheet(tester, filters: SearchFilters.none);
    expect(find.byKey(const Key('filter-open-now')), findsOneWidget);
    expect(find.byKey(const Key('experience-10')), findsOneWidget);
    expect(
      tester.widget<CheckboxListTile>(find.byKey(const Key('price-LUXURY'))).onChanged,
      isNotNull,
    );
  });
}
