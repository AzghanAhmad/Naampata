import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/profile/data/profile_repository.dart';
import 'package:naampata_mobile/features/profile/domain/profile_models.dart';
import 'package:naampata_mobile/features/profile/domain/profile_validators.dart';
import 'package:naampata_mobile/features/profile/presentation/edit_profile_screen.dart';
import 'package:naampata_mobile/features/profile/presentation/profile_providers.dart';
import 'package:naampata_mobile/features/profile/presentation/profile_screen.dart';
import 'package:naampata_mobile/features/profile/presentation/url_opener.dart';

import '../../helpers/feature_pump.dart';

class MockProfileRepository extends Mock implements ProfileRepository {}

void main() {
  group('ProfileValidators', () {
    test('names 1-60', () {
      expect(ProfileValidators.firstName(''), isNotNull);
      expect(ProfileValidators.firstName('  '), isNotNull);
      expect(ProfileValidators.firstName('Ada'), isNull);
      expect(ProfileValidators.lastName('x' * 60), isNull);
      expect(ProfileValidators.lastName('x' * 61), isNotNull);
    });

    test('phone follows ^\\+?[0-9 ()-]{6,20}\$ and is optional', () {
      expect(ProfileValidators.phone(''), isNull);
      expect(ProfileValidators.phone(null), isNull);
      expect(ProfileValidators.phone('+92 321 1116966'), isNull);
      expect(ProfileValidators.phone('(042) 555-0101'), isNull);
      expect(ProfileValidators.phone('12345'), isNotNull);
      expect(ProfileValidators.phone('abc12345'), isNotNull);
      expect(ProfileValidators.phone('1' * 21), isNotNull);
      expect(ProfileValidators.phone('+' * 2 + '123456'), isNotNull);
    });

    test('bio and time zone', () {
      expect(ProfileValidators.bio('x' * 500), isNull);
      expect(ProfileValidators.bio('x' * 501), isNotNull);
      expect(ProfileValidators.timeZone(''), isNull);
      expect(ProfileValidators.timeZone('Asia/Karachi'), isNull);
      expect(ProfileValidators.timeZone('America/Argentina/Buenos_Aires'), isNull);
      expect(ProfileValidators.timeZone('not a zone'), isNotNull);
    });
  });

  test('Country.fromJson', () {
    final c = Country.fromJson({'code': 'pk', 'name': 'Pakistan', 'slug': 'pakistan'});
    expect(c.code, 'PK');
    expect(c.name, 'Pakistan');
  });

  group('ProfileScreen', () {
    testWidgets('Sign out asks to confirm then signs out', (tester) async {
      final auth = authRepo(testUser());
      await pumpFeature(
        tester,
        child: const ProfileScreen(),
        user: testUser(),
        auth: auth,
        size: const Size(420, 2400),
      );
      expect(find.text('Ada L.'), findsOneWidget);
      expect(find.text('Verified'), findsOneWidget);
      for (final l in [
        'My reviews',
        'My requests',
        'Messages',
        'Saved & following',
        'Edit profile',
        'Notification settings',
        'Settings',
        'Support',
        'Terms of use',
      ]) {
        expect(find.text(l), findsOneWidget, reason: l);
      }
      final bottom = find.widgetWithText(OutlinedButton, 'Sign out');
      await tester.ensureVisible(bottom);
      await tester.tap(bottom);
      await tester.pumpAndSettle();
      expect(find.text('Sign out?'), findsOneWidget);
      await tester.tap(find.text('Sign out').last);
      await tester.pumpAndSettle();
      verify(() => auth.logout()).called(1);
    });

    testWidgets('bottom Sign out is available, also at 2x text scale', (tester) async {
      final auth = authRepo(testUser());
      await pumpFeature(
        tester,
        child: const ProfileScreen(),
        user: testUser(),
        auth: auth,
        textScale: 2,
      );
      expect(tester.takeException(), isNull);
      await tester.scrollUntilVisible(find.text('Sign out'), 300);
      expect(tester.takeException(), isNull);
      expect(find.text('Sign out'), findsOneWidget);
    });

    testWidgets('unverified account shows the badge', (tester) async {
      await pumpFeature(
        tester,
        child: const ProfileScreen(),
        user: testUser(status: 'UNVERIFIED', verified: false),
      );
      expect(find.text('Email not verified'), findsOneWidget);
    });

    testWidgets('guest sees sign in / join and the public links, no Sign out', (tester) async {
      await pumpFeature(tester, child: const ProfileScreen(), size: const Size(420, 2400));
      expect(find.text('Join NAAMPATA'), findsOneWidget);
      expect(find.text('Sign in'), findsOneWidget);
      expect(find.text('Join'), findsOneWidget);
      expect(find.text('Privacy policy'), findsOneWidget);
      expect(find.text('Sign out'), findsNothing);
    });

    testWidgets('web links open the website page in the browser', (tester) async {
      final opened = <Uri>[];
      await pumpFeature(
        tester,
        child: const ProfileScreen(),
        user: testUser(),
        size: const Size(420, 2400),
        overrides: [
          urlOpenerProvider.overrideWithValue((u) async {
            opened.add(u);
            return true;
          }),
        ],
      );
      await tester.ensureVisible(find.text('Terms of use'));
      await tester.tap(find.text('Terms of use'));
      await tester.pump();
      expect(opened.single.toString(), 'https://naampata.com/terms');
    });
  });

  group('EditProfileScreen', () {
    late MockProfileRepository repo;
    setUp(() {
      repo = MockProfileRepository();
      when(() => repo.update(any())).thenAnswer((_) async {});
      when(() => repo.countries())
          .thenAnswer((_) async => const [Country(code: 'PK', name: 'Pakistan')]);
    });

    Future<void> pumpEdit(WidgetTester tester, {Map<String, dynamic> extra = const {}}) =>
        pumpFeature(
          tester,
          child: const EditProfileScreen(),
          user: testUser(extra: extra),
          stubs: ['/profile'],
          size: const Size(420, 2600),
          overrides: [profileRepositoryProvider.overrideWithValue(repo)],
        );

    testWidgets('validation: empty names and bad phone block the save', (tester) async {
      await pumpEdit(tester);
      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), '');
      await tester.enterText(fields.at(1), '');
      await tester.enterText(fields.at(2), '123');
      await tester.ensureVisible(find.text('Save changes'));
      await tester.tap(find.text('Save changes'));
      await tester.pump();
      expect(find.text('Enter your first name'), findsOneWidget);
      expect(find.text('Enter your last name'), findsOneWidget);
      expect(find.textContaining('6 to 20 digits'), findsOneWidget);
      verifyNever(() => repo.update(any()));
    });

    testWidgets('sends only the changed fields', (tester) async {
      await pumpEdit(tester);
      await tester.enterText(find.byType(TextFormField).at(0), 'Grace');
      await tester.ensureVisible(find.text('Save changes'));
      await tester.tap(find.text('Save changes'));
      await tester.pump();
      await tester.pump();
      verify(() => repo.update({'firstName': 'Grace'})).called(1);
    });

    testWidgets('429 NAME_CHANGE_LIMIT is shown readably', (tester) async {
      when(() => repo.update(any())).thenThrow(
        const ApiException(
          kind: ApiErrorKind.rateLimited,
          statusCode: 429,
          code: 'NAME_CHANGE_LIMIT',
          message: 'You can change your name 5 times in 30 days.',
        ),
      );
      await pumpEdit(tester);
      await tester.enterText(find.byType(TextFormField).at(0), 'Grace');
      await tester.ensureVisible(find.text('Save changes'));
      await tester.tap(find.text('Save changes'));
      await tester.pump();
      await tester.pump();
      expect(find.text('You can change your name 5 times in 30 days.'), findsOneWidget);
    });

    testWidgets('country is locked for 24 h after a change', (tester) async {
      final until = DateTime.now().add(const Duration(hours: 5)).toUtc().toIso8601String();
      await pumpEdit(tester, extra: {'countryChangeAvailableAt': until});
      expect(find.textContaining('You can change it again in'), findsOneWidget);
    });

    testWidgets('country picker lists countries from the API', (tester) async {
      await pumpEdit(tester);
      await tester.pump();
      await tester.ensureVisible(find.text('Pakistan'));
      await tester.tap(find.text('Pakistan'));
      await tester.pumpAndSettle();
      expect(find.text('Search countries'), findsOneWidget);
    });
  });
}
