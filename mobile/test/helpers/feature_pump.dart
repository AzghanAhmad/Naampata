import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/core/theme/app_theme.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';

import 'fakes.dart';
import 'pump_app.dart';

/// Signed-in (or guest when [user] is null) auth repository.
MockAuthRepository authRepo([AppUser? user]) {
  final repo = MockAuthRepository();
  when(() => repo.onSessionEnded).thenAnswer((_) => const Stream<void>.empty());
  when(() => repo.restoreSession())
      .thenAnswer((_) async => user == null ? const RestoredGuest() : RestoredUser(user));
  when(() => repo.logout()).thenAnswer((_) async {});
  when(() => repo.logoutAll()).thenAnswer((_) async {});
  when(() => repo.me()).thenAnswer((_) async => user ?? AppUser.fromJson(userJson()));
  return repo;
}

AppUser testUser({
  String status = 'ACTIVE',
  bool verified = true,
  List<String> methods = const ['EMAIL'],
  Map<String, dynamic> extra = const {},
}) => AppUser.fromJson({
  ...userJson(status: status, verified: verified),
  'signInMethods': methods,
  ...extra,
});

/// Mounts [child] at `/` inside the real theme with auth + connectivity
/// overrides. [stubs] are extra paths (pushed screens) that render their path.
Future<ProviderContainer> pumpFeature(
  WidgetTester tester, {
  required Widget child,
  AppUser? user,
  MockAuthRepository? auth,
  List<Override> overrides = const [],
  List<String> stubs = const [],
  Size size = const Size(420, 1800),
  double textScale = 1,
}) async {
  await initializeDateFormatting('en_GB');
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        // Like the real tab roots: the screen only mounts once the session
        // restore finished.
        builder: (_, _) => Consumer(
          builder: (_, ref, _) =>
              ref.watch(authStateProvider) is AuthUnknown ? const SizedBox() : child,
        ),
      ),
      for (final s in stubs)
        GoRoute(
          path: s,
          builder: (_, _) => Scaffold(body: Text('STUB $s')),
        ),
    ],
  );
  late ProviderContainer container;
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        authRepositoryProvider.overrideWithValue(auth ?? authRepo(user)),
        connectivityStreamProvider.overrideWith((ref) => Stream.value(true)),
        ...overrides,
      ],
      child: Consumer(
        builder: (context, ref, _) {
          container = ProviderScope.containerOf(context);
          return MaterialApp.router(
            theme: AppTheme.light(useGoogleFonts: false),
            routerConfig: router,
            builder: (context, w) => MediaQuery(
              data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(textScale)),
              child: w!,
            ),
          );
        },
      ),
    ),
  );
  await tester.pump();
  await tester.pump();
  return container;
}
