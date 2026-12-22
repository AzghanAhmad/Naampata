import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:naampata_mobile/app.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/core/theme/app_colors.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';
import 'package:naampata_mobile/features/home/presentation/greeting_banner.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../helpers/feature_pump.dart';

Future<void> pumpShell(
  WidgetTester tester, {
  AppUser? user,
  Size size = const Size(360, 640),
  double textScale = 1,
  bool reduceMotion = true,
}) async {
  SharedPreferences.setMockInitialValues({'naampata.onboardingSeen': true});
  final prefs = await SharedPreferences.getInstance();
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  if (reduceMotion) {
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
      disableAnimations: true,
    );
  }
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        authRepositoryProvider.overrideWithValue(authRepo(user)),
        connectivityStreamProvider.overrideWith((ref) => Stream.value(true)),
      ],
      child: const NaampataApp(useGoogleFonts: false),
    ),
  );
  if (reduceMotion) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump(const Duration(milliseconds: 500));
  }
}

double _lum(Color c) {
  double ch(double v) => v <= 0.03928 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
}

double contrast(Color a, Color b) {
  final la = _lum(a), lb = _lum(b);
  final hi = la > lb ? la : lb, lo = la > lb ? lb : la;
  return (hi + 0.05) / (lo + 0.05);
}

void main() {
  group('header', () {
    testWidgets('guest: logo, bell, sign in and menu; no logout', (tester) async {
      await pumpShell(tester);
      expect(find.byKey(const Key('header-logo')), findsOneWidget);
      expect(find.byKey(const Key('header-bell')), findsOneWidget);
      expect(find.byKey(const Key('header-signin')), findsOneWidget);
      expect(find.byKey(const Key('header-menu')), findsOneWidget);
      expect(find.byKey(const Key('header-logout')), findsNothing);
      // menu icon sits left of the logo
      expect(
        tester.getCenter(find.byKey(const Key('header-menu'))).dx,
        lessThan(tester.getCenter(find.byKey(const Key('header-logo'))).dx),
      );
      final bar = tester.widget<AppBar>(find.byType(AppBar));
      expect(bar.backgroundColor, AppColors.brand500);
    });

    testWidgets('signed in: logout asks first, cancel keeps the session', (tester) async {
      await pumpShell(tester, user: testUser());
      expect(find.byKey(const Key('header-logout')), findsOneWidget);
      await tester.tap(find.byKey(const Key('header-logout')));
      await tester.pumpAndSettle();
      expect(find.text('Sign out of NAAMPATA?'), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('header-logout')), findsOneWidget);

      await tester.tap(find.byKey(const Key('header-logout')));
      await tester.pumpAndSettle();
      await tester.tap(
        find.descendant(of: find.byType(AlertDialog), matching: find.text('Sign out')),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('header-signin')), findsOneWidget);
    });

    testWidgets('menu icon opens the drawer; outside tap closes it', (tester) async {
      await pumpShell(tester, user: testUser(), size: const Size(360, 1000));
      expect(find.byKey(const Key('drawer-Home')), findsNothing);
      await tester.tap(find.byKey(const Key('header-menu')));
      await tester.pumpAndSettle();
      for (final label in [
        'Home',
        'Search',
        'Saved',
        'Notifications',
        'Messages',
        'My requests',
        'My reviews',
        'My business',
        'Support',
        'Settings',
        'Profile',
      ]) {
        expect(find.byKey(Key('drawer-$label')), findsOneWidget, reason: label);
      }
      expect(find.byKey(const Key('drawer-signout')), findsOneWidget);
      expect(find.text('ada@example.com'), findsOneWidget);

      // the drawer slides in from the left edge
      expect(tester.getRect(find.byType(Drawer)).left, 0);
      await tester.tapAt(const Offset(350, 300)); // scrim on the right
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('drawer-Home')), findsNothing);
    });

    testWidgets('guest drawer says Welcome and offers Sign in / Join; item closes it', (
      tester,
    ) async {
      await pumpShell(tester);
      await tester.tap(find.byKey(const Key('header-menu')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('drawer-signin')), findsOneWidget);
      expect(find.byKey(const Key('drawer-join')), findsOneWidget);
      expect(
        find.descendant(of: find.byKey(const Key('drawer-header')), matching: find.text('Welcome')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('drawer-Search')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('drawer-Home')), findsNothing);
      expect(find.byKey(const Key('search-field')), findsOneWidget);
    });

    testWidgets('guest tapping My business goes to login', (tester) async {
      await pumpShell(tester, size: const Size(360, 1000));
      await tester.tap(find.byKey(const Key('header-menu')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('drawer-My business')));
      await tester.pumpAndSettle();
      expect(find.text('Welcome back to NAAMPATA.'), findsOneWidget);
    });
  });

  group('bottom bar', () {
    for (final scale in [1.0, 1.3]) {
      testWidgets('all five labels fit at 360x640, text scale $scale', (tester) async {
        await pumpShell(tester, textScale: scale);
        for (final l in ['Home', 'Search', 'Saved', 'Notifications', 'Profile']) {
          expect(
            find.descendant(of: find.byType(NavigationBar), matching: find.text(l)),
            findsOneWidget,
            reason: l,
          );
        }
        expect(tester.takeException(), isNull);
        final bar = tester.getRect(find.byType(NavigationBar));
        expect(bar.left, greaterThanOrEqualTo(12));
        expect(bar.right, lessThanOrEqualTo(348));
      });
    }
  });

  group('greeting', () {
    testWidgets('signed in: name, welcome back, no icons, no overflow at 1.3', (tester) async {
      await pumpShell(tester, user: testUser(), textScale: 1.3);
      expect(find.text('Welcome back to NAAMPATA'), findsOneWidget);
      expect(find.byKey(const Key('greeting-name')), findsOneWidget);
      expect(
        find.descendant(of: find.byKey(const Key('greeting-banner')), matching: find.byType(Icon)),
        findsNothing,
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('guest greeting', (tester) async {
      await pumpShell(tester);
      expect(find.text('Find local businesses near you'), findsWidgets);
      expect(find.text('Join NAAMPATA'), findsOneWidget);
    });

    test('time greeting by hour', () {
      expect(timeGreeting(DateTime(2026, 1, 1, 8)), 'Good Morning');
      expect(timeGreeting(DateTime(2026, 1, 1, 12)), 'Good Afternoon');
      expect(timeGreeting(DateTime(2026, 1, 1, 17)), 'Good Evening');
    });

    test('white on the banner orange passes large-text contrast (3:1)', () {
      expect(contrast(Colors.white, greetingBannerColor), greaterThanOrEqualTo(3.0));
    });
  });
}
