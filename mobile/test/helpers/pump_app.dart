import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/core/theme/app_theme.dart';
import 'package:naampata_mobile/features/auth/auth_routes.dart';
import 'package:naampata_mobile/features/auth/data/auth_repository.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';

class MockAuthRepository extends Mock implements AuthRepository {}

/// A repository whose restore says "guest" and which never ends sessions.
MockAuthRepository guestRepo() {
  final repo = MockAuthRepository();
  when(() => repo.onSessionEnded).thenAnswer((_) => const Stream<void>.empty());
  when(() => repo.restoreSession()).thenAnswer((_) async => const RestoredGuest());
  return repo;
}

/// Pumps the REAL auth routes (login, register, verify...) starting at
/// [location]. A `/home` stub lets us assert navigation after sign-in.
Future<ProviderContainer> pumpAuthApp(
  WidgetTester tester, {
  required AuthRepository repo,
  String location = '/login',
}) async {
  tester.view.physicalSize = const Size(900, 2200);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  final router = GoRouter(
    initialLocation: location,
    routes: [
      ...authRoutes,
      GoRoute(
        path: '/home',
        builder: (_, _) => const Scaffold(body: Text('HOME STUB')),
      ),
    ],
  );
  late ProviderContainer container;
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        authRepositoryProvider.overrideWithValue(repo),
        connectivityStreamProvider.overrideWith((ref) => Stream.value(true)),
      ],
      child: Consumer(
        builder: (context, ref, _) {
          container = ProviderScope.containerOf(context);
          return MaterialApp.router(
            theme: AppTheme.light(useGoogleFonts: false),
            routerConfig: router,
          );
        },
      ),
    ),
  );
  await tester.pump();
  return container;
}
