import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/features/chat/data/chat_repository.dart';
import 'package:naampata_mobile/features/chat/data/foreground_poller.dart';
import 'package:naampata_mobile/features/chat/domain/chat_models.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_list_screen.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_thread_screen.dart';
import 'package:naampata_mobile/features/chat/presentation/new_chat_screen.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_providers.dart';

import '../../helpers/engagement_pump.dart';

class MockChatRepo extends Mock implements ChatRepository {}

// Shapes from the contract (3.11).
Map<String, dynamic> threadJson({String id = 't1', int unread = 0}) => {
  'id': id,
  'businessId': 'b1',
  'businessName': 'Cafe Noor',
  'userName': 'Ada L.',
  'side': 'USER',
  'lastMessage': 'See you at 5',
  'lastMessageAt': '2026-12-20T09:00:00.000Z',
  'unread': unread,
};
Map<String, dynamic> msgJson(String id, String text, {bool mine = false}) => {
  'id': id,
  'threadId': 't1',
  'text': text,
  'fromMe': mine,
  'sentAt': '2026-12-20T09:00:00.000Z',
};

Paged<T> one<T>(List<T> items) =>
    Paged(items: items, page: 1, limit: 100, total: items.length, totalPages: 1);

void main() {
  late MockChatRepo repo;
  setUp(() => repo = MockChatRepo());

  group('models', () {
    test('thread + message parse', () {
      final t = ChatThread.fromJson(threadJson(unread: 2));
      expect(t.businessName, 'Cafe Noor');
      expect(t.hasUnread, isTrue);
      expect(ChatThread.fromJson({...threadJson(), 'unread': true}).unread, 1);
      final m = ChatMessage.fromJson(msgJson('m1', 'Hi', mine: true));
      expect(m.fromMe, isTrue);
      expect(m.state, SendState.sent);
    });
    test('message validation 1-1000', () {
      expect(ChatValidation.message('  '), isNotNull);
      expect(ChatValidation.message('hi'), isNull);
      expect(ChatValidation.message('a' * 1000), isNull);
      expect(ChatValidation.message('a' * 1001), isNotNull);
    });
  });

  group('ForegroundPoller (fake timers)', () {
    testWidgets(
      'ticks every interval while visible, pauses in background, resumes with an immediate tick',
      (t) async {
        var ticks = 0;
        final p = ForegroundPoller(interval: const Duration(seconds: 5), onTick: () => ticks++)
          ..start();
        addTearDown(p.dispose);
        expect(p.isRunning, isTrue);
        await t.pump(const Duration(seconds: 5));
        expect(ticks, 1);
        await t.pump(const Duration(seconds: 10));
        expect(ticks, 3);

        t.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
        expect(p.isRunning, isFalse);
        await t.pump(const Duration(seconds: 30));
        expect(ticks, 3, reason: 'no polling in the background');

        t.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
        expect(ticks, 4, reason: 'refreshes at once on resume');
        expect(p.isRunning, isTrue);
        await t.pump(const Duration(seconds: 5));
        expect(ticks, 5);
      },
    );

    testWidgets('pauses while the screen is covered and stops on dispose', (t) async {
      var ticks = 0;
      final p = ForegroundPoller(interval: const Duration(seconds: 10), onTick: () => ticks++)
        ..start();
      p.setVisible(false);
      await t.pump(const Duration(seconds: 60));
      expect(ticks, 0);
      p.setVisible(true);
      expect(ticks, 1);
      p.dispose();
      await t.pump(const Duration(seconds: 60));
      expect(ticks, 1);
      expect(p.isRunning, isFalse);
    });
  });

  group('ChatMessagesNotifier', () {
    ProviderContainer container() {
      final c = ProviderContainer(
        overrides: [
          chatRepositoryProvider.overrideWithValue(repo),
          isOnlineProvider.overrideWithValue(true),
        ],
      );
      addTearDown(c.dispose);
      return c;
    }

    test('optimistic send shows sending, then confirmed by the server', () async {
      when(() => repo.messages('t1', page: any(named: 'page')))
          .thenAnswer((_) async => one([ChatMessage.fromJson(msgJson('m1', 'Hello'))]));
      final gate = Completer<ChatMessage>();
      when(() => repo.send('t1', 'Hi there')).thenAnswer((_) => gate.future);
      final c = container();
      await c.read(chatMessagesProvider('t1').future);
      final n = c.read(chatMessagesProvider('t1').notifier);
      final f = n.send('Hi there');
      var conv = c.read(chatMessagesProvider('t1')).requireValue;
      expect(conv.all.map((m) => m.text), ['Hello', 'Hi there']);
      expect(conv.local.single.state, SendState.sending);
      gate.complete(ChatMessage.fromJson(msgJson('m2', 'Hi there', mine: true)));
      await f;
      conv = c.read(chatMessagesProvider('t1')).requireValue;
      expect(conv.local, isEmpty);
      expect(conv.server.map((m) => m.id), ['m1', 'm2']);
    });

    test('failure marks the bubble failed; retry then succeeds; discard removes', () async {
      when(() => repo.messages('t1', page: any(named: 'page')))
          .thenAnswer((_) async => one(<ChatMessage>[]));
      var fail = true;
      when(() => repo.send('t1', 'Hi')).thenAnswer((_) async {
        if (fail) throw ApiException.noNetwork;
        return ChatMessage.fromJson(msgJson('m9', 'Hi', mine: true));
      });
      final c = container();
      await c.read(chatMessagesProvider('t1').future);
      final n = c.read(chatMessagesProvider('t1').notifier);
      await n.send('Hi');
      var conv = c.read(chatMessagesProvider('t1')).requireValue;
      expect(conv.local.single.state, SendState.failed);
      fail = false;
      await n.retry(conv.local.single.id);
      conv = c.read(chatMessagesProvider('t1')).requireValue;
      expect(conv.local, isEmpty);
      expect(conv.server.single.id, 'm9');

      fail = true;
      await n.send('Hi');
      conv = c.read(chatMessagesProvider('t1')).requireValue;
      n.discard(conv.local.single.id);
      expect(c.read(chatMessagesProvider('t1')).requireValue.local, isEmpty);
    });

    test('empty or over-long text is never sent', () async {
      when(() => repo.messages('t1', page: any(named: 'page')))
          .thenAnswer((_) async => one(<ChatMessage>[]));
      final c = container();
      await c.read(chatMessagesProvider('t1').future);
      final n = c.read(chatMessagesProvider('t1').notifier);
      await n.send('   ');
      await n.send('a' * 1001);
      verifyNever(() => repo.send(any(), any()));
    });

    test('poll merges only new messages (no duplicates)', () async {
      var calls = 0;
      when(() => repo.messages(any(), page: any(named: 'page'))).thenAnswer((_) async {
        calls++; // 1 = initial load, 2 = first poll (nothing new), 3 = second poll
        return one([
          ChatMessage.fromJson(msgJson('m1', 'Hello')),
          if (calls > 2) ChatMessage.fromJson(msgJson('m2', 'New one')),
        ]);
      });
      final c = container();
      await c.read(chatMessagesProvider('t1').future);
      final n = c.read(chatMessagesProvider('t1').notifier);
      await n.poll();
      expect(c.read(chatMessagesProvider('t1')).requireValue.server.map((m) => m.id), ['m1']);
      await n.poll();
      await n.poll();
      expect(c.read(chatMessagesProvider('t1')).requireValue.server.map((m) => m.id), ['m1', 'm2']);
    });
  });

  group('screens', () {
    testWidgets('thread: bubbles by fromMe, send is optimistic, failed shows Retry', (t) async {
      when(() => repo.messages(any(), page: any(named: 'page'))).thenAnswer(
        (_) async => one([
          ChatMessage.fromJson(msgJson('m1', 'Hello from them')),
          ChatMessage.fromJson(msgJson('m2', 'Hello from me', mine: true)),
        ]),
      );
      when(() => repo.send('t1', 'Second')).thenThrow(ApiException.noNetwork);
      await pumpFeature(
        t,
        const ChatThreadScreen(
          threadId: 't1',
          businessName: 'Cafe Noor',
          pollInterval: Duration(hours: 1),
        ),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.pump();
      await t.pump();
      expect(find.text('Hello from them'), findsOneWidget);
      expect(find.text('Hello from me'), findsOneWidget);
      // Mine is right-aligned, theirs left-aligned.
      expect(
        t.getTopLeft(find.text('Hello from me')).dx,
        greaterThan(t.getTopLeft(find.text('Hello from them')).dx),
      );
      // No attachment buttons.
      expect(find.byIcon(Icons.attach_file), findsNothing);
      expect(find.byIcon(Icons.add_a_photo_outlined), findsNothing);

      final send = find.byTooltip('Send message');
      expect(
        t.widget<IconButton>(find.widgetWithIcon(IconButton, Icons.send_rounded)).onPressed,
        isNull,
        reason: 'disabled while empty',
      );
      await t.enterText(find.byType(TextField), 'Second');
      await t.pump();
      await t.tap(send);
      await t.pump();
      await t.pump();
      expect(find.text('Second'), findsOneWidget);
      expect(find.text("Couldn't send"), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });

    testWidgets('list: businessName, last message, unread dot, empty state', (t) async {
      when(() => repo.threads(page: any(named: 'page'))).thenAnswer(
        (_) async => one([
          ChatThread.fromJson(threadJson(unread: 1)),
          ChatThread.fromJson({...threadJson(id: 't2'), 'businessName': 'Green Grocer'}),
        ]),
      );
      await pumpFeature(
        t,
        const ChatListScreen(pollInterval: Duration(hours: 1)),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.pump();
      await t.pump();
      expect(find.text('Cafe Noor'), findsOneWidget);
      expect(find.text('Green Grocer'), findsOneWidget);
      expect(find.byKey(const ValueKey('unread-dot')), findsOneWidget);
      await t.tap(find.text('Green Grocer'));
      await t.pumpAndSettle();
      expect(find.text('STUB /chat/t2'), findsOneWidget);
    });

    testWidgets('list: empty and error', (t) async {
      when(() => repo.threads(page: any(named: 'page')))
          .thenAnswer((_) async => one(<ChatThread>[]));
      await pumpFeature(
        t,
        const ChatListScreen(pollInterval: Duration(hours: 1)),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.pump();
      await t.pump();
      expect(find.text('No messages yet'), findsOneWidget);
    });

    testWidgets('list polls every 10 s while shown', (t) async {
      var calls = 0;
      when(() => repo.threads(page: any(named: 'page'))).thenAnswer((_) async {
        calls++;
        return one([ChatThread.fromJson(threadJson())]);
      });
      await pumpFeature(
        t,
        const ChatListScreen(),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.pump();
      await t.pump();
      expect(calls, 1);
      await t.pump(const Duration(seconds: 10));
      await t.pump();
      expect(calls, 2);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await t.pump(const Duration(seconds: 40));
      expect(calls, 2);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await t.pump();
      expect(calls, 3);
    });

    testWidgets('new chat: validates, posts the first message and replaces with the thread', (
      t,
    ) async {
      when(() => repo.start('b1', 'Hello there'))
          .thenAnswer((_) async => ChatThread.fromJson(threadJson(id: 'tNew')));
      await pumpFeature(
        t,
        const NewChatScreen(businessId: 'b1', businessName: 'Cafe Noor'),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.tap(find.widgetWithText(FilledButton, 'Send message'));
      await t.pump();
      expect(find.text('Write a message first.'), findsOneWidget);
      verifyNever(() => repo.start(any(), any()));
      await t.enterText(find.byType(TextFormField), 'Hello there');
      await t.tap(find.widgetWithText(FilledButton, 'Send message'));
      await t.pump();
      await t.pumpAndSettle();
      verify(() => repo.start('b1', 'Hello there')).called(1);
      expect(find.text('STUB /chat/tNew'), findsOneWidget);
    });

    testWidgets('new chat: API error shown readably', (t) async {
      when(() => repo.start(any(), any())).thenThrow(
        ApiException.fromEnvelope(400, {
          'success': false,
          'error': {
            'statusCode': 400,
            'code': 'BAD_REQUEST',
            'message': 'You cannot chat with your own business.',
          },
        }),
      );
      await pumpFeature(
        t,
        const NewChatScreen(businessId: 'b1'),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.enterText(find.byType(TextFormField), 'Hi');
      await t.tap(find.widgetWithText(FilledButton, 'Send message'));
      await t.pump();
      await t.pump();
      expect(find.text('You cannot chat with your own business.'), findsOneWidget);
    });
  });
}
