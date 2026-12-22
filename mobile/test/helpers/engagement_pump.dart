import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/core/theme/app_theme.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';

import 'package:intl/date_symbol_data_local.dart';

import 'fakes.dart';

AppUser testUser() => AppUser.fromJson(userJson());

/// Pumps [child] at `/` inside a real GoRouter. `/stub/...` pushes show a
/// marker text so tests can assert navigation. Signed in by default.
Future<GoRouter> pumpFeature(
  WidgetTester tester,
  Widget child, {
  List<Override> overrides = const [],
  bool signedIn = true,
  bool online = true,
  List<RouteBase> extraRoutes = const [],
  double textScale = 1,
}) async {
  await initializeDateFormatting('en_GB');
  tester.view.physicalSize = const Size(800, 1800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (_, _) => child),
      ...extraRoutes,
      GoRoute(
        path: '/:a',
        builder: (_, s) => Scaffold(body: Text('STUB ${s.uri}')),
      ),
      GoRoute(
        path: '/:a/:b',
        builder: (_, s) => Scaffold(body: Text('STUB ${s.uri}')),
      ),
      GoRoute(
        path: '/:a/:b/:c',
        builder: (_, s) => Scaffold(body: Text('STUB ${s.uri}')),
      ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        if (signedIn)
          authStateProvider.overrideWithValue(AuthAuthenticated(testUser()))
        else
          authStateProvider.overrideWithValue(const AuthGuest()),
        connectivityStreamProvider.overrideWith((ref) => Stream.value(online)),
        isOnlineProvider.overrideWithValue(online),
        ...overrides,
      ],
      child: MaterialApp.router(
        theme: AppTheme.light(useGoogleFonts: false),
        routerConfig: router,
        builder: (context, w) => MediaQuery(
          data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(textScale)),
          child: w!,
        ),
      ),
    ),
  );
  await tester.pump();
  await tester.pump();
  return router;
}
