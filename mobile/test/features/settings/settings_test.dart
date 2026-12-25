import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/notifications/domain/notification_models.dart';
import 'package:naampata_mobile/features/settings/data/settings_repository.dart';
import 'package:naampata_mobile/features/settings/domain/settings_models.dart';
import 'package:naampata_mobile/features/settings/presentation/change_password_screen.dart';
import 'package:naampata_mobile/features/settings/presentation/data_screens.dart';
import 'package:naampata_mobile/features/settings/presentation/notification_prefs_screen.dart';
import 'package:naampata_mobile/features/settings/presentation/security_screen.dart';
import 'package:naampata_mobile/features/settings/presentation/settings_providers.dart';
import 'package:naampata_mobile/features/settings/presentation/settings_screen.dart';

import '../../helpers/feature_pump.dart';

class MockSettingsRepository extends Mock implements SettingsRepository {}

void main() {
  setUpAll(() => registerFallbackValue(NotificationCategory.account));

  group('models', () {
    test('SessionInfo and device names', () {
      final s = SessionInfo.fromJson({
        'id': 's1',
        'userAgent': 'NAAMPATAMobile/1.0.0 (Android)',
        'ipAddress': '10.0.0.1',
        'createdAt': '2026-03-01T10:00:00.000Z',
        'lastUsedAt': '2026-03-02T10:00:00.000Z',
        'current': true,
      });
      expect(s.current, isTrue);
      expect(s.device, 'NAAMPATA app (Android)');
      expect(
        describeUserAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537'),
        'Chrome on Windows',
      );
      expect(describeUserAgent(null), 'Unknown device');
    });

    test('ActivityEntry title is humanised', () {
      final e = ActivityEntry.fromJson({
        'id': '1',
        'action': 'PASSWORD_CHANGED',
        'by': 'You',
        'at': '2026-03-01T10:00:00.000Z',
      });
      expect(e.title, 'Password changed');
    });

    test('NotificationPreference: ACCOUNT and SECURITY are locked', () {
      final list = [
        {'category': 'ACCOUNT', 'inApp': true, 'email': true},
        {'category': 'SECURITY', 'inApp': true, 'email': true},
        {'category': 'REVIEWS', 'inApp': true, 'email': false},
      ].map(NotificationPreference.fromJson).toList();
      expect(list.map((p) => p.locked), [true, true, false]);
      expect(list[2].category, NotificationCategory.reviews);
      expect(list[2].email, isFalse);
    });

    test('ExportRequested and DeletionScheduled', () {
      final r = ExportRequested.fromJson({
        'sent': true,
        'nextAvailableAt': '2026-03-08T10:00:00.000Z',
      });
      expect(r.sent, isTrue);
      expect(r.nextAvailableAt, DateTime.utc(2026, 3, 8, 10));
      final d = DeletionScheduled.fromJson({
        'message': 'm',
        'recoverUntil': '2026-04-01T00:00:00.000Z',
      });
      expect(d.recoverUntil, DateTime.utc(2026, 4, 1));
    });
  });

  group('ChangePasswordScreen', () {
    testWidgets('validates length, common passwords and confirmation', (tester) async {
      final auth = authRepo(testUser());
      await pumpFeature(tester, child: const ChangePasswordScreen(), user: testUser(), auth: auth);
      final f = find.byType(TextFormField);
      await tester.enterText(f.at(0), 'oldpass1');
      await tester.enterText(f.at(1), 'short');
      await tester.enterText(f.at(2), 'different');
      await tester.tap(find.widgetWithText(FilledButton, 'Change password'));
      await tester.pump();
      expect(find.text('Use at least 8 characters'), findsOneWidget);
      expect(find.text("The two passwords don't match."), findsOneWidget);
      verifyNever(
        () => auth.changePassword(
          currentPassword: any(named: 'currentPassword'),
          newPassword: any(named: 'newPassword'),
        ),
      );

      await tester.enterText(f.at(1), 'password123');
      await tester.pump();
      expect(find.text('This password is too common'), findsOneWidget);
    });

    testWidgets('success calls the API and returns', (tester) async {
      final auth = authRepo(testUser());
      when(
        () => auth.changePassword(
          currentPassword: any(named: 'currentPassword'),
          newPassword: any(named: 'newPassword'),
        ),
      ).thenAnswer((_) async {});
      await pumpFeature(
        tester,
        child: const ChangePasswordScreen(),
        user: testUser(),
        auth: auth,
        stubs: ['/settings'],
      );
      final f = find.byType(TextFormField);
      await tester.enterText(f.at(0), 'oldpass1');
      await tester.enterText(f.at(1), 'Brand-new-pw-9');
      await tester.enterText(f.at(2), 'Brand-new-pw-9');
      await tester.tap(find.widgetWithText(FilledButton, 'Change password'));
      await tester.pump();
      await tester.pump();
      verify(() => auth.changePassword(currentPassword: 'oldpass1', newPassword: 'Brand-new-pw-9'))
          .called(1);
    });

    testWidgets('wrong current password message is shown', (tester) async {
      final auth = authRepo(testUser());
      when(
        () => auth.changePassword(
          currentPassword: any(named: 'currentPassword'),
          newPassword: any(named: 'newPassword'),
        ),
      ).thenThrow(
        const ApiException(
          kind: ApiErrorKind.validation,
          statusCode: 400,
          message: 'Your current password is incorrect.',
        ),
      );
      await pumpFeature(tester, child: const ChangePasswordScreen(), user: testUser(), auth: auth);
      final f = find.byType(TextFormField);
      await tester.enterText(f.at(0), 'wrong-one');
      await tester.enterText(f.at(1), 'Brand-new-pw-9');
      await tester.enterText(f.at(2), 'Brand-new-pw-9');
      await tester.tap(find.widgetWithText(FilledButton, 'Change password'));
      await tester.pump();
      await tester.pump();
      expect(find.text('Your current password is incorrect.'), findsOneWidget);
    });
  });

  group('SecurityScreen (sessions)', () {
    late MockSettingsRepository repo;
    final sessions = [
      SessionInfo.fromJson({
        'id': 'cur',
        'userAgent': 'NAAMPATAMobile/1.0.0 (Android)',
        'current': true,
        'lastUsedAt': '2026-03-01T10:00:00.000Z',
      }),
      SessionInfo.fromJson({
        'id': 'other',
        'userAgent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537',
        'current': false,
        'lastUsedAt': '2026-03-01T10:00:00.000Z',
      }),
    ];
    setUp(() {
      repo = MockSettingsRepository();
      when(() => repo.sessions()).thenAnswer((_) async => sessions);
      when(() => repo.endSession(any())).thenAnswer((_) async {});
    });

    testWidgets('lists sessions; only other devices can be ended', (tester) async {
      await pumpFeature(
        tester,
        child: const SecurityScreen(),
        user: testUser(),
        overrides: [settingsRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      expect(find.text('NAAMPATA app (Android)'), findsOneWidget);
      expect(find.text('Chrome on Windows'), findsOneWidget);
      expect(find.text('This device'), findsOneWidget);
      expect(find.widgetWithText(TextButton, 'Sign out'), findsOneWidget);
    });

    testWidgets('ending a device asks to confirm then calls DELETE', (tester) async {
      await pumpFeature(
        tester,
        child: const SecurityScreen(),
        user: testUser(),
        overrides: [settingsRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      await tester.tap(find.widgetWithText(TextButton, 'Sign out'));
      await tester.pumpAndSettle();
      verifyNever(() => repo.endSession(any()));
      await tester.tap(find.text('Sign out').last);
      await tester.pumpAndSettle();
      verify(() => repo.endSession('other')).called(1);
    });

    testWidgets('Sign out everywhere needs confirmation', (tester) async {
      final auth = authRepo(testUser());
      await pumpFeature(
        tester,
        child: const SecurityScreen(),
        user: testUser(),
        auth: auth,
        overrides: [settingsRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      await tester.tap(find.text('Sign out everywhere'));
      await tester.pumpAndSettle();
      verifyNever(() => auth.logoutAll());
      await tester.tap(find.text('Sign out everywhere').last);
      await tester.pumpAndSettle();
      verify(() => auth.logoutAll()).called(1);
    });

    testWidgets('error state with retry', (tester) async {
      var fail = true;
      when(() => repo.sessions()).thenAnswer((_) async {
        if (fail) throw ApiException.noNetwork;
        return sessions;
      });
      await pumpFeature(
        tester,
        child: const SecurityScreen(),
        user: testUser(),
        overrides: [settingsRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      expect(find.text("You're offline"), findsOneWidget);
      fail = false;
      await tester.tap(find.text('Try again'));
      await tester.pump();
      await tester.pump();
      expect(find.text('This device'), findsOneWidget);
    });
  });

  group('SettingsScreen', () {
    testWidgets('shows email, sign-in chips, version and Sign out', (tester) async {
      final auth = authRepo(testUser(methods: ['EMAIL', 'GOOGLE']));
      await pumpFeature(
        tester,
        child: const SettingsScreen(),
        user: testUser(methods: ['EMAIL', 'GOOGLE']),
        auth: auth,
        size: const Size(420, 3000),
      );
      expect(find.text('ada@example.com'), findsOneWidget);
      expect(find.text('Email and password'), findsOneWidget);
      expect(find.text('Google'), findsOneWidget);
      expect(find.text('Change password'), findsOneWidget);
      expect(find.textContaining('Version'), findsOneWidget);
      await tester.ensureVisible(find.widgetWithText(OutlinedButton, 'Sign out'));
      await tester.tap(find.widgetWithText(OutlinedButton, 'Sign out'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign out').last);
      await tester.pump();
      await tester.pump();
      verify(() => auth.logout()).called(1);
    });

    testWidgets('password-less account: no Change password', (tester) async {
      await pumpFeature(
        tester,
        child: const SettingsScreen(),
        user: testUser(methods: ['GOOGLE']),
        size: const Size(420, 3000),
      );
      expect(find.text('Change password'), findsNothing);
    });

    testWidgets('delete account is "not available" without a password', (tester) async {
      await pumpFeature(
        tester,
        child: const DeleteAccountScreen(),
        user: testUser(methods: ['GOOGLE']),
      );
      expect(find.text('Not available in the app yet'), findsOneWidget);
    });
  });

  group('NotificationPrefsScreen', () {
    testWidgets('ACCOUNT and SECURITY switches are locked; others toggle', (tester) async {
      final repo = MockSettingsRepository();
      when(() => repo.preferences()).thenAnswer(
        (_) async => [
          const NotificationPreference(
            category: NotificationCategory.account,
            inApp: true,
            email: true,
          ),
          const NotificationPreference(
            category: NotificationCategory.reviews,
            inApp: true,
            email: true,
          ),
        ],
      );
      when(
        () => repo.setPreference(
          any(),
          inApp: any(named: 'inApp'),
          email: any(named: 'email'),
        ),
      ).thenAnswer((_) async {});
      await pumpFeature(
        tester,
        child: const NotificationPrefsScreen(),
        user: testUser(),
        size: const Size(420, 2000),
        overrides: [settingsRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      expect(find.byKey(const Key('prefs-explainer')), findsOneWidget);
      expect(
        find.textContaining("Account and security messages can't be turned off"),
        findsOneWidget,
      );
      expect(find.textContaining('Sign-in, your profile'), findsOneWidget);
      expect(find.textContaining('New reviews on your business'), findsOneWidget);
      final switches = tester.widgetList<SwitchListTile>(find.byType(SwitchListTile)).toList();
      expect(switches, hasLength(4));
      expect(switches[0].onChanged, isNull);
      expect(switches[1].onChanged, isNull);
      expect(switches[3].onChanged, isNotNull);
      await tester.tap(find.byType(SwitchListTile).at(3));
      await tester.pump();
      await tester.pump();
      verify(() => repo.setPreference(NotificationCategory.reviews, inApp: true, email: false))
          .called(1);
    });
  });

  group('Download my data', () {
    testWidgets('429 cooldown shows the next date', (tester) async {
      final repo = MockSettingsRepository();
      when(() => repo.requestExportEmail()).thenThrow(ExportCooldown(DateTime.utc(2026, 3, 8)));
      await pumpFeature(
        tester,
        child: const DownloadDataScreen(),
        user: testUser(),
        overrides: [settingsRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.tap(find.text('Email me a download link'));
      await tester.pump();
      await tester.pump();
      expect(find.textContaining('8 Mar 2026'), findsOneWidget);
    });
  });
}
