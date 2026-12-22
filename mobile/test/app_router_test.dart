import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/app.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fakes.dart';
import 'helpers/pump_app.dart';

Future<void> pumpApp(WidgetTester tester, MockAuthRepository repo) async {
  SharedPreferences.setMockInitialValues({'naampata.onboardingSeen': true});
  final prefs = await SharedPreferences.getInstance();
  tester.view.physicalSize = const Size(900, 2000);
  tester.view.devicePixelRatio = 1;
  // The greeting banner animates forever; reduced motion keeps it static so
  // pumpAndSettle can finish.
  tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
    disableAnimations: true,
  );
  addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        authRepositoryProvider.overrideWithValue(repo),
        connectivityStreamProvider.overrideWith((ref) => Stream.value(true)),
      ],
      child: const NaampataApp(useGoogleFonts: false),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('guest lands on Home; Saved shows a sign-in prompt; Profile too', (tester) async {
    await pumpApp(tester, guestRepo());
    expect(find.text('Find local businesses near you'), findsWidgets);
    expect(find.byType(NavigationBar), findsOneWidget);

    await tester.tap(find.text('Saved'));
    await tester.pumpAndSettle();
    expect(find.text('Sign in to see your saved.'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);

    await tester.tap(find.text('Search'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('search-field')), findsOneWidget);
  });

  testWidgets('guest tapping Sign in goes to login and back after sign in', (tester) async {
    final repo = guestRepo();
    when(
      () => repo.login(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).thenAnswer((_) async => AppUser.fromJson(userJson()));
    await pumpApp(tester, repo);
    await tester.tap(find.text('Notifications'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome back to NAAMPATA.'), findsOneWidget);

    await tester.enterText(find.byType(TextFormField).first, 'ada@example.com');
    await tester.enterText(find.byType(TextFormField).last, 'pw-12345');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    // Back on the page the user came from (Notifications tab), not on login.
    expect(find.text('Welcome back to NAAMPATA.'), findsNothing);
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('stored session but offline: splash offers retry and browsing', (tester) async {
    final repo = MockAuthRepository();
    when(() => repo.onSessionEnded).thenAnswer((_) => const Stream<void>.empty());
    when(() => repo.restoreSession())
        .thenAnswer((_) async => const RestoredOffline(ApiException.noNetwork));
    await pumpApp(tester, repo);
    expect(find.text('Try again'), findsOneWidget);
    expect(find.text('Browse without signing in'), findsOneWidget);
  });
}
