import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../core/providers.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/support_repository.dart';
import '../domain/support_models.dart';

final supportRepositoryProvider = Provider<SupportRepository>(
  (ref) => SupportRepository(ref.watch(apiClientProvider)),
);

/// State filter of "My tickets" (`null` = all).
class TicketFilterNotifier extends Notifier<TicketState?> {
  @override
  TicketState? build() => null;
  void set(TicketState? v) => state = v;
}

final ticketFilterProvider = NotifierProvider<TicketFilterNotifier, TicketState?>(
  TicketFilterNotifier.new,
);

class MyTicketsNotifier extends PagedNotifier<SupportTicket> {
  @override
  Future<PagedState<SupportTicket>> build() {
    ref.watch(currentUserProvider);
    ref.watch(ticketFilterProvider);
    return super.build();
  }

  @override
  Future<Paged<SupportTicket>> fetchPage(int page) => ref
      .read(supportRepositoryProvider)
      .myTickets(page: page, state: ref.read(ticketFilterProvider));
}

final myTicketsProvider = AsyncNotifierProvider<MyTicketsNotifier, PagedState<SupportTicket>>(
  MyTicketsNotifier.new,
);

final ticketDetailProvider = FutureProvider.family<SupportTicket, String>((ref, id) {
  ref.watch(currentUserProvider);
  return ref.watch(supportRepositoryProvider).ticket(id);
});
