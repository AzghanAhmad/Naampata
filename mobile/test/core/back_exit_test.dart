import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/core/routing/app_shell.dart';
import 'package:naampata_mobile/core/theme/app_theme.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';

/// Android back-button behaviour of the shell (PopScope + StatefulShellRoute).
void main() {
  late List<MethodCall> platformCalls;
  late GoRouter router;

  Future<void> pumpApp(WidgetTester t) async {
    platformCalls = [];
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (c) async {
      platformCalls.add(c);
      return null;
    });
    addTearDown(
      () =>
          t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    t.view.physicalSize = const Size(400, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    Widget page(String text, {Widget? extra}) =>
        Scaffold(body: Column(children: [Text(text), ?extra]));
    router = GoRouter(
      initialLocation: '/home',
      routes: [
        StatefulShellRoute.indexedStack(
          builder: (context, state, shell) => AppShell(navigationShell: shell),
          branches: [
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/home',
                  builder: (_, _) => page('HOME PAGE'),
                  routes: [GoRoute(path: 'detail', builder: (_, _) => page('DETAIL PAGE'))],
                ),
              ],
            ),
            StatefulShellBranch(
              routes: [GoRoute(path: '/search', builder: (_, _) => page('SEARCH PAGE'))],
            ),
            StatefulShellBranch(
              routes: [GoRoute(path: '/saved', builder: (_, _) => page('SAVED PAGE'))],
            ),
            StatefulShellBranch(
              routes: [GoRoute(path: '/notifications', builder: (_, _) => page('N PAGE'))],
            ),
            StatefulShellBranch(
              routes: [GoRoute(path: '/profile', builder: (_, _) => page('PROFILE PAGE'))],
            ),
          ],
        ),
      ],
    );
    await t.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [
          authStateProvider.overrideWithValue(const AuthGuest()),
          connectivityStreamProvider.overrideWith((ref) => Stream.value(true)),
          isOnlineProvider.overrideWithValue(true),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(useGoogleFonts: false),
          routerConfig: router,
        ),
      ),
    );
    await t.pump();
    await t.pump();
  }

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 6; i++) {
      await t.pump(const Duration(milliseconds: 300));
    }
  }

  Future<void> back(WidgetTester t) async {
    await t.binding.handlePopRoute();
    await t.pump();
    await settle(t);
  }

  int pops() => platformCalls.where((c) => c.method == 'SystemNavigator.pop').length;

  testWidgets('Home root: back asks "Exit NAAMPATA?"; Stay keeps the app, Exit closes it', (
    t,
  ) async {
    await pumpApp(t);
    expect(find.text('HOME PAGE'), findsOneWidget);
    await back(t);
    expect(find.text('Exit NAAMPATA?'), findsOneWidget);
    expect(pops(), 0, reason: 'never closes without the dialog');

    await t.tap(find.text('Stay'));
    await settle(t);
    expect(find.text('Exit NAAMPATA?'), findsNothing);
    expect(pops(), 0);
    expect(find.text('HOME PAGE'), findsOneWidget);

    await back(t);
    await t.tap(find.text('Exit'));
    await settle(t);
    expect(pops(), 1);
  });

  testWidgets('non-Home tab root: back goes to Home first, no dialog', (t) async {
    await pumpApp(t);
    await t.tap(find.text('Saved'));
    await settle(t);
    expect(find.text('SAVED PAGE'), findsOneWidget);
    await back(t);
    expect(find.text('HOME PAGE'), findsOneWidget);
    expect(find.text('Exit NAAMPATA?'), findsNothing);
    expect(pops(), 0);
  });

  testWidgets('pushed screen pops normally, no dialog', (t) async {
    await pumpApp(t);
    router.push('/home/detail');
    await t.pump();
    await settle(t);
    expect(find.text('DETAIL PAGE'), findsOneWidget);
    await back(t);
    expect(find.text('DETAIL PAGE'), findsNothing);
    expect(find.text('HOME PAGE'), findsOneWidget);
    expect(find.text('Exit NAAMPATA?'), findsNothing);
    expect(pops(), 0);
  });

  testWidgets('open drawer: back closes the drawer first, not the app', (t) async {
    await pumpApp(t);
    await t.tap(find.byKey(const Key('header-menu')));
    await settle(t);
    expect(find.byKey(const Key('drawer-header')), findsOneWidget);
    await back(t);
    expect(find.byKey(const Key('drawer-header')), findsNothing);
    expect(find.text('Exit NAAMPATA?'), findsNothing);
    expect(pops(), 0);
    await back(t);
    expect(find.text('Exit NAAMPATA?'), findsOneWidget);
  });
}
