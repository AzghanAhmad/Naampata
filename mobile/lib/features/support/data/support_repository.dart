import '../../../core/network/api_client.dart';
import '../domain/support_models.dart';

/// `/support/*` and `POST /reports` (contract 3.13).
class SupportRepository {
  SupportRepository(this._api);
  final ApiClient _api;

  Map<String, dynamic> _map(Object? d) =>
      d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{};

  /// Works for guests too (the token is sent when there is one).
  Future<TicketCreated> createTicket({
    required String name,
    required String email,
    required String topic,
    required String subject,
    required String message,
  }) async {
    final data = await _api.post(
      '/support/tickets',
      auth: AuthMode.optional,
      body: {
        'name': name.trim(),
        'email': email.trim().toLowerCase(),
        'topic': topic,
        'subject': subject.trim(),
        'message': message.trim(),
      },
    );
    return TicketCreated.fromJson(_map(data));
  }

  Future<Paged<SupportTicket>> myTickets({int page = 1, TicketState? state}) => _api.getPaged(
    '/support/tickets',
    SupportTicket.fromJson,
    query: {'page': page, 'limit': 20, 'state': state?.apiName},
  );

  Future<SupportTicket> ticket(String id) async =>
      SupportTicket.fromJson(_map(await _api.get('/support/tickets/$id')));

  Future<SupportMessage> reply(String ticketId, String body) async {
    final data = await _api.post(
      '/support/tickets/$ticketId/messages',
      body: {'body': body.trim()},
    );
    return SupportMessage.fromJson(_map(data));
  }

  /// `POST /reports`. Guests may report (token optional).
  Future<void> report({
    required ReportTargetType type,
    required String targetId,
    required ReportReason reason,
    String? note,
  }) async {
    final n = note?.trim() ?? '';
    await _api.post(
      '/reports',
      auth: AuthMode.optional,
      body: {
        'targetType': type.api,
        'targetId': targetId,
        'reason': reason.api,
        if (n.isNotEmpty) 'note': n,
      },
    );
  }
}
