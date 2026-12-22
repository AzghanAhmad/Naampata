/// One entry of `GET /places/countries`.
class Country {
  const Country({required this.code, required this.name});
  final String code;
  final String name;

  factory Country.fromJson(Map<String, dynamic> j) => Country(
    code: ((j['code'] as String?) ?? '').toUpperCase(),
    name: (j['name'] as String?) ?? '',
  );
}

/// Website pages opened in the browser (static pages, no API).
const List<(String label, String path)> webLinks = [
  ('About NAAMPATA', '/about'),
  ('How it works', '/how-it-works'),
  ('FAQs', '/faqs'),
  ('Terms of use', '/terms'),
  ('Privacy policy', '/privacy'),
  ('Content policy', '/content-policy'),
];
