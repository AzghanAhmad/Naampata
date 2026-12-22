import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';
import 'package:naampata_mobile/features/auth/presentation/code_screen.dart';

import '../../helpers/fakes.dart';
import '../../helpers/pump_app.dart';

AppUser sampleUser() => AppUser.fromJson(userJson());

void main() {
  late MockAuthRepository repo;
  setUp(() => repo = guestRepo());

  group('LoginScreen', () {
    testWidgets('empty submit shows validation errors and does not call the repository', (
      tester,
    ) async {
      await pumpAuthApp(tester, repo: repo);
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      expect(find.text('Enter a valid email'), findsOneWidget);
      expect(find.text('Enter your password'), findsOneWidget);
      verifyNever(
        () => repo.login(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      );
    });

    testWidgets('invalid email format is rejected', (tester) async {
      await pumpAuthApp(tester, repo: repo);
      await tester.enterText(find.byType(TextFormField).first, 'not-an-email');
      await tester.enterText(find.byType(TextFormField).last, 'secret');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      expect(find.text('Enter a valid email'), findsOneWidget);
    });

    testWidgets('valid submit calls the repository, shows loading, then signs in', (tester) async {
      final pending = Completer<AppUser>();
      when(
        () => repo.login(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      ).thenAnswer((_) => pending.future);
      final container = await pumpAuthApp(tester, repo: repo);

      await tester.enterText(find.byType(TextFormField).first, 'ada@example.com');
      await tester.enterText(find.byType(TextFormField).last, 'pw-12345');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();

      // Loading state: spinner shown and the form is locked.
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      // A second tap while loading does not double submit.
      await tester.tap(find.byType(FilledButton), warnIfMissed: false);
      await tester.pump();
      verify(() => repo.login(email: 'ada@example.com', password: 'pw-12345')).called(1);

      pending.complete(sampleUser());
      await tester.pump();
      await tester.pump();
      expect(container.read(authStateProvider), isA<AuthAuthenticated>());
    });

    testWidgets('wrong credentials show the web copy', (tester) async {
      when(
        () => repo.login(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      ).thenThrow(
        const ApiException(
          kind: ApiErrorKind.unauthorized,
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Invalid credentials',
        ),
      );
      await pumpAuthApp(tester, repo: repo);
      await tester.enterText(find.byType(TextFormField).first, 'ada@example.com');
      await tester.enterText(find.byType(TextFormField).last, 'bad-password');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      await tester.pump();
      expect(find.text('Wrong email or password'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsNothing);
    });

    testWidgets('network failure shows the offline message, not a crash', (tester) async {
      when(
        () => repo.login(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      ).thenThrow(ApiException.noNetwork);
      await pumpAuthApp(tester, repo: repo);
      await tester.enterText(find.byType(TextFormField).first, 'ada@example.com');
      await tester.enterText(find.byType(TextFormField).last, 'pw-12345');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      await tester.pump();
      expect(find.textContaining('No internet connection'), findsOneWidget);
    });

    testWidgets('password field can be revealed; social buttons are hidden', (tester) async {
      await pumpAuthApp(tester, repo: repo);
      EditableText field() => tester.widget<EditableText>(find.byType(EditableText).last);
      expect(field().obscureText, isTrue);
      await tester.tap(find.byTooltip('Show password'));
      await tester.pump();
      expect(field().obscureText, isFalse);
      expect(find.textContaining('Google'), findsNothing);
      expect(find.textContaining('Apple'), findsNothing);
    });
  });

  group('RegisterScreen', () {
    testWidgets('validates every field and the password rules', (tester) async {
      await pumpAuthApp(tester, repo: repo, location: '/register');
      await tester.tap(find.widgetWithText(FilledButton, 'Agree and join'));
      await tester.pump();
      expect(find.text('Enter a valid email'), findsOneWidget);
      expect(find.text('Enter your first name'), findsOneWidget);
      expect(find.text('Enter your last name'), findsOneWidget);
      expect(find.text('Use at least 8 characters'), findsOneWidget);
      verifyNever(
        () => repo.register(
          email: any(named: 'email'),
          password: any(named: 'password'),
          firstName: any(named: 'firstName'),
          lastName: any(named: 'lastName'),
          marketingOptIn: any(named: 'marketingOptIn'),
          regionHint: any(named: 'regionHint'),
        ),
      );
    });

    testWidgets('shows the exact web copy', (tester) async {
      await pumpAuthApp(tester, repo: repo, location: '/register');
      expect(find.text('Email me news and offers from NAAMPATA.'), findsOneWidget);
      expect(
        find.text(
          'By joining you confirm you are 18 or over and agree to the Terms of Service and Privacy Policy.',
        ),
        findsOneWidget,
      );
      expect(find.text('Agree and join'), findsOneWidget);
    });

    testWidgets('submit sends the marketing choice and opens the code screen', (tester) async {
      when(
        () => repo.register(
          email: any(named: 'email'),
          password: any(named: 'password'),
          firstName: any(named: 'firstName'),
          lastName: any(named: 'lastName'),
          marketingOptIn: any(named: 'marketingOptIn'),
          regionHint: any(named: 'regionHint'),
        ),
      ).thenAnswer(
        (_) async => const CodeChallenge(challengeId: 'c1', maskedEmail: 'a***@example.com'),
      );
      await pumpAuthApp(tester, repo: repo, location: '/register');

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'ada@example.com');
      await tester.enterText(fields.at(1), 'Ada');
      await tester.enterText(fields.at(2), 'Lovelace');
      await tester.enterText(fields.at(3), 'correct-horse-9');
      await tester.tap(find.byType(Checkbox));
      await tester.pump();
      await tester.tap(find.widgetWithText(FilledButton, 'Agree and join'));
      await tester.pumpAndSettle();

      verify(
        () => repo.register(
          email: 'ada@example.com',
          password: 'correct-horse-9',
          firstName: 'Ada',
          lastName: 'Lovelace',
          marketingOptIn: true,
          regionHint: any(named: 'regionHint'),
        ),
      ).called(1);
      expect(find.byType(CodeScreen), findsOneWidget);
      expect(find.text('We sent a code to a***@example.com'), findsOneWidget);
    });

    testWidgets('server field errors are shown under the field', (tester) async {
      when(
        () => repo.register(
          email: any(named: 'email'),
          password: any(named: 'password'),
          firstName: any(named: 'firstName'),
          lastName: any(named: 'lastName'),
          marketingOptIn: any(named: 'marketingOptIn'),
          regionHint: any(named: 'regionHint'),
        ),
      ).thenThrow(
        ApiException.fromEnvelope(400, {
          'success': false,
          'error': {
            'statusCode': 400,
            'code': 'BAD_REQUEST',
            'message': 'Validation failed',
            'details': ['email must be an email'],
          },
        }),
      );
      await pumpAuthApp(tester, repo: repo, location: '/register');
      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'ada@example.com');
      await tester.enterText(fields.at(1), 'Ada');
      await tester.enterText(fields.at(2), 'Lovelace');
      await tester.enterText(fields.at(3), 'correct-horse-9');
      await tester.tap(find.widgetWithText(FilledButton, 'Agree and join'));
      await tester.pump();
      await tester.pump();
      expect(find.text('Email must be an email'), findsOneWidget);
    });
  });

  group('CodeScreen', () {
    const args = CodeScreenArgs(
      challenge: CodeChallenge(challengeId: 'c1', maskedEmail: 'a***@example.com', sends: 1),
      purpose: CodePurpose.register,
    );

    Future<void> openCode(WidgetTester tester) async {
      await pumpAuthApp(tester, repo: repo, location: '/register');
      // Push the code route with extra through the real router.
      final ctx = tester.element(find.byType(Scaffold).first);
      GoRouter.of(ctx).push('/verify', extra: args);
      await tester.pumpAndSettle();
    }

    testWidgets('masked email, resend cooldown and enabling after 60 s', (tester) async {
      await openCode(tester);
      expect(find.text('We sent a code to a***@example.com'), findsOneWidget);
      expect(find.text('Resend code in 60s'), findsOneWidget);
      final resend = find.widgetWithText(OutlinedButton, 'Resend code in 60s');
      expect(tester.widget<OutlinedButton>(resend).onPressed, isNull);

      await tester.pump(const Duration(seconds: 61));
      expect(find.text('Resend code'), findsOneWidget);
      expect(
        tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'Resend code')).onPressed,
        isNotNull,
      );
    });

    testWidgets('wrong code shows the web copy with remaining tries', (tester) async {
      when(
        () => repo.verifyCode(
          challengeId: any(named: 'challengeId'),
          code: any(named: 'code'),
        ),
      ).thenThrow(
        const ApiException(
          kind: ApiErrorKind.validation,
          statusCode: 400,
          code: 'BAD_REQUEST',
          message: 'Invalid code',
        ),
      );
      await openCode(tester);
      await tester.enterText(find.byType(TextFormField), '123456');
      await tester.pump();
      await tester.pump();
      expect(
        find.text("That code isn't right. Check it and try again. 4 tries left."),
        findsOneWidget,
      );
      verify(() => repo.verifyCode(challengeId: 'c1', code: '123456')).called(1);
    });

    testWidgets('expired code asks to resend; short codes are not submitted', (tester) async {
      when(
        () => repo.verifyCode(
          challengeId: any(named: 'challengeId'),
          code: any(named: 'code'),
        ),
      ).thenThrow(
        const ApiException(
          kind: ApiErrorKind.unknown,
          statusCode: 410,
          code: 'CODE_EXPIRED',
          message: 'expired',
        ),
      );
      await openCode(tester);
      await tester.enterText(find.byType(TextFormField), '123');
      await tester.tap(find.widgetWithText(FilledButton, 'Verify'));
      await tester.pump();
      expect(find.text('Enter the 6-digit code'), findsOneWidget);
      verifyNever(
        () => repo.verifyCode(
          challengeId: any(named: 'challengeId'),
          code: any(named: 'code'),
        ),
      );

      await tester.enterText(find.byType(TextFormField), '654321');
      await tester.pump();
      await tester.pump();
      expect(find.text('This code has expired. Tap Resend code.'), findsOneWidget);
    });

    testWidgets('correct code signs the user in', (tester) async {
      when(
        () => repo.verifyCode(
          challengeId: any(named: 'challengeId'),
          code: any(named: 'code'),
        ),
      ).thenAnswer((_) async => sampleUser());
      await openCode(tester);
      await tester.enterText(find.byType(TextFormField), '123456');
      await tester.pumpAndSettle();
      final c = ProviderScope.containerOf(tester.element(find.byType(MaterialApp)));
      expect(c.read(authStateProvider), isA<AuthAuthenticated>());
    });
  });
}
