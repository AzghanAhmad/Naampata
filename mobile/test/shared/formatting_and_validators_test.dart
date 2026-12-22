import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:intl/date_symbol_data_local.dart';
import 'package:naampata_mobile/core/config/app_config.dart';
import 'package:naampata_mobile/core/network/image_compress.dart';
import 'package:naampata_mobile/core/utils/validators.dart';
import 'package:naampata_mobile/shared/extensions/formatting.dart';

void main() {
  setUpAll(() => initializeDateFormatting('en_GB'));

  group('Validators', () {
    test('email', () {
      expect(Validators.email(''), 'Enter a valid email');
      expect(Validators.email('nope'), 'Enter a valid email');
      expect(Validators.email('a@b'), 'Enter a valid email');
      expect(Validators.email('${'a' * 250}@b.co'), 'Enter a valid email'); // > 254
      expect(Validators.email(' ada@example.com '), isNull);
      expect(Validators.email('ada+tag@sub.example.co.uk'), isNull);
    });

    test('new password rules', () {
      expect(Validators.newPassword('short'), 'Use at least 8 characters');
      expect(Validators.newPassword('a' * 65), 'Use at most 64 characters');
      expect(Validators.newPassword('password123'), 'This password is too common');
      expect(
        Validators.newPassword('ada@example.com', email: 'Ada@Example.com'),
        "Your password can't be your email",
      );
      expect(Validators.newPassword('correct-horse-9', email: 'a@b.co'), isNull);
    });

    test('login password only needs to be present', () {
      expect(Validators.loginPassword(''), 'Enter your password');
      expect(Validators.loginPassword('x'), isNull);
    });

    test('names', () {
      expect(Validators.firstName('  '), 'Enter your first name');
      expect(Validators.lastName(''), 'Enter your last name');
      expect(Validators.firstName('a' * 51), 'Use at most 50 characters');
      expect(Validators.firstName('Ada'), isNull);
    });

    test('code and confirm', () {
      expect(Validators.code('12345'), isNotNull);
      expect(Validators.code('12a456'), isNotNull);
      expect(Validators.code('123456'), isNull);
      expect(Validators.confirmPassword('a', 'b'), "The two passwords don't match.");
      expect(Validators.confirmPassword('a', 'a'), isNull);
    });
  });

  group('phone', () {
    test('NANP', () {
      expect(formatPhoneDisplay('+15125550101'), '+1 512-555-0101');
    });

    test('international keeps the country code and groups the national number', () {
      final pk = formatPhoneDisplay('+924235550103');
      expect(pk.startsWith('+92 '), isTrue);
      expect(pk.replaceAll(RegExp(r'[^0-9]'), ''), '924235550103');
      expect(pk, contains(' '));
    });

    test('number without + uses the given country; unreadable stays as-is', () {
      expect(formatPhoneDisplay('5125550101', countryCode: 'US'), '+1 512-555-0101');
      expect(formatPhoneDisplay('abc'), 'abc');
      expect(formatPhoneDisplay(null), '');
      expect(formatPhoneDisplay('  '), '');
    });

    test('uri helpers', () {
      expect(phoneForUri('+1 (512) 555-0101'), '+15125550101');
      expect(phoneForUri('0300 123-456'), '0300123456');
      expect(whatsAppUrl('+92 321 1116966'), 'https://wa.me/923211116966');
    });
  });

  group('countLabel', () {
    test('word follows the real count', () {
      expect(countLabel('save', 1), '1 save');
      expect(countLabel('save', 2), '2 saves');
      expect(countLabel('save', 0), '0 saves');
      expect(countLabel('save', 1200), '1.2K saves');
      expect(countLabel('business', 3, plural: 'businesses'), '3 businesses');
      expect(countLabel('review', 1), '1 review');
      expect(countLabel('city', 2), '2 cities');
    });
    test('compact', () {
      expect(compactCount(999), '999');
      expect(compactCount(1000), '1K');
      expect(compactCount(2500000), '2.5M');
    });
  });

  group('relative time', () {
    final now = DateTime(2026, 3, 10, 12);
    test('past', () {
      expect(relativeTime(now.subtract(const Duration(seconds: 10)), now: now), 'just now');
      expect(relativeTime(now.subtract(const Duration(minutes: 5)), now: now), '5 min ago');
      expect(relativeTime(now.subtract(const Duration(hours: 3)), now: now), '3 h ago');
      expect(relativeTime(now.subtract(const Duration(days: 2)), now: now), '2 d ago');
      expect(relativeTime(DateTime(2026, 3, 1), now: now), '1 Mar 2026');
    });
    test('future', () {
      expect(relativeTime(now.add(const Duration(hours: 4, minutes: 5)), now: now), 'in 4 hours');
      expect(relativeTime(now.add(const Duration(hours: 1, minutes: 5)), now: now), 'in 1 hour');
      expect(relativeTime(now.add(const Duration(minutes: 10, seconds: 5)), now: now), 'in 10 min');
      expect(relativeTime(now.add(const Duration(days: 5)), now: now), 'in 5 days');
    });
    test('request expiry text', () {
      expect(expiryText(now.add(const Duration(days: 5)), now: now), 'Expires in 5 days');
      expect(expiryText(now.add(const Duration(hours: 5)), now: now), 'Expires in 5 hours');
      expect(
        expiryText(now.add(const Duration(hours: 1, minutes: 10)), now: now),
        'Expires in 1 hour',
      );
      expect(expiryText(now.add(const Duration(seconds: 10)), now: now), 'Expires in 1 minute');
      expect(expiryText(now.add(const Duration(minutes: 30)), now: now), 'Expires in 30 minutes');
      expect(expiryText(now.subtract(const Duration(minutes: 1)), now: now), 'Expired');
    });
    test('date formats en-GB', () {
      expect(formatDate(DateTime(2026, 3, 5)), '5 Mar 2026');
      expect(formatDateTime(DateTime(2026, 3, 5, 15, 5)), '5 Mar 2026, 3:05 pm');
    });
  });

  test('price range and rating text', () {
    expect(priceRangeLabel('MID_RANGE'), 'Mid-range');
    expect(priceRangeLabel(null), '');
    expect(ratingText(4.5, 12), '4.5 (12 reviews)');
    expect(ratingText(5, 1), '5.0 (1 review)');
    expect(ratingText(null, 0), 'No reviews yet');
  });

  group('AppConfig', () {
    AppConfig resolve(
      String host, {
      TargetPlatform p = TargetPlatform.android,
      String env = 'dev',
    }) => AppConfig.resolve(
      envName: env,
      apiHost: host,
      siteUrl: 'https://naampata.com/',
      appVersion: '2.0.0',
      platform: p,
    );

    test('documented dev defaults per platform', () {
      expect(resolve('').apiBaseUrl, 'http://10.0.2.2:3000/api/v1');
      expect(resolve('', p: TargetPlatform.iOS).apiBaseUrl, 'http://localhost:3000/api/v1');
    });
    test('explicit host wins; /api/v1 and trailing slash are normalised', () {
      expect(resolve('https://api.x.com/').apiBaseUrl, 'https://api.x.com/api/v1');
      expect(resolve('https://api.x.com/api/v1').apiBaseUrl, 'https://api.x.com/api/v1');
    });
    test('env, site and user agent', () {
      final c = resolve('https://a.b', env: 'prod', p: TargetPlatform.iOS);
      expect(c.env, AppEnv.prod);
      expect(c.isProd, isTrue);
      expect(c.siteUrl, 'https://naampata.com');
      expect(c.userAgent, 'NAAMPATAMobile/2.0.0 (iOS)');
      expect(resolve('', env: 'bogus').env, AppEnv.dev);
    });
  });

  test('image compression shrinks big images below the upload limit', () async {
    final big = img.Image(width: 3000, height: 2000);
    for (var y = 0; y < big.height; y += 3) {
      for (var x = 0; x < big.width; x += 3) {
        big.setPixelRgb(x, y, (x * 7) % 256, (y * 13) % 256, (x + y) % 256);
      }
    }
    final png = Uint8List.fromList(img.encodePng(big));
    final out = await compressImageForUpload(png);
    final decoded = img.decodeJpg(out)!;
    expect(decoded.width, 1600);
    expect(out.length, lessThan(5 * 1024 * 1024));
    await expectLater(
      compressImageForUpload(Uint8List.fromList([1, 2, 3])),
      throwsA(isA<Exception>()),
    );
  });
}
