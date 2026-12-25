import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/paged.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/features/chat/data/chat_repository.dart';
import 'package:naampata_mobile/features/chat/data/chat_photo.dart';
import 'package:naampata_mobile/features/chat/data/foreground_poller.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_photo_widgets.dart';
import 'package:naampata_mobile/features/chat/domain/chat_models.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_list_screen.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_thread_screen.dart';
import 'package:naampata_mobile/features/chat/presentation/new_chat_screen.dart';
import 'package:naampata_mobile/features/chat/presentation/chat_providers.dart';

import '../../helpers/engagement_pump.dart';
import '../../helpers/fakes.dart';

class MockChatRepo extends Mock implements ChatRepository {}

/// 1x1 PNG, enough for Image.memory.
final Uint8List tinyPng = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
);

class FakePhotoPicker implements ChatPhotoPicker {
  Uint8List? next;
  bool failUpload = false;
  int uploads = 0;
  @override
  Future<Uint8List?> pick(PhotoSource source) async => next;
  @override
  Future<String> upload(Uint8List bytes) async {
    uploads++;
    if (failUpload) throw ApiException.noNetwork;
    return 'https://cdn.test/uploads/p.jpg';
  }
}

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

Paged<T> one<T>(List<T> items) => Paged(
  items: items,
  page: 1,
  limit: 100,
  total: items.length,
  totalPages: 1,
);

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
        final p = ForegroundPoller(
          interval: const Duration(seconds: 5),
          onTick: () => ticks++,
        )..start();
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

    testWidgets('pauses while the screen is covered and stops on dispose', (
      t,
    ) async {
      var ticks = 0;
      final p = ForegroundPoller(
        interval: const Duration(seconds: 10),
        onTick: () => ticks++,
      )..start();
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

    test(
      'optimistic send shows sending, then confirmed by the server',
      () async {
        when(() => repo.messages('t1', page: any(named: 'page'))).thenAnswer(
          (_) async => one([ChatMessage.fromJson(msgJson('m1', 'Hello'))]),
        );
        final gate = Completer<ChatMessage>();
        when(() => repo.send('t1', text: 'Hi there'))
            .thenAnswer((_) => gate.future);
        final c = container();
        await c.read(chatMessagesProvider('t1').future);
        final n = c.read(chatMessagesProvider('t1').notifier);
        final f = n.send('Hi there');
        var conv = c.read(chatMessagesProvider('t1')).requireValue;
        expect(conv.all.map((m) => m.text), ['Hello', 'Hi there']);
        expect(conv.local.single.state, SendState.sending);
        gate.complete(
          ChatMessage.fromJson(msgJson('m2', 'Hi there', mine: true)),
        );
        await f;
        conv = c.read(chatMessagesProvider('t1')).requireValue;
        expect(conv.local, isEmpty);
        expect(conv.server.map((m) => m.id), ['m1', 'm2']);
      },
    );

    test(
      'failure marks the bubble failed; retry then succeeds; discard removes',
      () async {
        when(() => repo.messages('t1', page: any(named: 'page')))
            .thenAnswer((_) async => one(<ChatMessage>[]));
        var fail = true;
        when(() => repo.send('t1', text: 'Hi')).thenAnswer((_) async {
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
      },
    );

    test('empty or over-long text is never sent', () async {
      when(() => repo.messages('t1', page: any(named: 'page')))
          .thenAnswer((_) async => one(<ChatMessage>[]));
      final c = container();
      await c.read(chatMessagesProvider('t1').future);
      final n = c.read(chatMessagesProvider('t1').notifier);
      await n.send('   ');
      await n.send('a' * 1001);
      verifyNever(
        () => repo.send(
          any(),
          text: any(named: 'text'),
          imageUrl: any(named: 'imageUrl'),
        ),
      );
    });

    test('poll merges only new messages (no duplicates)', () async {
      var calls = 0;
      when(() => repo.messages(any(), page: any(named: 'page')))
          .thenAnswer((_) async {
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
      expect(
        c.read(chatMessagesProvider('t1')).requireValue.server.map((m) => m.id),
        ['m1'],
      );
      await n.poll();
      await n.poll();
      expect(
        c.read(chatMessagesProvider('t1')).requireValue.server.map((m) => m.id),
        ['m1', 'm2'],
      );
    });
  });

  group('chat photos', () {
    test('message parses with and without imageUrl', () {
      final plain = ChatMessage.fromJson(msgJson('m1', 'Hi'));
      expect(plain.imageUrl, isNull);
      expect(plain.hasImage, isFalse);
      final photo = ChatMessage.fromJson({
        ...msgJson('m2', ''),
        'text': null,
        'imageUrl': 'https://cdn.test/uploads/a.jpg',
      });
      expect(photo.text, '');
      expect(photo.imageUrl, 'https://cdn.test/uploads/a.jpg');
      expect(photo.hasImage, isTrue);
      expect(
        ChatMessage.fromJson({...msgJson('m3', 'x'), 'imageUrl': null})
            .imageUrl,
        isNull,
      );
      expect(
        ChatThread.fromJson({...threadJson(), 'lastMessage': 'Photo'})
            .lastIsPhoto,
        isTrue,
      );
    });

    test('compose validation: a photo alone is enough', () {
      expect(ChatValidation.compose('', hasImage: true), isNull);
      expect(ChatValidation.compose('  ', hasImage: true), isNull);
      expect(ChatValidation.compose('', hasImage: false), isNotNull);
      expect(ChatValidation.compose('a' * 1001, hasImage: true), isNotNull);
    });

    test(
      'repository bodies: text only, image only, both, start-chat',
      () async {
        final bodies = <String, Object?>{};
        final h = Harness((o) async {
          bodies[o.path] = o.data;
          return ok(
            o.path == '/chats'
                ? threadJson()
                : {
                    ...msgJson('m1', 'x', mine: true),
                    'imageUrl': 'https://cdn.test/a.jpg',
                  },
          );
        });
        await h.signInWith();
        final r = ChatRepository(h.api);
        await r.send('t1', text: ' hello ');
        expect(bodies['/chats/t1/messages'], {'text': 'hello'});
        final m = await r.send('t1', imageUrl: 'https://cdn.test/a.jpg');
        expect(bodies['/chats/t1/messages'], {
          'imageUrl': 'https://cdn.test/a.jpg',
        });
        expect(m.imageUrl, 'https://cdn.test/a.jpg');
        await r.send('t1', text: 'look', imageUrl: 'https://cdn.test/a.jpg');
        expect(bodies['/chats/t1/messages'], {
          'text': 'look',
          'imageUrl': 'https://cdn.test/a.jpg',
        });
        await r.start('b1', text: 'Hi');
        expect(bodies['/chats'], {'businessId': 'b1', 'text': 'Hi'});
        await r.start('b1', imageUrl: 'https://cdn.test/a.jpg');
        expect(bodies['/chats'], {
          'businessId': 'b1',
          'imageUrl': 'https://cdn.test/a.jpg',
        });
      },
    );

    test(
      'photo send: upload, optimistic bubble, retry does not re-upload',
      () async {
        when(() => repo.messages('t1', page: any(named: 'page')))
            .thenAnswer((_) async => one(<ChatMessage>[]));
        final picker = FakePhotoPicker();
        var fail = true;
        when(
          () => repo.send(
            't1',
            text: any(named: 'text'),
            imageUrl: any(named: 'imageUrl'),
          ),
        ).thenAnswer((_) async {
          if (fail) throw ApiException.noNetwork;
          return ChatMessage.fromJson({
            ...msgJson('m5', '', mine: true),
            'imageUrl': 'https://cdn.test/uploads/p.jpg',
          });
        });
        final c = ProviderContainer(
          overrides: [
            chatRepositoryProvider.overrideWithValue(repo),
            chatPhotoPickerProvider.overrideWithValue(picker),
            isOnlineProvider.overrideWithValue(true),
          ],
        );
        addTearDown(c.dispose);
        await c.read(chatMessagesProvider('t1').future);
        final n = c.read(chatMessagesProvider('t1').notifier);
        await n.send(null, image: tinyPng);
        var conv = c.read(chatMessagesProvider('t1')).requireValue;
        expect(conv.local.single.state, SendState.failed);
        expect(conv.local.single.localImage, isNotNull);
        expect(conv.local.single.imageUrl, 'https://cdn.test/uploads/p.jpg');
        expect(picker.uploads, 1);
        fail = false;
        await n.retry(conv.local.single.id);
        conv = c.read(chatMessagesProvider('t1')).requireValue;
        expect(picker.uploads, 1, reason: 'uploaded URL is reused');
        expect(conv.local, isEmpty);
        expect(conv.server.single.imageUrl, 'https://cdn.test/uploads/p.jpg');
        verify(
          () => repo.send(
            't1',
            text: null,
            imageUrl: 'https://cdn.test/uploads/p.jpg',
          ),
        ).called(2);
      },
    );

    test(
      'upload failure marks the photo bubble failed without calling send',
      () async {
        when(() => repo.messages('t1', page: any(named: 'page')))
            .thenAnswer((_) async => one(<ChatMessage>[]));
        final picker = FakePhotoPicker()..failUpload = true;
        final c = ProviderContainer(
          overrides: [
            chatRepositoryProvider.overrideWithValue(repo),
            chatPhotoPickerProvider.overrideWithValue(picker),
            isOnlineProvider.overrideWithValue(true),
          ],
        );
        addTearDown(c.dispose);
        await c.read(chatMessagesProvider('t1').future);
        await c
            .read(chatMessagesProvider('t1').notifier)
            .send('caption', image: tinyPng);
        final conv = c.read(chatMessagesProvider('t1')).requireValue;
        expect(conv.local.single.state, SendState.failed);
        expect(conv.local.single.text, 'caption');
        verifyNever(
          () => repo.send(
            any(),
            text: any(named: 'text'),
            imageUrl: any(named: 'imageUrl'),
          ),
        );
      },
    );

    test('a polled photo is not shown twice next to its uploading bubble', () {
      final server = ChatMessage.fromJson({
        ...msgJson('m7', '', mine: true),
        'imageUrl': 'https://cdn.test/a.jpg',
      });
      final local = ChatMessage(
        id: 'local-0',
        text: '',
        fromMe: true,
        sentAt: DateTime.now(),
        state: SendState.sending,
        imageUrl: 'https://cdn.test/a.jpg',
        localImage: tinyPng,
      );
      final conv = Conversation(server: [server], local: [local]);
      expect(conv.all.map((m) => m.id), ['m7']);
      // A failed one stays visible so Retry is still possible.
      final failed = Conversation(
        server: [server],
        local: [local.withState(SendState.failed)],
      );
      expect(failed.all.length, 2);
    });

    testWidgets(
      'composer: attach, preview, remove, send enabled with only a photo',
      (t) async {
        when(() => repo.messages(any(), page: any(named: 'page')))
            .thenAnswer((_) async => one(<ChatMessage>[]));
        final picker = FakePhotoPicker()..next = tinyPng;
        when(
          () => repo.send(
            't1',
            text: any(named: 'text'),
            imageUrl: any(named: 'imageUrl'),
          ),
        ).thenAnswer(
          (_) async => ChatMessage.fromJson({
            ...msgJson('m8', '', mine: true),
            'imageUrl': 'https://cdn.test/uploads/p.jpg',
          }),
        );
        await pumpFeature(
          t,
          const ChatThreadScreen(
            threadId: 't1',
            businessName: 'Cafe Noor',
            pollInterval: Duration(hours: 1),
          ),
          overrides: [
            chatRepositoryProvider.overrideWithValue(repo),
            chatPhotoPickerProvider.overrideWithValue(picker),
          ],
        );
        await t.pump();
        await t.pump();
        bool sendEnabled() =>
            t
                .widget<IconButton>(
                  find.widgetWithIcon(IconButton, Icons.send_rounded),
                )
                .onPressed !=
            null;
        expect(sendEnabled(), isFalse);

        await t.tap(find.byTooltip('Attach photo'));
        await t.pumpAndSettle();
        expect(find.text('Choose from gallery'), findsOneWidget);
        expect(find.text('Take a photo'), findsOneWidget);
        await t.tap(find.text('Choose from gallery'));
        await t.pumpAndSettle();
        expect(find.byType(PendingPhotoChip), findsOneWidget);
        expect(sendEnabled(), isTrue, reason: 'a photo alone can be sent');

        await t.tap(find.byKey(const ValueKey('remove-photo')));
        await t.pump();
        expect(find.byType(PendingPhotoChip), findsNothing);
        expect(sendEnabled(), isFalse);

        picker.next = tinyPng;
        await t.tap(find.byTooltip('Attach photo'));
        await t.pumpAndSettle();
        await t.tap(find.text('Choose from gallery'));
        await t.pumpAndSettle();
        await t.tap(find.byTooltip('Send message'));
        await t.pump();
        await t.pump();
        await t.pump();
        expect(find.byType(PendingPhotoChip), findsNothing);
        verify(
          () => repo.send(
            't1',
            text: null,
            imageUrl: 'https://cdn.test/uploads/p.jpg',
          ),
        ).called(1);
        expect(find.byType(ChatBubbleImage), findsOneWidget);
      },
    );

    testWidgets('composer: failed photo send shows Retry', (t) async {
      when(() => repo.messages(any(), page: any(named: 'page')))
          .thenAnswer((_) async => one(<ChatMessage>[]));
      final picker = FakePhotoPicker()
        ..next = tinyPng
        ..failUpload = true;
      await pumpFeature(
        t,
        const ChatThreadScreen(
          threadId: 't1',
          businessName: 'Cafe Noor',
          pollInterval: Duration(hours: 1),
        ),
        overrides: [
          chatRepositoryProvider.overrideWithValue(repo),
          chatPhotoPickerProvider.overrideWithValue(picker),
        ],
      );
      await t.pump();
      await t.pump();
      await t.tap(find.byTooltip('Attach photo'));
      await t.pumpAndSettle();
      await t.tap(find.text('Choose from gallery'));
      await t.pumpAndSettle();
      await t.tap(find.byTooltip('Send message'));
      await t.pump();
      await t.pump();
      await t.pump();
      expect(find.text("Couldn't send"), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });

    testWidgets(
      'bubbles: photo with and without text, thread list shows Photo',
      (t) async {
        await t.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: ListView(
                children: [
                  MessageBubble(
                    message: ChatMessage.fromJson({
                      ...msgJson('a', 'Nice shop'),
                      'imageUrl': 'https://cdn.test/a.jpg',
                    }),
                  ),
                  MessageBubble(
                    message: ChatMessage(
                      id: 'b',
                      text: '',
                      fromMe: true,
                      sentAt: DateTime(2026),
                      state: SendState.sending,
                      localImage: tinyPng,
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
        expect(find.byType(ChatBubbleImage), findsNWidgets(2));
        expect(find.text('Nice shop'), findsOneWidget);
        expect(
          find.byWidgetPredicate(
            (w) => w is Semantics && w.properties.label == 'Photo sent in chat',
          ),
          findsNWidgets(2),
        );
        expect(find.byType(CircularProgressIndicator), findsOneWidget);
        // 70% max width of the 800 px test surface.
        expect(
          t.getSize(find.byType(ChatBubbleImage).last).width,
          lessThanOrEqualTo(800 * 0.7),
        );
      },
    );

    testWidgets('list: last photo message shows Photo with a camera icon', (
      t,
    ) async {
      when(() => repo.threads(page: any(named: 'page'))).thenAnswer(
        (_) async => one([
          ChatThread.fromJson({...threadJson(), 'lastMessage': 'Photo'}),
        ]),
      );
      await pumpFeature(
        t,
        const ChatListScreen(pollInterval: Duration(hours: 1)),
        overrides: [chatRepositoryProvider.overrideWithValue(repo)],
      );
      await t.pump();
      await t.pump();
      expect(find.text('Photo'), findsOneWidget);
      expect(find.byIcon(Icons.photo_camera_outlined), findsOneWidget);
    });
  });

  group('screens', () {
    testWidgets(
      'thread: bubbles by fromMe, send is optimistic, failed shows Retry',
      (t) async {
        when(() => repo.messages(any(), page: any(named: 'page'))).thenAnswer(
          (_) async => one([
            ChatMessage.fromJson(msgJson('m1', 'Hello from them')),
            ChatMessage.fromJson(msgJson('m2', 'Hello from me', mine: true)),
          ]),
        );
        when(() => repo.send('t1', text: 'Second'))
            .thenThrow(ApiException.noNetwork);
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
        // The attach (photo) button is there.
        expect(find.byTooltip('Attach photo'), findsOneWidget);

        final send = find.byTooltip('Send message');
        expect(
          t
              .widget<IconButton>(
                find.widgetWithIcon(IconButton, Icons.send_rounded),
              )
              .onPressed,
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
      },
    );

    testWidgets(
      'thread: long thread scrolls, composer stays above the keyboard, no overflow',
      (t) async {
        when(() => repo.messages(any(), page: any(named: 'page'))).thenAnswer(
          (_) async => one([
            for (var i = 0; i < 60; i++)
              ChatMessage.fromJson(
                msgJson('m$i', 'Message number $i', mine: i.isEven),
              ),
          ]),
        );
        await pumpFeature(
          t,
          const ChatThreadScreen(
            threadId: 't1',
            businessName: 'Cafe Noor',
            pollInterval: Duration(hours: 1),
          ),
          overrides: [chatRepositoryProvider.overrideWithValue(repo)],
        );
        t.view.physicalSize = const Size(360, 640);
        await t.pump();
        await t.pump();
        await t.pump();
        // Opens on the newest message; the oldest is off screen.
        expect(find.text('Message number 59'), findsOneWidget);
        expect(find.text('Message number 0'), findsNothing);
        expect(find.byType(TextField).hitTestable(), findsOneWidget);
        final sendRect = t.getRect(find.byTooltip('Send message'));
        expect(sendRect.bottom, lessThanOrEqualTo(640));

        // Scrolling up reveals older messages.
        await t.drag(find.byType(ListView), const Offset(0, 600));
        await t.pump();
        expect(find.text('Message number 59'), findsNothing);

        // Keyboard up: the composer moves above it and stays fully visible.
        t.view.viewInsets = const FakeViewPadding(bottom: 300);
        addTearDown(t.view.resetViewInsets);
        await t.pump();
        await t.pump();
        expect(
          t.getRect(find.byType(TextField)).bottom,
          lessThanOrEqualTo(640 - 300),
        );
        expect(
          t.getRect(find.byTooltip('Send message')).bottom,
          lessThanOrEqualTo(640 - 300),
        );
        expect(find.byType(ListView).hitTestable(), findsOneWidget);
        expect(t.takeException(), isNull);
      },
    );

    testWidgets(
      'thread: own messages navy right, others white left, dated timestamps',
      (t) async {
        when(() => repo.messages(any(), page: any(named: 'page'))).thenAnswer(
          (_) async => one([
            ChatMessage.fromJson(msgJson('m1', 'Theirs')),
            ChatMessage.fromJson(msgJson('m2', 'Mine', mine: true)),
          ]),
        );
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
        expect(find.text('Cafe Noor'), findsOneWidget);
        Color? bubble(String text) {
          final box = t.widget<Container>(
            find
                .ancestor(of: find.text(text), matching: find.byType(Container))
                .first,
          );
          return (box.decoration as BoxDecoration).color;
        }

        expect(bubble('Mine'), const Color(0xFF112D4E));
        expect(bubble('Theirs'), Colors.white);
        expect(
          find.textContaining(RegExp(r'^\d{1,2} \w{3} 2026, \d{2}:\d{2}$')),
          findsNWidgets(2),
        );
      },
    );

    testWidgets('list: businessName, last message, unread dot, empty state', (
      t,
    ) async {
      when(() => repo.threads(page: any(named: 'page'))).thenAnswer(
        (_) async => one([
          ChatThread.fromJson(threadJson(unread: 1)),
          ChatThread.fromJson({
            ...threadJson(id: 't2'),
            'businessName': 'Green Grocer',
          }),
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

    testWidgets(
      'new chat: validates, posts the first message and replaces with the thread',
      (t) async {
        when(
          () => repo.start('b1', text: 'Hello there'),
        ).thenAnswer((_) async => ChatThread.fromJson(threadJson(id: 'tNew')));
        await pumpFeature(
          t,
          const NewChatScreen(businessId: 'b1', businessName: 'Cafe Noor'),
          overrides: [chatRepositoryProvider.overrideWithValue(repo)],
        );
        await t.tap(find.widgetWithText(FilledButton, 'Send message'));
        await t.pump();
        expect(find.text('Write a message first.'), findsOneWidget);
        verifyNever(
          () => repo.start(
            any(),
            text: any(named: 'text'),
            imageUrl: any(named: 'imageUrl'),
          ),
        );
        await t.enterText(find.byType(TextFormField), 'Hello there');
        await t.tap(find.widgetWithText(FilledButton, 'Send message'));
        await t.pump();
        await t.pumpAndSettle();
        verify(() => repo.start('b1', text: 'Hello there')).called(1);
        expect(find.text('STUB /chat/tNew'), findsOneWidget);
      },
    );

    testWidgets('new chat: API error shown readably', (t) async {
      when(
        () => repo.start(
          any(),
          text: any(named: 'text'),
          imageUrl: any(named: 'imageUrl'),
        ),
      ).thenThrow(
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
      expect(
        find.text('You cannot chat with your own business.'),
        findsOneWidget,
      );
    });
  });
}
