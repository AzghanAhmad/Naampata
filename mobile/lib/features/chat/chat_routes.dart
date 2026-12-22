import 'package:go_router/go_router.dart';

import '../../core/routing/navigator_keys.dart';
import 'presentation/chat_list_screen.dart';
import 'presentation/chat_thread_screen.dart';
import 'presentation/new_chat_screen.dart';

/// `/chat` is protected by the router (`protectedTrees`).
/// `/chat/new` is declared before `/chat/:id`.
final List<RouteBase> chatRoutes = <RouteBase>[
  GoRoute(
    path: '/chat',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => const ChatListScreen(),
  ),
  GoRoute(
    path: '/chat/new',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) => NewChatScreen(
      businessId: state.uri.queryParameters['businessId'],
      businessName: state.uri.queryParameters['businessName'],
    ),
  ),
  GoRoute(
    path: '/chat/:id',
    parentNavigatorKey: rootNavigatorKey,
    builder: (context, state) {
      final extra = state.extra;
      return ChatThreadScreen(
        threadId: state.pathParameters['id']!,
        businessName:
            (extra is Map ? extra['businessName'] as String? : null) ??
            state.uri.queryParameters['businessName'],
      );
    },
  ),
];
