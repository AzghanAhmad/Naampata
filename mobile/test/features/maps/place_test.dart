import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/features/maps/data/places_repository.dart';
import 'package:naampata_mobile/features/maps/domain/place.dart';
import 'package:naampata_mobile/features/maps/domain/place_state.dart';

import '../../helpers/fakes.dart';

const _lahore = Place(
  kind: PlaceKind.city,
  countryCode: 'PK',
  countryName: 'Pakistan',
  regionId: 'r1',
  regionName: 'Punjab',
  cityId: 'c1',
  cityName: 'Lahore',
  latitude: 31.5,
  longitude: 74.3,
);

void main() {
  group('Place ladder', () {
    test('city widens to region, country, Worldwide, then stops', () {
      final region = _lahore.wider!;
      expect(region.kind, PlaceKind.region);
      expect(region.shortName, 'Punjab');
      final country = region.wider!;
      expect(country.kind, PlaceKind.country);
      expect(country.label, 'All of Pakistan');
      final world = country.wider!;
      expect(world.isWorldwide, isTrue);
      expect(world.label, 'Worldwide');
      expect(world.wider, isNull);
    });

    test('a city without a region goes straight to its country', () {
      const city = Place(
        kind: PlaceKind.city,
        countryCode: 'SG',
        countryName: 'Singapore',
        cityId: 'c9',
        cityName: 'Singapore',
      );
      expect(city.wider!.kind, PlaceKind.country);
    });

    test('labels and query params', () {
      expect(_lahore.label, 'Lahore, Punjab');
      expect(_lahore.searchParams, {'countryCode': 'PK', 'cityId': 'c1', 'lat': 31.5, 'lng': 74.3});
      expect(_lahore.listingParams, {'countryCode': 'PK', 'cityId': 'c1'});
      expect(Place.worldwide.searchParams, isEmpty);
      expect(Place.country('PK', 'Pakistan').searchParams, {'countryCode': 'PK'});
    });

    test('json round trip; broken values are dropped', () {
      expect(Place.tryFromJson(_lahore.toJson()), _lahore);
      expect(Place.tryFromJson({'kind': 'city', 'countryCode': 'PK'}), isNull);
      expect(Place.tryFromJson({'kind': 'nope'}), isNull);
      expect(Place.tryFromJson(null), isNull);
    });

    test('PlaceState widen / back to my area', () {
      var s = const PlaceState(home: _lahore);
      expect(s.isWidened, isFalse);
      s = s.widen();
      expect(s.effective.kind, PlaceKind.region);
      expect(s.isWidened, isTrue);
      s = s.widen().widen();
      expect(s.effective.isWorldwide, isTrue);
      expect(s.widen().effective.isWorldwide, isTrue);
      s = s.backToMyArea();
      expect(s.effective, _lahore);
      expect(s.choose(Place.worldwide).home.isWorldwide, isTrue);
    });
  });

  group('PlacesRepository', () {
    test('parses cities page with "City, Region" rows and sends paging', () async {
      final h = Harness((o) async {
        expect(o.path, '/places/countries/PK/cities');
        expect(o.queryParameters['limit'], 40);
        expect(o.queryParameters['q'], 'lah');
        return ok(
          [
            {
              'id': 'c1',
              'countryCode': 'PK',
              'regionId': 'r1',
              'name': 'Lahore',
              'slug': 'lahore',
              'latitude': 31.5,
              'longitude': 74.3,
              'radiusKm': 20,
              'timeZone': 'Asia/Karachi',
              'hidden': false,
              'region': {'id': 'r1', 'name': 'Punjab'},
            },
          ],
          meta: {'page': 1, 'limit': 40, 'total': 1, 'totalPages': 1},
        );
      });
      final page = await PlacesRepository(h.api).cities('PK', q: 'lah');
      expect(page.items.single.rowLabel, 'Lahore, Punjab');
      expect(page.items.single.toPlace(countryName: 'Pakistan').label, 'Lahore, Punjab');
    });

    test('nearest returns null when the point is not stored', () async {
      final h = Harness((o) async => ok(null));
      expect(await PlacesRepository(h.api).nearest(1, 2), isNull);
    });
  });
}
