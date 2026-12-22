import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/features/businesses/domain/business_models.dart';
import 'package:naampata_mobile/features/businesses/domain/hours.dart';
import 'package:naampata_mobile/features/businesses/presentation/widgets/contact_buttons.dart';

/// Shape from docs/api-contract.md 3.5.
Map<String, dynamic> businessJson({
  List<String> modes = const ['PHYSICAL'],
  Map<String, dynamic>? location,
  List<Map<String, dynamic>>? hours,
}) => {
  'id': 'b1',
  'slug': 'sweet-bakery-ab12',
  'publicPath': '/pk/lahore/sweet-bakery-ab12',
  'name': 'Sweet Bakery',
  'tagline': 'Fresh daily',
  'description': 'We bake.',
  'plan': 'FREE',
  'category': {'id': 'cat1', 'name': 'Bakery', 'slug': 'bakery', 'parentId': 'cat0'},
  'contactEmail': null,
  'contactPhone': '+923001234567',
  'whatsapp': null,
  'website': 'https://sweet.example',
  'languages': ['Urdu', 'English'],
  'products': ['Cakes'],
  'priceRange': 'MID_RANGE',
  'yearEstablished': 2015,
  'operatingModes': modes,
  'serviceArea': {'kind': 'CITY', 'cityName': 'Lahore'},
  'ratingAverage': 4.5,
  'ratingCount': 12,
  'fastResponse': false,
  'location':
      location ??
      {
        'countryCode': 'PK',
        'cityId': 'c1',
        'cityName': 'Lahore',
        'area': 'Gulberg',
        'street': '12 Main Blvd',
        'landmark': null,
        'latitude': 31.5,
        'longitude': 74.3,
        'plusCode': '8J2VGJ4X+2X',
      },
  'hours':
      hours ??
      [
        for (var d = 0; d < 7; d++)
          {
            'dayOfWeek': d,
            'open24h': false,
            'closed': false,
            'opensAt': '09:00',
            'closesAt': '17:00',
            'timeZone': 'Asia/Karachi',
          },
      ],
  'media': [
    {'id': 'm2', 'kind': 'GALLERY', 'url': 'https://x/2.jpg', 'sortOrder': 2},
    {'id': 'm1', 'kind': 'GALLERY', 'url': 'https://x/1.jpg', 'sortOrder': 1},
    {'id': 'm3', 'kind': 'LOGO', 'url': 'https://x/logo.jpg', 'sortOrder': 0},
  ],
};

OpeningHours hoursOf(List<Map<String, dynamic>> rows) => OpeningHours.fromRows(rows)!;

Map<String, dynamic> row(int day, String open, String close, {String zone = 'Asia/Karachi'}) => {
  'dayOfWeek': day,
  'opensAt': open,
  'closesAt': close,
  'timeZone': zone,
};

