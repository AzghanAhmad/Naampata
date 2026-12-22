import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/features/maps/data/location_service.dart';
import 'package:naampata_mobile/features/maps/data/places_repository.dart';
import 'package:naampata_mobile/features/maps/domain/place.dart';
import 'package:naampata_mobile/features/maps/presentation/place_picker_sheet.dart';
import 'package:naampata_mobile/features/maps/presentation/place_provider.dart';

import '../../helpers/browse_pump.dart';

class FakeLocation implements LocationService {
  FakeLocation(this.result);
  final LocationResult result;
  int calls = 0;
  @override
  Future<LocationResult> currentPoint() async {
    calls++;
    return result;
  }
}

class _Host extends StatelessWidget {
  const _Host();
  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: TextButton(onPressed: () => showPlacePicker(context), child: const Text('open')),
    ),
  );
}

void main() {
  late MockPlacesRepository places;

  setUp(() {
    places = MockPlacesRepository();
    when(() => places.countries()).thenAnswer(
      (_) async => const [
        Country(code: 'PK', name: 'Pakistan'),
        Country(code: 'US', name: 'United States'),
      ],
    );
    when(() => places.regions('PK', q: any(named: 'q')))
        .thenAnswer((_) async => const [Region(id: 'r1', name: 'Punjab')]);
    when(
      () => places.cities(
        'PK',
        q: any(named: 'q'),
        regionId: any(named: 'regionId'),
        page: any(named: 'page'),
      ),
    ).thenAnswer(
      (_) async => Paged(
        items: const [
          City(id: 'c1', countryCode: 'PK', name: 'Lahore', regionId: 'r1', regionName: 'Punjab'),
        ],
        page: 1,
        limit: 40,
        total: 1,
        totalPages: 1,
      ),
    );
  });

  testWidgets('Worldwide first, then countries; no location notice on load', (tester) async {
    final loc = FakeLocation(const LocationResult(LocationOutcome.denied));
    await pumpBrowse(
      tester,
      const _Host(),
      overrides: [
        placesRepositoryProvider.overrideWithValue(places),
        locationServiceProvider.overrideWithValue(loc),
      ],
    );
    await tester.tap(find.text('open'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Worldwide'), findsOneWidget);
    expect(find.text('Pakistan'), findsOneWidget);
    expect(find.textContaining('Location is off'), findsNothing);
    expect(loc.calls, 0, reason: 'location is only asked after the tap');

    await tester.tap(find.text('Use my location'));
    await tester.pump(const Duration(milliseconds: 50));
    expect(loc.calls, 1);
    expect(find.textContaining('Location is off'), findsOneWidget);
  });

  testWidgets('ladder: country -> All of / region / "City, Region" and the choice is remembered', (
    tester,
  ) async {
    await pumpBrowse(
      tester,
      const _Host(),
      overrides: [
        placesRepositoryProvider.overrideWithValue(places),
        locationServiceProvider.overrideWithValue(
          FakeLocation(const LocationResult(LocationOutcome.failed)),
        ),
      ],
    );
    await tester.tap(find.text('open'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.tap(find.text('Pakistan'));
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('All of Pakistan'), findsOneWidget);
    expect(find.text('Punjab'), findsOneWidget);
    expect(find.text('Lahore, Punjab'), findsOneWidget);

    final container = ProviderScope.containerOf(tester.element(find.byType(PlacePickerSheet)));
    await tester.tap(find.text('Lahore, Punjab'));
    await tester.pump(const Duration(milliseconds: 400));
    final place = container.read(placeProvider).home;
    expect(place.kind, PlaceKind.city);
    expect(place.cityId, 'c1');
    expect(place.label, 'Lahore, Punjab');
  });

  testWidgets('a nearest city is chosen and only the city is kept', (tester) async {
    when(() => places.nearest(any(), any())).thenAnswer(
      (_) async => const City(
        id: 'c1',
        countryCode: 'PK',
        name: 'Lahore',
        regionId: 'r1',
        regionName: 'Punjab',
      ),
    );
    await pumpBrowse(
      tester,
      const _Host(),
      overrides: [
        placesRepositoryProvider.overrideWithValue(places),
        locationServiceProvider.overrideWithValue(
          FakeLocation(const LocationResult(LocationOutcome.ok, latitude: 31.5, longitude: 74.3)),
        ),
      ],
    );
    await tester.tap(find.text('open'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 50));
    final container = ProviderScope.containerOf(tester.element(find.byType(PlacePickerSheet)));
    await tester.tap(find.text('Use my location'));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 400));
    final place = container.read(placeProvider).home;
    expect(place.cityName, 'Lahore');
    expect(place.toJson().keys, isNot(contains('deviceLatitude')));
  });
}
