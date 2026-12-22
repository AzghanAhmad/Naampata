import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/features/support/data/support_repository.dart';
import 'package:naampata_mobile/features/support/domain/support_models.dart';
import 'package:naampata_mobile/features/support/presentation/new_ticket_screen.dart';
import 'package:naampata_mobile/features/support/presentation/report_sheet.dart';
import 'package:naampata_mobile/features/support/presentation/support_providers.dart';
import 'package:naampata_mobile/features/support/presentation/ticket_detail_screen.dart';

import '../../helpers/feature_pump.dart';

class MockSupportRepository extends Mock implements SupportRepository {}

const ticketRow = {
  'id': 't1',
  'number': 42,
  'topic': 'My account',
  'subject': 'Cannot sign in',
  'state': 'ANSWERED',
  'lastActivityAt': '2026-03-01T10:00:00.000Z',
  'createdAt': '2026-02-28T10:00:00.000Z',
  'messageCount': 2,
};

Map<String, dynamic> ticketDetail({String state = 'OPEN'}) => {
  ...ticketRow,
  'state': state,
  'messages': [
    {
      'id': 'm1',
      'authorType': 'USER',
      'body': 'Help me',
      'createdAt': '2026-02-28T10:00:00.000Z',
      'attachments': [],
    },
    {
      'id': 'm2',
      'authorType': 'ADMIN',
      'body': 'Try again now',
      'createdAt': '2026-03-01T10:00:00.000Z',
      'attachments': [
        {'id': 'a1', 'url': 'https://x/y.png', 'mimeType': 'image/png'},
      ],
    },
  ],
};