void main() {
  group('time-zone note', () {
    // 2026-03-02 is a Monday. 10:00 UTC = 15:00 in Karachi (UTC+5).
    final at = DateTime.utc(2026, 3, 2, 10);
    Duration pk(DateTime _) => const Duration(hours: 5);
    Duration us(DateTime _) => const Duration(hours: -5);

    test('no note when the viewer is in the same zone (offsets equal)', () {
      expect(viewerInOtherZone('Asia/Karachi', at: at, viewerOffset: pk), isFalse);
    });

    test('note when the viewer offset differs', () {
      expect(viewerInOtherZone('Asia/Karachi', at: at, viewerOffset: us), isTrue);
    });

    test('same canonical name never shows the note, whatever the offsets say', () {
      expect(
        viewerInOtherZone('PKT', at: at, viewerZone: 'Asia/Lahore', viewerOffset: us),
        isFalse,
      );
    });

    test('aliases resolve: city names and PKT mean Asia/Karachi', () {
      expect(normalizeZone('Lahore'), 'Asia/Karachi');
      expect(normalizeZone('PKT'), 'Asia/Karachi');
      expect(normalizeZone('Asia/Karachi'), 'Asia/Karachi');
    });

    test('unknown or empty zone: never a note, no status', () {
      expect(viewerInOtherZone('Mars/Base', at: at, viewerOffset: us), isFalse);
      expect(viewerInOtherZone('', at: at, viewerOffset: us), isFalse);
      expect(viewerInOtherZone(null, at: at, viewerOffset: us), isFalse);
      final h = hoursOf([row(1, '09:00', '17:00', zone: 'Mars/Base')]);
      expect(hoursSummary(h, at: at), isNull);
    });

    test('zones with different DST rules but equal offset now still differ in July', () {
      // Listing in New York; a viewer fixed at UTC-5 all year matches in January only.
      final jan = DateTime.utc(2026, 1, 15, 12);
      expect(
        viewerInOtherZone('America/New_York', at: jan, viewerOffset: us),
        isTrue,
        reason: 'July offset of New York is -4, the fixed viewer stays at -5',
      );
    });
  });

  group('hours status (business zone)', () {
    final at = DateTime.utc(2026, 3, 2, 10); // Mon 15:00 PKT

    test('open now with the current range', () {
      final h = hoursOf([row(1, '09:00', '17:00')]);
      final s = hoursSummary(h, at: at, viewerOffset: (_) => const Duration(hours: 5))!;
      expect(s.open, isTrue);
      expect(s.text, 'Open now · 9:00 AM – 5:00 PM');
    });

    test('closed after hours says when it opens', () {
      final h = hoursOf([row(1, '09:00', '12:00'), row(2, '10:00', '18:00')]);
      final s = hoursSummary(h, at: at)!;
      expect(s.open, isFalse);
      expect(s.text, 'Closed · Opens 10:00 AM tomorrow');
    });

    test('a range that passes midnight keeps the shop open into the morning', () {
      final h = hoursOf([row(6, '20:00', '02:00')]);
      // Sunday 2026-03-01 00:30 PKT == Saturday 19:30 UTC (Feb 28).
      expect(isOpenNow(h, DateTime.utc(2026, 2, 28, 19, 30)), isTrue);
      // Sunday 08:00 PKT
      expect(isOpenNow(h, DateTime.utc(2026, 3, 1, 3)), isFalse);
    });

    test('open 24 hours', () {
      final h = hoursOf([
        {'dayOfWeek': 1, 'open24h': true, 'timeZone': 'Asia/Karachi'},
      ]);
      expect(hoursSummary(h, at: at)!.text, 'Open 24 hours');
    });

    test('the zone suffix only appears when the viewer is elsewhere', () {
      final h = hoursOf([row(1, '09:00', '17:00')]);
      expect(
        hoursSummary(
          h,
          at: at,
          cityName: 'Lahore',
          viewerOffset: (_) => const Duration(hours: 5),
        )!.text,
        isNot(contains('Lahore time')),
      );
      expect(
        hoursSummary(
          h,
          at: at,
          cityName: 'Lahore',
          viewerOffset: (_) => const Duration(hours: -5),
        )!.text,
        endsWith('(Lahore time)'),
      );
    });

    test('time format', () {
      expect(formatHoursTime('00:00'), '12:00 AM');
      expect(formatHoursTime('13:05'), '1:05 PM');
      expect(formatHoursTime('12:00'), '12:00 PM');
    });
  });

  group('BusinessDetail', () {
    test('parses the contract shape', () {
      final b = BusinessDetail.fromJson(businessJson());
      expect(b.name, 'Sweet Bakery');
      expect(b.logoUrl, 'https://x/logo.jpg');
      expect(b.coverUrl, isNull);
      expect(b.gallery, ['https://x/1.jpg', 'https://x/2.jpg']);
      expect(b.contactEmail, isNull);
      expect(b.hours!.days, hasLength(7));
      expect(b.truthLine(), 'Based in Lahore · Lahore');
    });

    test('a normal business shows the street and may show the map', () {
      final b = BusinessDetail.fromJson(businessJson());
      expect(b.addressLine(countryName: 'Pakistan'), '12 Main Blvd, Gulberg, Lahore, Pakistan');
      expect(b.canShowPin, isTrue);
    });

    test('home-based: area and city only, never the street or a pin', () {
      final b = BusinessDetail.fromJson(businessJson(modes: ['HOME_BASED']));
      expect(b.addressLine(countryName: 'Pakistan'), 'Gulberg, Lahore, Pakistan');
      expect(b.canShowPin, isFalse);
    });

    test('an explicit showStreetPublicly=false also hides street and pin', () {
      final b = BusinessDetail.fromJson(
        businessJson(
          location: {
            'countryCode': 'PK',
            'cityName': 'Lahore',
            'area': 'Gulberg',
            'street': '12 Main Blvd',
            'latitude': 31.5,
            'longitude': 74.3,
            'showStreetPublicly': false,
          },
        ),
      );
      expect(b.addressLine(), 'Gulberg, Lahore');
      expect(b.canShowPin, isFalse);
    });

    test('online-only businesses get no map; the address never has a plus code', () {
      final b = BusinessDetail.fromJson(businessJson(modes: ['ONLINE']));
      expect(b.canShowPin, isFalse);
      expect(b.addressLine(), isNot(contains('8J2V')));
    });

    test('missing data stays missing', () {
      final b = BusinessDetail.fromJson({'id': 'x', 'slug': 's', 'name': 'N'});
      expect(b.hours, isNull);
      expect(b.gallery, isEmpty);
      expect(b.addressLine(), isEmpty);
      expect(b.truthLine(), isEmpty);
    });
  });

  group('contact URIs', () {
    test('tel/sms use E.164 without spaces; wa.me digits; mailto', () {
      expect(ContactUris.call('+92 300-123 4567').toString(), 'tel:+923001234567');
      expect(ContactUris.sms('+92 (300) 1234567').toString(), 'sms:+923001234567');
      expect(ContactUris.whatsApp('+92 300 1234567').toString(), 'https://wa.me/923001234567');
      expect(ContactUris.email('a@b.com').toString(), 'mailto:a@b.com');
    });
  });
}
