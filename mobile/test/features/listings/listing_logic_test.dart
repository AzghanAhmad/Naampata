import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:naampata_mobile/features/listings/domain/listing_details.dart';
import 'package:naampata_mobile/features/listings/domain/listing_models.dart';
import 'package:naampata_mobile/features/listings/presentation/listing_card.dart';
import 'package:naampata_mobile/features/maps/domain/place.dart';

/// Shape from docs/api-contract.md 3.8.
Map<String, dynamic> listingJson({Map<String, dynamic>? details, String kind = 'OFFER'}) => {
  'id': 'l1',
  'businessId': 'b1',
  'kind': kind,
  'slug': 'sale',
  'title': 'Cake sale',
  'description': '20% off',
  'status': 'LIVE',
  'categoryId': 'cat1',
  'reachLevel': 'CITY',
  'visibleFrom': '2026-03-01T00:00:00.000Z',
  'visibleUntil': '2026-03-10T00:00:00.000Z',
  'startsAt': '2026-03-01T09:00:00.000Z',
  'endsAt': '2026-03-05T14:00:00.000Z',
  'details': details,
  'media': [
    {'id': 'm2', 'url': 'https://x/2.jpg', 'alt': null, 'sortOrder': 2},
    {'id': 'm1', 'url': 'https://x/1.jpg', 'alt': 'Cake', 'sortOrder': 1},
  ],
  'business': {
    'id': 'b1',
    'name': 'Sweet Bakery',
    'slug': 'sweet-bakery-ab12',
    'location': {'countryCode': 'PK', 'cityId': 'c1', 'cityName': 'Lahore', 'area': 'Gulberg'},
  },
};

void main() {
  setUpAll(() => initializeDateFormatting('en_GB'));

  test('Listing parses the contract shape', () {
    final l = Listing.fromJson(listingJson());
    expect(l.kind, ListingKind.offer);
    expect(l.firstImage, 'https://x/1.jpg');
    expect(l.business!.placeLine, 'Gulberg, Lahore');
    expect(l.details, isEmpty);
    expect(l.endsAt, DateTime.utc(2026, 3, 5, 14));
  });

  test('query params: kind, place and only set filters', () {
    const q = ListingQuery(
      kind: ListingKind.event,
      q: ' music ',
      sort: ListingSort.endingSoon,
      place: Place(kind: PlaceKind.country, countryCode: 'PK', countryName: 'Pakistan'),
    );
    expect(q.toParams(), {
      'page': 1,
      'limit': 20,
      'kind': 'EVENT',
      'q': 'music',
      'sort': 'endingSoon',
      'categoryId': null,
      'countryCode': 'PK',
    });
  });

  group('detail rows', () {
    test('known keys use the web labels, unknown keys are humanised', () {
      final rows = buildDetailRows({
        'entry': 'Paid',
        'price': 'Rs 500',
        'totalInvestment': 'Rs 2m',
        'someNewField': 'x',
        'empty': '   ',
        'nothing': null,
      });
      expect(rows.map((r) => r.label), [
        'Entry',
        'Price to attend',
        'Total investment',
        'Some new field',
      ]);
      expect(rows.map((r) => r.value), ['Paid', 'Rs 500', 'Rs 2m', 'x']);
    });

    test('lists, booleans, units and links', () {
      final rows = buildDetailRows({
        'support': ['Training', 'Marketing'],
        'negotiable': true,
        'minSpace': '500',
        'minSpaceUnit': 'sq ft',
        'biddingLink': 'https://auction.example/1',
      });
      final byLabel = {for (final r in rows) r.label: r};
      expect(byLabel['Support provided']!.value, 'Training, Marketing');
      expect(byLabel['Negotiable']!.value, 'Yes');
      expect(byLabel['Minimum space']!.value, '500 sq ft');
      expect(byLabel.containsKey('Min space unit'), isFalse);
      expect(byLabel['Bidding link']!.link, isTrue);
    });

    test('no details -> no rows', () {
      expect(buildDetailRows(const {}), isEmpty);
    });
  });

  group('time text', () {
    final now = DateTime.utc(2026, 3, 5, 10);
    test('an offer ending in 4 hours', () {
      expect(listingTimeText(Listing.fromJson(listingJson()), now: now), 'Expires in 4 hours');
    });
    test('an ended post', () {
      expect(
        listingTimeText(Listing.fromJson(listingJson()), now: DateTime.utc(2026, 3, 6)),
        'Expired',
      );
    });
    test('an upcoming event shows its start', () {
      final l = Listing.fromJson(listingJson(kind: 'EVENT'));
      expect(listingTimeText(l, now: DateTime.utc(2026, 2, 1)), startsWith('Starts '));
    });
  });
}
