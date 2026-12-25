import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/businesses/data/my_business_repository.dart';
import 'package:naampata_mobile/features/businesses/domain/my_business_models.dart';
import 'package:naampata_mobile/features/plans/data/plans_repository.dart';
import 'package:naampata_mobile/features/plans/presentation/plans_screen.dart';

import '../../helpers/engagement_pump.dart';

class MockPlansRepo extends Mock implements PlansRepository {}

class MockMyBusinessRepo extends Mock implements MyBusinessRepository {}

void main() {
  late MockPlansRepo plans;
  late MockMyBusinessRepo mine;
  setUp(() {
    plans = MockPlansRepo();
    mine = MockMyBusinessRepo();
    when(() => mine.mine()).thenAnswer(
      (_) async => MyBusiness.fromJson(const {
        'id': 'b1',
        'slug': 'x',
        'name': 'X',
        'status': 'LIVE',
        'plan': 'PAID',
      }),
    );
  });

  Future<void> pump(WidgetTester t) async {
    await pumpFeature(
      t,
      const PlansScreen(),
      overrides: [
        plansRepositoryProvider.overrideWithValue(plans),
        myBusinessRepositoryProvider.overrideWithValue(mine),
        planCountryProvider.overrideWithValue('PK'),
      ],
    );
    for (var i = 0; i < 4; i++) {
      await t.pump(const Duration(milliseconds: 50));
    }
  }

  test('PlanPrices.fromResponse parses minor units and null price', () {
    final p = PlanPrices.fromResponse(const {
      'countryCode': 'US',
      'price': {'currency': 'USD', 'monthlyMinor': 499, 'yearlyMinor': 4800, 'savePercent': 20},
    })!;
    expect(p.monthly, r'$4.99');
    expect(p.yearly, r'$48.00');
    expect(p.yearlyPerMonth, r'$4.00');
    expect(p.savePercent, 20);
    expect(PlanPrices.fromResponse(const {'countryCode': 'US', 'price': null}), isNull);
  });

  testWidgets('price present: shows prices, store note, plan badge, no purchase button', (t) async {
    when(() => plans.prices('PK')).thenAnswer(
      (_) async =>
          const PlanPrices(currency: 'USD', monthlyMinor: 499, yearlyMinor: 4800, savePercent: 20),
    );
    await pump(t);
    expect(find.byKey(const Key('plans-prices')), findsOneWidget);
    expect(find.text(r'$4.99'), findsOneWidget);
    expect(find.text('Save 20%'), findsOneWidget);
    expect(find.textContaining('Price shown in your currency'), findsOneWidget);
    expect(find.text('Prices are shown in the NAAMPATA app store.'), findsNothing);
    expect(find.text('Paid'), findsOneWidget, reason: 'current plan badge');
    expect(
      find.text('Paid plans are bought in the NAAMPATA app store. In-app purchase is coming soon.'),
      findsOneWidget,
    );
    expect(find.text('3 gallery photos'), findsOneWidget);
    expect(find.text('Up to 200 gallery photos'), findsOneWidget);
    expect(find.byType(FilledButton), findsNothing);
    expect(find.textContaining('Buy'), findsNothing);
  });

  testWidgets('null price: says prices are shown in the app store', (t) async {
    when(() => plans.prices('PK')).thenAnswer((_) async => null);
    await pump(t);
    expect(find.byKey(const Key('plans-no-price')), findsOneWidget);
    expect(find.text('Prices are shown in the NAAMPATA app store.'), findsOneWidget);
    expect(find.textContaining('Price shown in your currency'), findsNothing);
    expect(find.byKey(const Key('plans-store-note')), findsOneWidget);
  });

  testWidgets('error: readable message with retry; comparison still shown', (t) async {
    var n = 0;
    when(() => plans.prices('PK')).thenAnswer((_) async {
      if (n++ == 0) throw ApiException.noNetwork;
      return null;
    });
    await pump(t);
    expect(find.byKey(const Key('plans-price-error')), findsOneWidget);
    expect(find.text('5 products'), findsOneWidget);
    await t.tap(find.text('Try again'));
    for (var i = 0; i < 4; i++) {
      await t.pump(const Duration(milliseconds: 50));
    }
    expect(find.byKey(const Key('plans-no-price')), findsOneWidget);
  });
}
