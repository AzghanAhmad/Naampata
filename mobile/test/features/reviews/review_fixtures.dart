/// Real-shaped review JSON (contract 3.7).
Map<String, dynamic> reviewJson({
  String id = 'r1',
  String authorId = 'u2',
  int rating = 4,
  String status = 'PUBLISHED',
  String? body = 'Fast and friendly.',
  bool marked = false,
  int helpful = 2,
  bool withReply = false,
  int photos = 0,
}) => {
  'id': id,
  'authorId': authorId,
  'businessId': 'b1',
  'listingId': null,
  'rating': rating,
  'body': body,
  'status': status,
  'createdAt': '2026-11-01T10:00:00.000Z',
  'editedAt': null,
  'author': {'id': authorId, 'displayName': 'Sara K.'},
  'photos': [
    for (var i = 0; i < photos; i++) {'id': 'p$i', 'url': 'https://cdn.example.com/p$i.jpg'},
  ],
  'reply': withReply
      ? {
          'id': 'rp1',
          'body': 'Thank you for visiting!',
          'createdAt': '2026-11-02T10:00:00.000Z',
          'updatedAt': '2026-11-02T10:00:00.000Z',
        }
      : null,
  'helpfulCount': helpful,
  'markedHelpful': marked,
  'business': {'id': 'b1', 'name': 'Cafe Noor', 'slug': 'cafe-noor'},
};