void main() {
  setUpAll(() {
    registerFallbackValue(ReportTargetType.business);
    registerFallbackValue(ReportReason.spam);
  });

  group('models', () {
    test('ticket row and detail', () {
      final t = SupportTicket.fromJson(ticketRow);
      expect(t.number, 42);
      expect(t.state, TicketState.answered);
      expect(t.messageCount, 2);
      final d = SupportTicket.fromJson(ticketDetail(state: 'CLOSED'));
      expect(d.isClosed, isTrue);
      expect(d.messages, hasLength(2));
      expect(d.messages.first.fromTeam, isFalse);
      expect(d.messages.last.fromTeam, isTrue);
      expect(d.messages.last.attachmentUrls, ['https://x/y.png']);
    });

    test('TicketCreated and report enums', () {
      final c = TicketCreated.fromJson({'ticketNumber': 7, 'joined': true});
      expect(c.ticketNumber, 7);
      expect(c.joined, isTrue);
      expect(ReportReason.values.map((r) => r.api), [
        'FAKE_OR_MISLEADING',
        'SPAM',
        'SCAM',
        'INAPPROPRIATE',
        'COPYRIGHT',
        'BANNED_OR_REGULATED',
        'DEAD_OR_UNSAFE_LINK',
        'CHILD_SAFETY',
        'OTHER',
      ]);
      expect(ReportTargetType.fromApi('review'), ReportTargetType.review);
      expect(ReportTargetType.fromApi('nope'), isNull);
    });
  });

  group('NewTicketScreen', () {
    late MockSupportRepository repo;
    setUp(() {
      repo = MockSupportRepository();
      when(
        () => repo.createTicket(
          name: any(named: 'name'),
          email: any(named: 'email'),
          topic: any(named: 'topic'),
          subject: any(named: 'subject'),
          message: any(named: 'message'),
        ),
      ).thenAnswer((_) async => const TicketCreated(ticketNumber: 1234, joined: false));
    });

    Future<void> chooseTopic(WidgetTester tester) async {
      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      await tester.tap(find.text('My account').last);
      await tester.pumpAndSettle();
    }

    testWidgets('empty submit shows validation errors and sends nothing', (tester) async {
      await pumpFeature(
        tester,
        child: const NewTicketScreen(),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.ensureVisible(find.text('Send message'));
      await tester.tap(find.text('Send message'));
      await tester.pump();
      expect(find.text('Enter your name'), findsOneWidget);
      expect(find.text('Enter a valid email'), findsOneWidget);
      expect(find.text('Choose a topic'), findsWidgets);
      expect(find.text('Enter a subject'), findsOneWidget);
      expect(find.text('Write your message'), findsOneWidget);
      verifyNever(
        () => repo.createTicket(
          name: any(named: 'name'),
          email: any(named: 'email'),
          topic: any(named: 'topic'),
          subject: any(named: 'subject'),
          message: any(named: 'message'),
        ),
      );
    });

    testWidgets('guest can fill the form and gets the ticket number', (tester) async {
      await pumpFeature(
        tester,
        child: const NewTicketScreen(),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      );
      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Guest Person');
      await tester.enterText(fields.at(1), 'guest@example.com');
      await chooseTopic(tester);
      await tester.enterText(fields.at(2), 'A subject');
      await tester.enterText(fields.at(3), 'A message');
      await tester.ensureVisible(find.text('Send message'));
      await tester.tap(find.text('Send message'));
      await tester.pump();
      await tester.pump();
      verify(
        () => repo.createTicket(
          name: 'Guest Person',
          email: 'guest@example.com',
          topic: 'My account',
          subject: 'A subject',
          message: 'A message',
        ),
      ).called(1);
      expect(find.textContaining('#1234'), findsOneWidget);
    });

    testWidgets('signed in: name and email are prefilled and locked', (tester) async {
      await pumpFeature(
        tester,
        child: const NewTicketScreen(),
        user: testUser(),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      );
      expect(find.text('Ada Lovelace'), findsOneWidget);
      expect(find.text('ada@example.com'), findsOneWidget);
      final name = tester.widget<TextFormField>(find.byType(TextFormField).at(0));
      expect(name.enabled, isFalse);
    });

    testWidgets('API error is shown and the form stays', (tester) async {
      when(
        () => repo.createTicket(
          name: any(named: 'name'),
          email: any(named: 'email'),
          topic: any(named: 'topic'),
          subject: any(named: 'subject'),
          message: any(named: 'message'),
        ),
      ).thenThrow(
        const ApiException(
          kind: ApiErrorKind.rateLimited,
          statusCode: 429,
          message: 'Too many attempts. Please wait a moment and try again.',
        ),
      );
      await pumpFeature(
        tester,
        child: const NewTicketScreen(),
        user: testUser(),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      );
      final fields = find.byType(TextFormField);
      await chooseTopic(tester);
      await tester.enterText(fields.at(2), 'S');
      await tester.enterText(fields.at(3), 'M');
      await tester.ensureVisible(find.text('Send message'));
      await tester.tap(find.text('Send message'));
      await tester.pump();
      await tester.pump();
      expect(find.textContaining('Too many attempts'), findsOneWidget);
    });
  });

  group('TicketDetailScreen', () {
    late MockSupportRepository repo;
    setUp(() => repo = MockSupportRepository());

    testWidgets('shows messages and sends a reply', (tester) async {
      when(() => repo.ticket('t1')).thenAnswer((_) async => SupportTicket.fromJson(ticketDetail()));
      when(() => repo.reply('t1', any()))
          .thenAnswer((_) async => const SupportMessage(id: 'm3', fromTeam: false, body: 'x'));
      await pumpFeature(
        tester,
        child: const TicketDetailScreen(ticketId: 't1'),
        user: testUser(),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      expect(find.text('Help me'), findsOneWidget);
      expect(find.text('Try again now'), findsOneWidget);
      await tester.enterText(find.byType(TextFormField), 'Thanks');
      await tester.tap(find.text('Send reply'));
      await tester.pump();
      await tester.pump();
      verify(() => repo.reply('t1', 'Thanks')).called(1);
    });

    testWidgets('closed tickets cannot be replied to', (tester) async {
      when(() => repo.ticket('t1'))
          .thenAnswer((_) async => SupportTicket.fromJson(ticketDetail(state: 'CLOSED')));
      await pumpFeature(
        tester,
        child: const TicketDetailScreen(ticketId: 't1'),
        user: testUser(),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      );
      await tester.pump();
      expect(find.text('Send reply'), findsNothing);
      expect(find.textContaining('This ticket is closed'), findsOneWidget);
    });
  });

  group('Report', () {
    late MockSupportRepository repo;
    setUp(() {
      repo = MockSupportRepository();
      when(
        () => repo.report(
          type: any(named: 'type'),
          targetId: any(named: 'targetId'),
          reason: any(named: 'reason'),
          note: any(named: 'note'),
        ),
      ).thenAnswer((_) async {});
    });

    Future<void> pumpReport(WidgetTester tester) => pumpFeature(
      tester,
      child: const ReportScreen(
        type: ReportTargetType.review,
        targetId: 'rev-1',
        name: 'This review',
      ),
      overrides: [supportRepositoryProvider.overrideWithValue(repo)],
      size: const Size(420, 2400),
    );

    testWidgets('lists the reasons and requires one', (tester) async {
      await pumpReport(tester);
      expect(find.text('Spam'), findsOneWidget);
      expect(find.text('Stolen photo or text (copyright)'), findsOneWidget);
      expect(find.text('Child safety concern'), findsOneWidget);
      await tester.tap(find.text('Send report'));
      await tester.pump();
      expect(find.text('Choose a reason.'), findsOneWidget);
      verifyNever(
        () => repo.report(
          type: any(named: 'type'),
          targetId: any(named: 'targetId'),
          reason: any(named: 'reason'),
          note: any(named: 'note'),
        ),
      );
    });

    testWidgets('sends reason and note, shows thanks (guest allowed)', (tester) async {
      await pumpReport(tester);
      await tester.tap(find.text('Scam'));
      await tester.pump();
      await tester.enterText(find.byType(TextFormField), 'looks fake');
      await tester.tap(find.text('Send report'));
      await tester.pump();
      await tester.pump();
      verify(
        () => repo.report(
          type: ReportTargetType.review,
          targetId: 'rev-1',
          reason: ReportReason.scam,
          note: 'looks fake',
        ),
      ).called(1);
      expect(find.text('Thanks, we received your report.'), findsOneWidget);
    });

    testWidgets('429 shows a readable message and keeps the form', (tester) async {
      when(
        () => repo.report(
          type: any(named: 'type'),
          targetId: any(named: 'targetId'),
          reason: any(named: 'reason'),
          note: any(named: 'note'),
        ),
      ).thenThrow(
        const ApiException(kind: ApiErrorKind.rateLimited, statusCode: 429, message: 'x'),
      );
      await pumpReport(tester);
      await tester.tap(find.text('Spam'));
      await tester.pump();
      await tester.tap(find.text('Send report'));
      await tester.pump();
      await tester.pump();
      expect(find.textContaining('several reports'), findsOneWidget);
      expect(find.text('Send report'), findsOneWidget);
    });

    testWidgets('invalid route arguments show an empty state', (tester) async {
      await pumpFeature(tester, child: const ReportScreen(type: null, targetId: null));
      expect(find.text("This can't be reported"), findsOneWidget);
    });

    testWidgets('showReportSheet opens the sheet', (tester) async {
      await pumpFeature(
        tester,
        child: Builder(
          builder: (context) => TextButton(
            onPressed: () =>
                showReportSheet(context, ReportTargetType.business, 'b1', name: 'Joe Cafe'),
            child: const Text('open'),
          ),
        ),
        overrides: [supportRepositoryProvider.overrideWithValue(repo)],
        size: const Size(420, 2400),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      expect(find.text('Report Joe Cafe'), findsOneWidget);
      expect(find.byIcon(Icons.radio_button_unchecked), findsWidgets);
    });
  });
}
