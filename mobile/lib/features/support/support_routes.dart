import 'package:go_router/go_router.dart';

import '../../core/routing/guards.dart';
import 'domain/support_models.dart';
import 'presentation/new_ticket_screen.dart';
import 'presentation/report_sheet.dart';
import 'presentation/support_screen.dart';
import 'presentation/ticket_detail_screen.dart';

/// Support + reports. `/support` and `/support/new` are public (guests can
/// write to us); a single ticket needs sign-in. `/report?targetType=&targetId=&name=`
/// is public too (the API takes reports without a token).
final List<RouteBase> supportRoutes = <RouteBase>[
  GoRoute(
    path: '/support',
    builder: (context, state) => const SupportScreen(),
    routes: [
      // `new` must come before `:id`.
      GoRoute(path: 'new', builder: (context, state) => const NewTicketScreen()),
      GoRoute(
        path: ':id',
        redirect: requireSignIn,
        builder: (context, state) => TicketDetailScreen(ticketId: state.pathParameters['id']!),
      ),
    ],
  ),
  GoRoute(
    path: '/report',
    builder: (context, state) => ReportScreen(
      type: ReportTargetType.fromApi(state.uri.queryParameters['targetType']),
      targetId: state.uri.queryParameters['targetId'],
      name: state.uri.queryParameters['name'],
    ),
  ),
];
